#!/usr/bin/env node

/**
 * BulkPublish MCP Server
 *
 * A Model Context Protocol server that lets Claude and other AI assistants
 * interact with the BulkPublish social media publishing API.
 *
 * Environment variables:
 *   BULKPUBLISH_API_KEY  — Your BulkPublish API key (starts with bp_)
 *   BULKPUBLISH_BASE_URL — API base URL (default: https://app.bulkpublish.com)
 */

import { McpServer, type Tool } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { readFileSync, existsSync, realpathSync } from "node:fs";
import { basename, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AsyncLocalStorage } from "node:async_hooks";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { WIDGET_HTML } from "./ui/widgets.generated.js";
import { installTasks, MemoryTaskStore, type TaskStore } from "./tasks.js";
import { registerPrompts } from "./prompts.js";
import { rememberMediaTypes, knownMediaTypes } from "./media-types.js";
import {
  NETWORKS,
  NETWORK_NAMES,
  networkDescription,
  networkInstructions,
  networkRefusal,
  networkTitle,
  networkToolNote,
  scopeData,
  scopeListing,
  scopePath,
  servesOnNetwork,
  type Network,
  type PostDestinations,
} from "./network.js";

const MIME_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
  ".webp": "image/webp", ".gif": "image/gif", ".mp4": "video/mp4",
  ".mov": "video/quicktime", ".webm": "video/webm",
  ".pdf": "application/pdf", ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
function mimeFromPath(filePath: string): string {
  const ext = filePath.toLowerCase().match(/\.[^.]+$/)?.[0] || "";
  return MIME_TYPES[ext] || "application/octet-stream";
}
// For a download that names no type: BulkPublish refuses
// application/octet-stream, and a ChatGPT file may arrive with no mime_type
// from a host that serves everything as octet-stream. Only the formats the
// upload accepts; anything else stays octet-stream and is refused there.
function sniffMime(head: Uint8Array): string | undefined {
  const at = (i: number, ...b: number[]) => b.every((v, k) => head[i + k] === v);
  const ascii = (i: number, t: string) => at(i, ...[...t].map((c) => c.charCodeAt(0)));
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (ascii(0, "GIF8")) return "image/gif";
  if (ascii(0, "RIFF") && ascii(8, "WEBP")) return "image/webp";
  if (ascii(0, "%PDF")) return "application/pdf";
  if (at(0, 0x1a, 0x45, 0xdf, 0xa3)) return "video/webm";
  if (ascii(4, "ftyp")) {
    if (ascii(8, "qt  ")) return "video/quicktime";
    // HEIC/AVIF stills share the container; they are not videos.
    if (["heic", "heix", "heif", "mif1", "msf1", "avif", "avis"].some((b) => ascii(8, b))) return undefined;
    // Same container for audio (.m4a/.m4b), which is not a video either.
    if (["M4A ", "M4B ", "M4P "].some((b) => ascii(8, b))) return undefined;
    return "video/mp4";
  }
  return undefined;
}
// The upload's own limit; checked while downloading so a huge or endless body
// is cut off instead of buffered whole.
const MAX_DOWNLOAD_BYTES = 100 * 1024 * 1024;

// Addresses a hosted server must never fetch for a caller: its own machine,
// the private networks it sits on (the database, the cache, the other
// containers) and the cloud metadata address.
function isPrivateAddress(ip: string): boolean {
  const v = ip.toLowerCase();
  if (isIP(v) === 6) {
    // IPv4-mapped, in either spelling: URL parsing turns [::ffff:127.0.0.1]
    // into [::ffff:7f00:1].
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    const hex = v.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (hex) {
      const hi = parseInt(hex[1], 16), lo = parseInt(hex[2], 16);
      return isPrivateAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    // Other embeddings of an IPv4 address (NAT64, 6to4, IPv4-compatible) are
    // refused outright rather than decoded; no media host needs them.
    if (v.startsWith("64:ff9b:") || v.startsWith("2002:") || /^::[0-9a-f]{1,4}:[0-9a-f]{1,4}$/.test(v)) return true;
    return (
      v === "::" || v === "::1" ||
      v.startsWith("fc") || v.startsWith("fd") || // unique local
      /^fe[89ab]/.test(v) || // link-local
      v.startsWith("ff") // multicast
    );
  }
  const [a, b] = v.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local, incl. cloud metadata
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224 // multicast and reserved
  );
}

// fetch for a caller-supplied link. Hosted, every hop (redirects are followed
// by hand, at most 20 as fetch itself allows) must be http(s) and resolve only to public
// addresses, so neither a link nor a redirect can reach our internal network.
// Locally the caller is fetching from their own machine, and may mean to.
async function fetchCallerUrl(link: string, hosted: boolean): Promise<Response> {
  if (!hosted) return fetch(link);
  let current = new URL(link);
  for (let hop = 0; hop <= 20; hop++) {
    if (current.protocol !== "https:" && current.protocol !== "http:") {
      throw new Error("only http and https links can be downloaded");
    }
    const host = current.hostname.replace(/^\[|\]$/g, "");
    const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (addrs.length === 0 || addrs.some((x) => isPrivateAddress(x.address))) {
      throw new Error("that address is not reachable from here");
    }
    const res = await fetch(current, { redirect: "manual" });
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) {
      current = new URL(next, current);
      continue;
    }
    return res;
  }
  throw new Error("too many redirects");
}

async function readCapped(res: Response): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(res.headers.get("content-length"));
  if (declared > MAX_DOWNLOAD_BYTES) throw new Error("the file is larger than 100MB");
  if (!res.body) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_DOWNLOAD_BYTES) {
      await reader.cancel();
      throw new Error("the file is larger than 100MB");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out;
}

function extFromMime(mime: string): string {
  const base = mime.split(";")[0].trim().toLowerCase();
  return Object.keys(MIME_TYPES).find((ext) => MIME_TYPES[ext] === base) ?? "";
}

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

const API_KEY = process.env.BULKPUBLISH_API_KEY;
const BASE_URL = (
  process.env.BULKPUBLISH_BASE_URL || "https://app.bulkpublish.com"
).replace(/\/+$/, "");

// API_KEY may be absent during Smithery sandbox scanning — tools will error at runtime

// Per-request API key context. In stdio mode there is no active store, so this
// falls back to the BULKPUBLISH_API_KEY env var — existing behavior, unchanged.
// The hosted HTTP server (src/http.ts) runs each request inside
// requestContext.run({ apiKey }), so every tool call uses that caller's key and
// the process never holds a shared key.
export const requestContext = new AsyncLocalStorage<{ apiKey?: string }>();
// The network of the single-network endpoint a tool call arrived on
// (/mcp/instagram, …). Set around tools/call by the servers networkServerFactory
// builds; the tool wrappers read it to refuse other networks' channels and
// posts, and api() to narrow what the call reads (scopePath / scopeData in
// src/network.ts). Never set for /mcp, /mcp/full or the stdio server.
const networkScope = new AsyncLocalStorage<Network>();
// The posts the network checks have read during one client tools/call, its
// task included (see checkOncePerCall). Only set on network servers.
const checkedPostsScope = new AsyncLocalStorage<Map<number, PostDestinations>>();
function activeApiKey(): string | undefined {
  return requestContext.getStore()?.apiKey ?? API_KEY;
}

// R2 S3 endpoint the composer PUTs presigned uploads to. Declared in the widget
// CSP (connect-src) so the host's sandbox allows the direct-to-R2 upload. Not a
// secret — it's the public account endpoint baked into every presigned URL.
const R2_UPLOAD_ORIGIN =
  process.env.R2_UPLOAD_ORIGIN ||
  "https://d46a1bf4b4491a708ec851e1aade51e5.r2.cloudflarestorage.com";

// When set, the quota tool + widget (which surface plan name and paid-tier
// limits) are dropped from registration. Used for the ChatGPT Apps submission
// where OpenAI's Commerce & Purchasing policy disallows surfacing digital
// subscriptions. Default off — Claude / Anthropic Directory keep the tools.
const HIDE_BILLING_TOOLS = process.env.BULKPUBLISH_HIDE_BILLING === "1";

// ---------------------------------------------------------------------------
// Shared input schemas — typed so OpenAI's "Unclear Arguments" review doesn't
// flag create_post/update_post for free-string platform / status / nested
// objects. Shapes mirror webapp/src/components/compose/PlatformOptions.tsx;
// per-platform sub-objects use .passthrough() so undeclared advanced fields
// still flow through to the API.
// ---------------------------------------------------------------------------

const PLATFORM_ENUM = z.enum([
  "facebook",
  "instagram",
  "x",
  "tiktok",
  "youtube",
  "threads",
  "bluesky",
  "pinterest",
  "gmb",
  "linkedin",
  "mastodon",
  "discord",
  "telegram",
  "tumblr",
  "snapchat",
  "shopify",
  "webflow",
  "dribbble",
  "wordpress",
  "wpcom",
  "ghost",
  "devto",
  "blogger",
  "lemmy",
  "website",
]);

// Every published platform has a single-network endpoint (src/network.ts), and
// only those: the two lists must name the same platforms, or the server does not
// start (a health check then keeps the previous version serving).
if (
  PLATFORM_ENUM.options.length !== NETWORKS.length ||
  PLATFORM_ENUM.options.some((p) => !NETWORKS.includes(p as Network))
) {
  throw new Error("NETWORK_NAMES in src/network.ts must list exactly the platforms of PLATFORM_ENUM.");
}

/**
 * A poll on one thread part. Same rules as the REST API (2-4 options of 1-25
 * characters, 5-10080 minutes, default 1440). Without this key the part's
 * poll would be stripped by zod before it reached the API.
 */
const THREAD_PART_POLL_SCHEMA = z
  .object({
    options: z.array(z.string().min(1).max(25)).min(2).max(4).describe("2 to 4 choices, 1 to 25 characters each."),
    durationMinutes: z.number().int().min(5).max(10080).optional().describe("How long the poll runs, 5 to 10080 minutes. Default 1440 (one day). X and Mastodon only; Threads polls run 24 hours."),
  })
  .nullable()
  .optional()
  .describe("Optional poll on this part. X and Threads post it on whichever part carries it, replies included; Mastodon only on the first part; Bluesky has no polls. A part with a poll cannot have mediaFileIds and needs text (its question).");

const POST_TYPE_OVERRIDES_SCHEMA = z
  .object({
    instagram: z
      .enum(["feed_photo", "feed_video", "reel", "story", "carousel"])
      .optional()
      .describe("Post type for the post's Instagram destinations."),
    facebook: z.enum(["post", "video", "reel", "story", "carousel"]).optional().describe("Post type for the post's Facebook destinations."),
    x: z.enum(["tweet", "video", "thread", "repost"]).optional().describe("Post type for the post's X destinations."),
    tiktok: z.enum(["video", "photo_slideshow"]).optional().describe("Post type for the post's TikTok destinations."),
    youtube: z.enum(["video", "short"]).optional().describe("Post type for the post's YouTube destinations."),
    threads: z.enum(["text", "image", "video", "carousel", "repost", "thread"]).optional().describe("Post type for the post's Threads destinations. thread: publish this platform's platformThreadParts as its own thread (at least 2 parts)."),
    bluesky: z.enum(["post", "video", "thread", "repost"]).optional().describe("Post type for the post's Bluesky destinations."),
    linkedin: z
      .enum(["post", "multi_image", "pdf_carousel", "article", "document", "poll", "reshare"])
      .optional()
      .describe("document: one PDF, Word or PowerPoint file from the media library (exactly one document, no images or videos; title from platformSpecific.linkedin.documentTitle). poll: a question with 2-4 answers from platformSpecific.linkedin.poll (needs post text, no media). reshare: shares an existing LinkedIn post from platformSpecific.linkedin.reshareId (post text optional, no media)."),
    pinterest: z.enum(["pin", "video_pin", "carousel"]).optional().describe("Post type for the post's Pinterest destinations."),
    gmb: z.enum(["standard", "event", "offer"]).optional().describe("Post type for the post's Google Business Profile destinations."),
    mastodon: z.enum(["post", "thread", "repost"]).optional().describe("Post type for the post's Mastodon destinations."),
    discord: z.enum(["post"]).optional().describe("Post type for the post's Discord destinations."),
    telegram: z.enum(["post"]).optional().describe("Post type for the post's Telegram destinations."),
    tumblr: z.enum(["post"]).optional().describe("Post type for the post's Tumblr destinations."),
    snapchat: z
      .enum(["story", "saved_story", "spotlight"])
      .optional()
      .describe(
        "story (default): 1 image or video, caption NOT sent. saved_story: 1 image or video with a title. spotlight: video only, 6\u201360s, caption becomes the description. Story videos must be 5\u201360s; a video outside its range is refused when the post is scheduled or published. saved_story video length is not checked."
      ),
    shopify: z.enum(["article"]).optional().describe("Post type for the post's Shopify Blog destinations."),
    webflow: z.enum(["article"]).optional().describe("Post type for the post's Webflow CMS destinations."),
    dribbble: z.enum(["shot"]).optional().describe("Post type for the post's Dribbble destinations."),
    wordpress: z.enum(["article"]).optional().describe("Post type for the post's WordPress destinations."),
    wpcom: z.enum(["article"]).optional().describe("Post type for the post's WordPress.com destinations."),
    ghost: z.enum(["article"]).optional().describe("Post type for the post's Ghost destinations."),
    devto: z.enum(["article"]).optional().describe("Post type for the post's DEV destinations."),
    blogger: z.enum(["article"]).optional().describe("Post type for the post's Blogger destinations."),
    lemmy: z.enum(["post"]).optional().describe("Post type for the post's Lemmy destinations."),
    website: z.enum(["article"]).optional().describe("Post type for the post's Website destinations."),
  })
  .optional()
  .describe(
    'Per-platform post type override. E.g. { "instagram": "reel", "youtube": "short" }. Video length is checked per type when the post is scheduled or published, and a video outside the range is refused: instagram reel/feed_video 3s\u201315min, story 3\u201360s; facebook reel 3\u201390s, story 3\u201360s; threads video/carousel up to 5min; linkedin 3s\u201330min; pinterest video_pin at least 4s; snapchat story 5\u201360s, spotlight 6\u201360s (saved_story not checked). The video file is checked too: instagram reel/feed_video up to 300MB, story up to 100MB, bluesky up to 300MB, and no WebM on instagram, threads or pinterest video (send MP4 or MOV).'
  );

// Discord, Tumblr and Snapchat nest their options under the BulkPublish channel
// id (e.g. { "12": { … } }) because each connected account commonly targets a
// different Discord channel / blog. The server also accepts a FLAT
// object, which applies to every channel of that platform on the post, so both
// shapes have to validate here.
const DISCORD_OPTIONS = z
  .object({
    channelId: z
      .string()
      .optional()
      .describe(
        "Required. Target Discord text channel id (a snowflake) inside the connected server. NOT the BulkPublish channel id used as the outer key. List postable channels via get_channel_options."
      ),
    silent: z.boolean().optional().describe("Suppress notifications for the message."),
    buttons: z.array(z.object({ label: z.string().describe("Up to 80 characters."), url: z.string().describe("http(s) link.") })).optional().describe("Link buttons, up to 5."),
    startThread: z.boolean().optional().describe("Start a thread from the message (no effect on a forum channel)."),
    threadName: z.string().optional().describe("Name for that thread, up to 100 characters."),
    embed: z
      .object({
        title: z.string().optional().describe("Up to 256 characters."),
        color: z.enum(["orange", "blue", "green", "red", "purple", "gray"]).optional().describe("Accent colour of the embed (default orange)."),
      })
      .optional()
      .describe("Send the text as a rich embed with the first image inside."),
    poll: z
      .object({
        question: z.string().describe("Up to 300 characters."),
        answers: z.array(z.string()).describe("2 to 10 answers, each up to 55 characters."),
        durationHours: z.number().optional().describe("Whole hours 1 to 768 (default 24)."),
        multiselect: z.boolean().optional().describe("true lets voters pick more than one answer."),
      })
      .optional()
      .describe("A native poll. The bot needs the Send Polls permission."),
    pin: z.boolean().optional().describe("Pin the message. If Discord refuses, the post stays published and a warning is recorded. The bot needs the Pin Messages permission."),
    tags: z.array(z.string()).optional().describe("Up to 5 forum tag IDs (digits) for a forum channel; IDs come from get_channel_options."),
  })
  .passthrough();

const TELEGRAM_OPTIONS = z
  .object({
    silent: z.boolean().optional().describe("Send without a notification sound."),
    protectContent: z.boolean().optional().describe("Recipients cannot forward or save the message."),
    pin: z.boolean().optional().describe("Pin after sending. If the bot lacks the right to pin the post still publishes and a warning is recorded."),
    threadId: z.union([z.string(), z.number()]).optional().describe("Forum topic to post into: digits only, up to 12."),
    buttons: z.array(z.object({ label: z.string().describe("Up to 64 characters."), url: z.string().describe("http(s) link.") })).optional().describe("Link buttons under the message, up to 3."),
    spoiler: z.boolean().optional().describe("Hides a photo or video behind a spoiler."),
    disablePreview: z.boolean().optional().describe("Turns off the link preview."),
    poll: z
      .object({
        question: z.string().describe("1 to 300 characters."),
        options: z.array(z.string()).describe("2 to 12 answers, each up to 100 characters."),
        anonymous: z.boolean().optional().describe("Default true."),
        multipleAnswers: z.boolean().optional().describe("Default false. Cannot be combined with quiz."),
        quiz: z.boolean().optional().describe("Default false."),
        correctOption: z.number().optional().describe("0-based index of the right answer; required when quiz is true."),
      })
      .optional()
      .describe("Sent as a poll after the message."),
  })
  .passthrough();

const TUMBLR_OPTIONS = z
  .object({
    blogName: z
      .string()
      .optional()
      .describe(
        "Which blog to publish to. Defaults to the blog the channel was connected as (list via get_channel_options)."
      ),
    title: z
      .string()
      .optional()
      .describe("Rendered as a heading block above the body."),
    tags: z
      .array(z.string())
      .optional()
      .describe("Tumblr tags, without the leading '#'."),
    link: z.string().optional().describe("Appended as a link block. Never shortened; gets the workspace's automatic UTM tags when those are on."),
    sourceUrl: z
      .string()
      .optional()
      .describe("Attribution URL stored as the post's source."),
    state: z.enum(["published", "queue", "draft", "private"]).optional().describe("Default published. A scheduled post with published still goes out at its time; draft and private override that and the post is never made public by BulkPublish."),
    slug: z.string().optional().describe("Up to 200 characters; lowercased and hyphenated into the permalink."),
    reblogInteraction: z.enum(["everyone", "noone"]).optional().describe("Who can reblog the post."),
    reblogUrl: z.string().optional().describe("A Tumblr post link (tumblr.com/<blog>/<id> or <blog>.tumblr.com/post/<id>): publishes a reblog of that post with your text as the comment. Not with an uploaded video."),
  })
  .passthrough();

const SNAPCHAT_OPTIONS = z
  .object({
    title: z
      .string()
      .optional()
      .describe(
        "Saved Story title (max 45 chars). Defaults to the first line of the caption, truncated."
      ),
    locale: z
      .string()
      .optional()
      .describe("Spotlight locale, e.g. 'en_US'. Defaults to 'en_US'."),
    link: z
      .string()
      .optional()
      .describe(
        "Story and Spotlight. A full http:// or https:// URL, opened from a link sticker on the snap. Ignored on a saved_story. With link tracking on, it is sent as a tracked short link, like caption links; if Snapchat refuses it, the link as written is used."
      ),
    linkStickerText: z
      .string()
      .optional()
      .describe("Text on the link sticker: one line, up to 40 characters, no emoji. Ignored without a link."),
    linkStickerPosition: z
      .enum(["top", "middle", "bottom"])
      .optional()
      .describe("Where the link sticker sits. Ignored without a link. Snapchat centres it when omitted."),
    overlayText: z
      .string()
      .optional()
      .describe(
        "Story and Spotlight. On-screen text shown on the snap, one line of up to 250 characters, no emoji. Separate from the caption."
      ),
    overlayPosition: z
      .enum(["top", "middle", "bottom"])
      .optional()
      .describe("Where the on-screen text sits. Snapchat's default when omitted."),
    storyDurationDays: z
      .union([z.literal(1), z.literal(2), z.literal(3), z.literal(7)])
      .optional()
      .describe("Story only. Days the story stays up: 1 (24 hours, the default), 2, 3 or 7."),
    saveToProfile: z
      .boolean()
      .optional()
      .describe(
        "Deprecated: accepted but has no effect. Snapchat no longer lets an app choose whether a Spotlight is saved to the profile."
      ),
  })
  .passthrough();

const ARTICLE_TITLE = "Article title. When omitted, the first line of the post text becomes the title and is left out of the body.";

const SHOPIFY_OPTIONS = z
  .object({
    title: z.string().max(255).optional().describe(ARTICLE_TITLE),
    excerpt: z.string().max(1000).optional().describe("Summary shown on the blog page."),
    tags: z.array(z.string().max(100)).max(50).optional().describe("Tags on the article."),
    draft: z.boolean().optional().describe("true saves the article hidden in Shopify instead of publishing it. Default false."),
    authorName: z.string().max(100).optional().describe("Author shown on the article. Defaults to the store's name."),
  })
  .passthrough();

const WEBFLOW_OPTIONS = z
  .object({
    title: z.string().max(256).optional().describe(ARTICLE_TITLE),
    excerpt: z.string().max(1000).optional().describe("Fills the collection's summary field, if it has one."),
    slug: z.string().max(200).optional().describe("Address of the item: lowercase letters, numbers and hyphens. Made from the title when omitted."),
    draft: z.boolean().optional().describe("true saves the item as a draft in Webflow instead of publishing it. Default false."),
  })
  .passthrough();

const DRIBBBLE_OPTIONS = z
  .object({
    title: z.string().max(120).optional().describe("Title of the shot. When omitted, the first line of the post text becomes the title and is left out of the description."),
    tags: z.array(z.string().max(100)).max(50).optional().describe("Tags on the shot. Dribbble takes 12: the first 12 are used."),
  })
  .passthrough();

const BODY_TITLE =
  "When omitted, the first line of the post text becomes the title and is left out of the body, unless it is too long for one: then it is shortened for the title and kept in the body.";
const ARTICLE_SLUG = "Address of the article: lowercase letters, numbers and hyphens. Made from the title when omitted.";

// WordPress (a self-hosted site) and WordPress.com take the same options.
const TERM_IDS = () => z.array(z.number().int().positive()).max(50);
const WORDPRESS_OPTIONS = z
  .object({
    title: z.string().max(200).optional().describe(`Article title. ${BODY_TITLE}`),
    status: z.enum(["publish", "draft", "pending", "private"]).optional().describe("publish (default) puts it live, draft saves it unpublished, pending leaves it for an editor to review, private shows it only to people signed in to the site who may read private posts. The destination reports published in every case."),
    excerpt: z.string().max(1000).optional().describe("Summary shown on the site's listing pages."),
    slug: z.string().max(200).optional().describe(ARTICLE_SLUG),
    postType: z.string().max(32).optional().describe("post (default), page, or the slug of another type the site publishes: get_channel_options with type 'types' lists them. A type the site does not offer fails the destination."),
    categoryIds: TERM_IDS().optional().describe("Category IDs: get_channel_options with type 'terms' and taxonomy 'category' lists them."),
    tagIds: TERM_IDS().optional().describe("IDs of tags the site already has (taxonomy 'post_tag')."),
    terms: z.record(z.string(), TERM_IDS()).optional().describe("Term IDs of any other taxonomy, by its slug: { \"genre\": [4, 9] }. Up to 20 taxonomies."),
    tags: z.array(z.string().max(100)).max(50).optional().describe("Tags by name. One the site does not have yet is created. Used where the type takes tags, so not on a page."),
    sticky: z.boolean().optional().describe("true keeps a post at the top of the blog. Ignored for other types."),
    comments: z.enum(["open", "closed"]).optional().describe("Whether visitors can comment. The site's own setting applies when omitted."),
    parentId: z.number().int().positive().optional().describe("The entry this one sits under, for types that nest, such as a page: get_channel_options with type 'parents' lists them."),
  })
  .passthrough();

const GHOST_OPTIONS = z
  .object({
    title: z.string().max(255).optional().describe(`Post title. ${BODY_TITLE}`),
    status: z.enum(["published", "draft"]).optional().describe("published (default), or draft to save the post in Ghost without publishing it. The destination still reports published."),
    excerpt: z.string().max(300).optional().describe("Summary shown on the site."),
    slug: z.string().max(200).optional().describe(ARTICLE_SLUG),
    tags: z.array(z.string().max(100)).max(50).optional().describe("Tags on the post, by name."),
  })
  .passthrough();

const DEVTO_OPTIONS = z
  .object({
    title: z.string().max(128).optional().describe(`Article title. ${BODY_TITLE}`),
    description: z.string().max(300).optional().describe("Summary shown in feeds and link previews."),
    tags: z.array(z.string().max(100)).max(50).optional().describe("Tags on the article. DEV takes 4, made of letters and digits: other characters are removed, they are lowercased, and the first 4 are used."),
    canonicalUrl: z.string().max(2000).optional().describe("https address where the article was first published. DEV refuses one that another article already uses."),
    series: z.string().max(200).optional().describe("Name of the series the article belongs to."),
    draft: z.boolean().optional().describe("true saves the article unpublished on DEV. The destination still reports published. Default false."),
  })
  .passthrough();

const BLOGGER_OPTIONS = z
  .object({
    title: z.string().max(200).optional().describe(`Post title. ${BODY_TITLE}`),
    blogId: z.string().max(40).optional().describe("Which blog to publish on (list via get_channel_options), as a string. When omitted: the account's default blog, else its only one. With several blogs and no default the destination fails."),
    labels: z.array(z.string().max(100)).max(20).optional().describe("Labels on the post."),
    tags: z.array(z.string().max(100)).max(50).optional().describe("Another name for labels, which wins when both are set."),
    draft: z.boolean().optional().describe("true saves the post as a draft on Blogger instead of publishing it. The destination still reports published, with no link. Default false."),
  })
  .passthrough();

const LEMMY_OPTIONS = z
  .object({
    title: z.string().max(200).optional().describe(`Post title. ${BODY_TITLE}`),
    community: z.string().optional().describe("The community: its name, or name@server for one on another server. The one chosen when connecting is used when omitted."),
    url: z.string().max(2000).optional().describe("https address the post links to. When omitted, the post's first image is used; with a link, the image is not sent."),
    nsfw: z.boolean().optional().describe("true marks the post as NSFW."),
  })
  .passthrough();

const WEBSITE_OPTIONS = z
  .object({
    title: z.string().max(200).optional().describe("Heading above the post. When omitted, the first line of a post with more than one line becomes the title and is left out of the body, unless it is too long for one: then it is shortened for the title and kept in the body. A one-line post has no title."),
  })
  .passthrough();

/** Accept both the channel-id-keyed form and the flat form. */
const channelKeyedOrFlat = <T extends z.ZodTypeAny>(inner: T) =>
  z.union([z.record(z.string(), inner), inner]);

// The post's first comment sits at the top level beside the platform keys, so
// it has to be declared here: z.object drops keys it does not list, and from
// 2026-06-04 to 2026-12-11 a top-level _firstComment sent through this tool
// never reached the API. A network's own first comment, inside its platform
// key, already passed (every platform object is passthrough).
const FIRST_COMMENT_SCHEMA = z
  .string()
  .optional()
  .describe(
    "Text posted as a comment on the post right after it publishes, on every network the post goes to. To give one network its own first comment, set _firstComment inside that platform's key instead, e.g. { \"_firstComment\": \"Link in bio\", \"linkedin\": { \"_firstComment\": \"Read the article: https://example.com/a\" } }: the network's own text wins, and an empty or blank string there means no first comment on that network. Set per platform, never inside a channel-id key (refused). Supported on X, Instagram, Facebook, LinkedIn, YouTube, Threads, Bluesky, Mastodon, Telegram, TikTok and Discord; elsewhere (Pinterest, Google Business, Tumblr, Snapchat, Shopify Blog, Webflow CMS, Dribbble, WordPress, WordPress.com, Ghost, DEV, Blogger, Lemmy, Website) the post still publishes with no comment. TikTok: only on accounts with comments and insights turned on, once the video is public (not drafts or SELF_ONLY), max 1,200 characters. Discord: a message in the post's thread, or a reply to it, max 2,000 characters."
  );

export const PLATFORM_SPECIFIC_SCHEMA = z
  .object({
    _firstComment: FIRST_COMMENT_SCHEMA,
    youtube: z
      .object({
        title: z.string().optional().describe("Video title, up to 100 characters. When omitted, the first line of the post text is used."),
        privacyStatus: z.enum(["public", "private", "unlisted"]).optional().describe("Who can watch the video (default public)."),
        categoryId: z.string().optional().describe("YouTube's numeric video category ID, as a string (default \"22\", People & Blogs)."),
        madeForKids: z.boolean().optional().describe("true declares the video as made for kids (default false)."),
        playlistId: z.string().optional().describe("Adds the video to this playlist once it is uploaded. Playlist IDs come from get_channel_options. If the playlist cannot be updated, the video still publishes."),
        thumbnailUrl: z.string().optional().describe("Public URL of a custom thumbnail image, applied after the video uploads."),
        containsSyntheticMedia: z.boolean().optional().describe("true discloses realistic altered or synthetic content. Video and short posts."),
        notifySubscribers: z.boolean().optional().describe("Only an explicit false changes anything: publishes without notifying subscribers."),
        license: z.enum(["youtube", "creativeCommon"]).optional().describe("Default youtube; creativeCommon publishes under Creative Commons Attribution."),
        embeddable: z.boolean().optional().describe("false stops other websites embedding the video."),
        publicStatsViewable: z.boolean().optional().describe("false hides extended statistics on the watch page."),
        defaultLanguage: z.string().optional().describe("Language of the title and description, e.g. 'en', 'pt-BR', 'zh-Hans'."),
        defaultAudioLanguage: z.string().optional().describe("Language spoken in the video, e.g. 'en'."),
        recordingDate: z.string().optional().describe("YYYY-MM-DD or an ISO 8601 date-time; a plain date is stored as midnight UTC."),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's YouTube destinations."),
    pinterest: z
      .object({
        title: z.string().optional().describe("Pin title, up to 100 characters. When omitted, the start of the post text is used."),
        description: z.string().optional().describe("Pin description, up to 500 characters. When omitted, the post text is used."),
        link: z.string().optional().describe("Destination URL the pin opens. Never shortened (Pinterest may block links that redirect); gets the workspace's automatic UTM tags when those are on."),
        dominantColor: z.string().optional().describe("Hex color e.g. #FF5733"),
        coverImageUrl: z
          .string()
          .optional()
          .describe(
            "Cover image URL for video pins. Optional — server falls back to an attached image, then the video's auto-extracted poster frame."
          ),
        boardSectionId: z
          .string()
          .optional()
          .describe("Numeric ID of a section of the chosen board (list with get_channel_options and boardId). Send it beside its board, per channel or flat. Pin, video_pin and carousel. A flat value is ignored for a channel with its own boardId, and any section is ignored when no board was chosen."),
        coverKeyFrameTime: z
          .number()
          .optional()
          .describe("video_pin only: use the frame at this many seconds (whole number, 0 or more) as the cover. A time past the end uses the last frame; coverImageUrl wins when both are sent."),
        isAiGenerated: z
          .boolean()
          .optional()
          .describe(
            "true shows Pinterest's \"AI modified\" label on the pin (pin, video_pin and carousel). Only set it when the user says the content was made with AI. false or omitted adds no label, though Pinterest may still label a pin on its own."
          ),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's Pinterest destinations."),
    gmb: z
      .object({
        ctaType: z.string().optional().describe("Adds a call-to-action button: LEARN_MORE, BOOK, ORDER, SHOP, SIGN_UP or CALL. Every type except CALL also needs ctaUrl, and without it the post publishes with no button; CALL uses the phone number on the business listing."),
        ctaUrl: z.string().optional().describe("Link the call-to-action button opens. Not used with CALL. Never shortened; gets the workspace's automatic UTM tags when those are on."),
        eventTitle: z.string().optional().describe("Title of the event or offer. Used with postTypeOverrides.gmb of 'event' or 'offer'."),
        startDate: z.string().optional().describe("Start date, YYYY-MM-DD. Event and offer posts."),
        startTime: z.string().optional().describe("Start time, HH:MM in 24-hour time. Event and offer posts. Optional: send it with endTime, or neither."),
        endDate: z.string().optional().describe("End date, YYYY-MM-DD. Event and offer posts."),
        endTime: z.string().optional().describe("End time, HH:MM in 24-hour time. Event and offer posts."),
        couponCode: z.string().optional().describe("Offer posts only: the coupon code shown to customers."),
        redeemOnlineUrl: z.string().optional().describe("Offer posts only: link where the offer is redeemed. Never shortened; gets the workspace's automatic UTM tags when those are on."),
        termsConditions: z.string().optional().describe("Offer posts only: the offer's terms and conditions."),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's Google Business Profile destinations."),
    tiktok: z
      .object({
        privacyLevel: z.string().optional().describe("Who can see the post: PUBLIC_TO_EVERYONE, MUTUAL_FOLLOW_FRIENDS, FOLLOWER_OF_CREATOR or SELF_ONLY. When omitted the post is public. Not needed with sendToDrafts."),
        disableDuet: z.boolean().optional().describe("true turns off Duet for the post."),
        disableStitch: z.boolean().optional().describe("true turns off Stitch for the post."),
        disableComment: z.boolean().optional().describe("true turns off comments on the post."),
        isAigc: z.boolean().optional().describe("true labels the post as AI-generated content."),
        brandContentToggle: z.boolean().optional().describe("true discloses a paid partnership."),
        brandOrganicToggle: z.boolean().optional().describe("true discloses that the post promotes your own brand or business."),
        thumbnailTimestamp: z
          .number()
          .optional()
          .describe("Cover frame for the video, in seconds from the start."),
        sendToDrafts: z
          .boolean()
          .optional()
          .describe("Send a video or photo_slideshow post to the creator's TikTok drafts instead of publishing it (default false). privacyLevel is then not required, and the direct-post settings (privacyLevel, disableDuet, disableStitch, disableComment, isAigc, brandContentToggle, brandOrganicToggle, autoAddMusic, thumbnailTimestamp) are ignored. A video draft carries no caption (TikTok may show its own default description on it until the creator replaces it); a photo draft sends it. Once delivered the destination becomes published with no platformUrl; if the creator posts it within about a week, platformPostId becomes the video id, platformUrl is filled in and analytics are collected."),
        photoCoverIndex: z.number().optional().describe("photo_slideshow only: which image is the cover, a whole number 0 to 34 counting from 0 in attachment order (default 0). An index past the last image falls back to the first."),
        autoAddMusic: z.boolean().optional().describe("Photo posts published directly only: lets TikTok add a recommended track (default false). Ignored with sendToDrafts."),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's TikTok destinations."),
    x: z
      .object({
        replySettings: z.string().optional().describe("Who can reply: everyone, following, verified, subscribers or mentionedUsers. Applies to a single post and to the first post of a thread."),
        repostId: z.string().optional().describe("With postTypeOverrides.x = 'repost': the X post URL or ID to repost (retweet)."),
        poll: z
          .object({
            options: z.array(z.string()).describe("2 to 4 choices, each 1 to 25 characters."),
            durationMinutes: z.number().describe("How long the poll stays open, whole minutes from 5 to 10080 (7 days)."),
          })
          .optional()
          .describe("Adds a poll. Cannot be combined with media or quoteId. On a thread it goes on the first post."),
        quoteId: z.string().optional().describe("The post to quote: its numeric ID or its x.com / twitter.com status URL. Cannot be combined with poll. On a thread it applies to the first post. X now refuses most quote posts sent through its API: a post by the same account is accepted, one that mentions it may be, and any other quote fails when the post publishes."),
        communityId: z.string().optional().describe("Posts into an X Community: its numeric ID or its https://x.com/i/communities/<id> URL. The account must be a member."),
        shareWithFollowers: z.boolean().optional().describe("With communityId, also shows the post to your followers (default false). Ignored without communityId."),
        isAiGenerated: z
          .boolean()
          .optional()
          .describe(
            "true discloses to X that the post contains AI-generated media. Sent on a single post, on the first post of a thread and on every later part that carries media; not sent on a repost. Only set it when the user says the content was made with AI. false or omitted sends nothing."
          ),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's X destinations."),
    facebook: z
      .object({
        shareToStory: z.boolean().optional().describe("true also shares the post's first image or video to the Page's Story once the post has published. No effect on a post without media."),
        textFormatPresetId: z
          .string()
          .optional()
          .describe("Digits only (a Facebook background ID). Shows a short text post on a coloured background. Used only on a Page feed post with no photo, video or link card and at most 130 characters; anywhere else it is left out and the post publishes as plain text. If Facebook refuses the background the post is published once more without it."),
        thumbnailUrl: z
          .string()
          .optional()
          .describe(
            "Cover image URL for a video or Reel. Facebook only accepts a cover once the video exists, so it is applied after the video publishes and appears a moment after the post; a cover that cannot be fetched or that Facebook rejects leaves the video published with Facebook's own chosen frame rather than failing the post."
          ),
        isAiGenerated: z
          .boolean()
          .optional()
          .describe(
            "true shows Facebook's \"AI info\" label, disclosing that the post contains AI-generated content. Text, link and photo posts, Reels and video Stories (including a video shared to Story); Facebook offers no label on regular video posts or photo Stories, where it is ignored. On text, link and photo posts it is added a moment after publishing, and if Facebook refuses it the post stays published without the label; on a Reel or video Story a refused label also leaves the post published without it. Only set it when the user says the content was made with AI. false or omitted adds no label, though Facebook may still label a post on its own."
          ),
        disablePreview: z.boolean().optional().describe("true stops BulkPublish attaching the link card a post with no photo, video or document shows for the first link in its text (default false). Facebook may still build a card from a link in the text by itself. No effect on a post with media. Set on each network separately."),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's Facebook destinations."),
    instagram: z
      .object({
        collaborators: z
          .string()
          .optional()
          .describe(
            "Comma-separated Instagram usernames (no leading @) tagged as co-authors. Applies with postTypeOverrides.instagram of 'feed_photo', 'feed_video', 'reel' or 'carousel' \u2014 on a carousel the co-authors are set on the carousel itself, not on its individual items. Ignored on 'story', which has no co-author concept."
          ),
        shareToStory: z.boolean().optional().describe("true also shares the post's first image or video to the account's Story once the post has published. No effect on a post without media."),
        userTags: z
          .array(
            z.object({
              username: z.string().describe("A public Instagram username, leading @ optional."),
              x: z.number().optional().describe("Position on the photo, 0 to 1 from the left. Give x and y together or not at all."),
              y: z.number().optional().describe("Position on the photo, 0 to 1 from the top."),
              mediaIndex: z.number().optional().describe("Which attached media item the tag belongs to, counting from 0 in attachment order (default 0)."),
            })
          )
          .optional()
          .describe("People tagged in the post, up to 20 per photo or video. On a photo (and each photo of a carousel) a tag needs x and y or it is left out; on a Reel or video post people are tagged by username only and any position is ignored. Carousel videos and Stories carry no tags."),
        shareToFeed: z.boolean().optional().describe("Reels only (reel or feed_video). false shows the Reel only in the Reels tab; true also shows it in the main feed. Omitted: Instagram's own default (feed and Reels tab)."),
        locationId: z.string().optional().describe("Digits only: the numeric ID of a Facebook Page that has a location. Applies to photos, videos, Reels and carousels, not Stories. Instagram refuses the post if it does not recognise the ID as a place."),
        trialReel: z
          .boolean()
          .optional()
          .describe(
            "Publish as a trial reel, shown to people who do not follow the account first. Takes effect with postTypeOverrides.instagram of 'reel' or 'feed_video' (Instagram publishes every video post as a Reel, so the two are the same)."
          ),
        graduationStrategy: z
          .enum(["manual", "auto"])
          .optional()
          .describe(
            "How a trial reel becomes a normal one: 'manual' (the creator releases it) or 'auto' (released automatically if it performs well). Default 'manual'. Ignored unless trialReel is true."
          ),
        thumbnailTimestamp: z
          .number()
          .optional()
          .describe(
            "Cover frame for a video or Reel, in seconds from the start. Applies to postTypeOverrides.instagram of 'feed_video' or 'reel'. Ignored when coverUrl is also set."
          ),
        coverUrl: z
          .string()
          .optional()
          .describe(
            "Cover image URL for a video or Reel. Takes precedence over thumbnailTimestamp: Instagram accepts one or the other and rejects a request carrying both, so only this one is forwarded when both are sent."
          ),
        isAiGenerated: z
          .boolean()
          .optional()
          .describe(
            "true shows Instagram's \"AI info\" label, disclosing that the post contains AI-generated content. Feed photos, videos, Reels and carousels, not Stories; on a carousel it goes on the carousel itself. Only set it when the user says the content was made with AI. false or omitted adds no label, though Instagram may still label a post on its own."
          ),
        isPaidPartnership: z
          .boolean()
          .optional()
          .describe(
            "true shows Instagram's \"Paid partnership\" label without naming a brand, disclosing a post made in exchange for payment or something of value. Feed photos, videos, Reels, Stories and carousels; on a carousel it goes on the carousel itself. Only accounts connected through Facebook can show it (metadata.connectionMethod 'facebook' in list_channels): on an account connected with Instagram sign-in it is accepted but ignored and the post publishes without the label, so tell the user rather than promising it. Only set it when the user says the post is a paid partnership. false or omitted adds no label."
          ),
        audio: z
          .object({
            audioId: z
              .union([z.string(), z.number()])
              .optional()
              .describe("Required for music. Digits only: the track's id from get_channel_options on the Instagram channel (type 'audio'). A number is accepted and read as its digits. Any other field sent without it is refused with 400."),
            audioVolume: z.number().int().min(1).max(100).optional().describe("How loud the music is, a whole number 1 to 100. Instagram's default is 100. 0 is refused with 400, because Instagram refuses a Reel whose music volume is 0: to mute the music, leave audio out."),
            videoVolume: z.number().int().min(0).max(100).optional().describe("How loud the video's own sound is, a whole number 0 to 100. Instagram's default is 100."),
            title: z.string().max(200).optional().describe("Display only: the track title, so the post can show the chosen track again. Not sent to Instagram."),
            artist: z.string().max(200).optional().describe("Display only: the artist. Not sent to Instagram."),
            coverUrl: z.string().optional().describe("Display only: the track's artwork. Only an https link is kept; anything else is dropped without an error. Not sent to Instagram."),
          })
          .passthrough()
          .nullable()
          .optional()
          .describe(
            "Licensed music for a Reel, from Instagram's audio library: find tracks with get_channel_options on the Instagram channel (q to search, empty for trending) and pass the item's id as audioId. Takes effect with postTypeOverrides.instagram of 'reel' or 'feed_video'; ignored on other post types. Omitted, null or {} means no music. " +
              "Only accounts connected through Facebook can add music (metadata.connectionMethod 'facebook' in list_channels). On an account connected with Instagram sign-in it is accepted but dropped, and the Reel publishes without music: tell the user to reconnect the account with Facebook rather than promising music. " +
              "A video with no sound gets a silent sound track added to a copy so the music can be applied; if that is not possible the post fails with a message saying to use a video with sound or remove the music."
          ),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's Instagram destinations."),
    threads: z
      .object({
        quotePostId: z.string().optional().describe("ID of the Threads post to quote."),
        repostId: z.string().optional().describe("With postTypeOverrides.threads = 'repost': the numeric ID of the Threads post to repost (Threads links cannot be used; the ID of a post published through BulkPublish is in get_post's platforms[].platformPostId)."),
        topicTag: z
          .string()
          .optional()
          .describe("One topic tag for the post, without a leading '#'. Must not contain periods or ampersands. On a video it is left out when the caption's first hashtag names a different topic (Threads allows one topic per post)."),
        locationId: z
          .string()
          .optional()
          .describe("Numeric place ID from get_channel_options with a `q` search on a Threads channel. Only works once the channel has granted location tagging."),
        replyControl: z
          .enum(["everyone", "accounts_you_follow", "mentioned_only", "parent_post_author_only", "followers_only"])
          .optional()
          .describe("Who can reply (default everyone). parent_post_author_only means only you. Applies to the post itself, never to later replies in a thread; ignored on a repost."),
        pollOptions: z
          .array(z.string())
          .optional()
          .describe("2 to 4 poll choices, each 1 to 25 characters. Text-only posts: on an image, video or carousel post the poll is left out. In a thread it goes on the first part when that part has no media."),
        linkAttachment: z
          .string()
          .optional()
          .describe("An http(s) URL on a public host shown as the preview card on a text post; left out on other post types. Threads refuses a post with more than 5 links in total, and a link here that differs from every link in the text counts as one more."),
        isAiGenerated: z
          .boolean()
          .optional()
          .describe(
            "true shows Threads' \"AI info\" label on a text, image, video or carousel post, and on every part of a thread. Only set it when the user says the content was made with AI. false or omitted adds no label, though Threads may still label a post on its own."
          ),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's Threads destinations."),
    linkedin: z
      .object({
        documentTitle: z.string().optional().describe("`document` posts only: the title shown above the document in the feed. Defaults to the file's name."),
        poll: z
          .object({
            question: z.string().describe("Up to 140 characters."),
            options: z.array(z.string()).describe("2 to 4 answers, each up to 30 characters; blank entries are ignored."),
            duration: z.enum(["ONE_DAY", "THREE_DAYS", "SEVEN_DAYS", "FOURTEEN_DAYS"]).optional().describe("Default THREE_DAYS."),
          })
          .optional()
          .describe("Required for `poll` posts, which also need post text and take no media."),
        reshareId: z.string().optional().describe("Required for `reshare` posts: the post's LinkedIn link, or its urn:li:share:<id> / urn:li:ugcPost:<id> ID. Activity links (urn:li:activity:<id>) cannot be reshared."),
        thumbnailUrl: z.string().optional().describe("Cover for a `post` that carries a video: a public http(s) link to an image of up to 10MB. A cover that cannot be fetched is skipped and LinkedIn picks the frame."),
        visibility: z.enum(["PUBLIC", "CONNECTIONS", "LOGGED_IN"]).optional().describe("Who can see the post (default PUBLIC). CONNECTIONS applies to personal profiles only; on a Page it is published as PUBLIC."),
        disableReshare: z.boolean().optional().describe("true stops other members resharing the post (default false)."),
        disablePreview: z.boolean().optional().describe("true stops BulkPublish attaching the link card a post with no photo, video or document shows for the first link in its text, so the link is published as text only (default false). No effect on a post with media. Set on each network separately."),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's LinkedIn destinations."),
    bluesky: z
      .object({
        repostId: z.string().optional().describe("With postTypeOverrides.bluesky = 'repost': the bsky.app post URL (or at:// URI) to repost."),
        replyAllow: z
          .array(z.enum(["nobody", "mention", "following", "follower"]))
          .optional()
          .describe("Who can reply. Omitted or [] means everyone; otherwise ['nobody'] or any mix of mention, following, follower ('nobody' cannot be combined). Set right after the post publishes; if Bluesky refuses it the post stays published without it. First post of a thread."),
        allowQuotes: z.boolean().optional().describe("false stops other accounts quoting the post (default true). Set right after publishing, like replyAllow."),
        quoteId: z.string().optional().describe("The post to quote: a bsky.app post link or an at:// URI (a bare ID is read as one of your own posts). Replaces a link card; with media attached both appear together. Publishing fails before anything is posted if the post cannot be found."),
        langs: z.array(z.string()).optional().describe("Up to 3 language codes such as 'en' or 'pt-BR'. Applies to every part of a thread."),
        contentLabel: z.enum(["sexual", "nudity", "porn", "graphic-media"]).optional().describe("Adds a content warning. Applies to every part of a thread."),
        disablePreview: z.boolean().optional().describe("true stops BulkPublish attaching the link card a post with no photo, video or document shows for the first link in its text, so the link is published as text only (default false). No effect on a post with media. Set on each network separately."),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's Bluesky destinations."),
    mastodon: z
      .object({
        repostId: z.string().optional().describe("With postTypeOverrides.mastodon = 'repost': the status URL or ID to boost."),
        poll: z
          .object({
            options: z.array(z.string()).describe("2 to 4 choices, each 1 to 50 characters."),
            expiresIn: z.number().describe("Seconds the poll stays open, 300 to 2629746."),
            multiple: z.boolean().optional().describe("Voters may pick more than one choice (default false)."),
            hideTotals: z.boolean().optional().describe("Hide counts until the poll ends (default false)."),
          })
          .optional()
          .describe("Adds a poll. Cannot be combined with media. First post of a thread. A server with tighter limits refuses it at publish time."),
        sensitive: z.boolean().optional().describe("Hides attached media behind a click (default false). No effect without media. Applies to every part of a thread."),
        quoteId: z.string().optional().describe("The post to quote: its URL, or its status ID on your own server. Needs a server running Mastodon 4.5 or later, otherwise publishing fails and nothing is posted."),
      })
      .passthrough()
      .optional()
      .describe("Options for the post's Mastodon destinations."),
    discord: channelKeyedOrFlat(DISCORD_OPTIONS)
      .optional()
      .describe(
        'Discord options, nested under the BulkPublish channel id: { "12": { "channelId": "1090123456789012345" } }. A flat object applies to every Discord channel on the post. The inner channelId is the target Discord text channel. Posting uses a global bot token, so failures are permission problems, never a reconnect issue.'
      ),
    telegram: channelKeyedOrFlat(TELEGRAM_OPTIONS)
      .optional()
      .describe(
        'Telegram options, nested under the BulkPublish channel id: { "12": { "silent": true } }. A flat object applies to every Telegram channel on the post. The destination chat is fixed when the channel is connected. Markdown in the content is rendered as Telegram formatting, the same syntax Discord reads: **bold**, *italic*, __underline__, ~~strike~~, ||spoiler||, `code` and [anchor text](https://…); a backslash keeps a mark literal. Text over the 1024-char caption limit is posted as a second message alongside captionless media. Attached GIFs, audio and other files are sent as an animation, an audio file or a document according to their type.'
      ),
    tumblr: channelKeyedOrFlat(TUMBLR_OPTIONS)
      .optional()
      .describe(
        'Tumblr options, nested under the BulkPublish channel id: { "12": { "blogName": "myblog", "tags": ["art"] } } (tags: array of strings or one comma-separated string). A flat object applies to every Tumblr channel on the post. Up to 30 images OR exactly one video per post.'
      ),
    snapchat: channelKeyedOrFlat(SNAPCHAT_OPTIONS)
      .optional()
      .describe(
        'Snapchat options, nested under the BulkPublish channel id: { "12": { "title": "My story" } }. A flat object applies to every Snapchat channel on the post. Post types: story (default), saved_story, spotlight. Every Snapchat post requires exactly ONE image or video (vertical, story videos 5\u201360s, spotlight 6\u201360s video-only, saved_story videos not length-checked, max 1GB; a video outside its range is refused when the post is scheduled or published). The caption is NOT sent for plain stories \u2014 it is only the Spotlight description (160 chars max) and the Saved Story title fallback. First comments are not supported.'
      ),
    shopify: channelKeyedOrFlat(SHOPIFY_OPTIONS)
      .optional()
      .describe(
        'Shopify Blog (opening in stages, so not every organization has one) options, nested under the BulkPublish channel id: { "12": { "title": "How to care for linen", "tags": ["guides"] } }. A flat object applies to every Shopify Blog channel on the post. The post becomes an article: plain text up to 100,000 characters, and only the first image is used. First comments are not supported.'
      ),
    webflow: channelKeyedOrFlat(WEBFLOW_OPTIONS)
      .optional()
      .describe(
        'Webflow CMS (opening in stages, so not every organization has one) options, nested under the BulkPublish channel id: { "12": { "title": "Inside our rebrand", "slug": "rebrand" } }. A flat object applies to every Webflow CMS channel on the post. The post becomes an item in the connected collection: plain text up to 100,000 characters, images only (the first fills the image field, the rest follow the text). No tags, no first comments.'
      ),
    dribbble: channelKeyedOrFlat(DRIBBBLE_OPTIONS)
      .optional()
      .describe(
        'Dribbble (opening in stages, so not every organization has it) options, nested under the BulkPublish channel id: { "12": { "title": "Banking app onboarding", "tags": ["ui", "mobile"] } }. A flat object applies to every Dribbble channel on the post. The post becomes a shot: an image is required (JPG, PNG or GIF, up to 8 MB) at exactly 400×300, 800×600 or 1600×1200 pixels (another size is refused when the post is scheduled or published; drafts are not checked), only the first is used, no video; text up to 5,000 characters becomes the description. Other people see the shot only when the account is a Dribbble Designer Account; otherwise only its owner does, and it still reports published. No first comments.'
      ),
    wordpress: channelKeyedOrFlat(WORDPRESS_OPTIONS)
      .optional()
      .describe(
        'WordPress (opening in stages, so not every organization has it) options, nested under the BulkPublish channel id: { "12": { "title": "How we roast our beans", "categoryIds": [4], "tags": ["coffee"] } }. A flat object applies to every WordPress channel on the post. The post becomes an entry on the self-hosted site: plain text up to 100,000 characters. Up to 20 files: images of 20 MB each and at most 5 videos of 200 MB each; the first image becomes the featured image and the rest follow the text. No first comments.'
      ),
    wpcom: channelKeyedOrFlat(WORDPRESS_OPTIONS)
      .optional()
      .describe(
        'WordPress.com (opening in stages, so not every organization has it) options, nested under the BulkPublish channel id: { "12": { "title": "Three days in Lisbon", "tags": ["travel"] } }. A flat object applies to every WordPress.com channel on the post. The post becomes an entry on the blog: plain text up to 100,000 characters. Up to 20 images of 20 MB each, no video; the first becomes the featured image. The options are the same as for wordpress. No first comments.'
      ),
    ghost: channelKeyedOrFlat(GHOST_OPTIONS)
      .optional()
      .describe(
        'Ghost (opening in stages, so not every organization has it) options, nested under the BulkPublish channel id: { "12": { "title": "Notes on a quiet launch", "tags": ["launches"] } }. A flat object applies to every Ghost channel on the post. The post becomes a post on the site: plain text up to 100,000 characters. Up to 20 images of 20 MB each, no video; the first becomes the feature image. It is not sent to members by email. No first comments.'
      ),
    devto: channelKeyedOrFlat(DEVTO_OPTIONS)
      .optional()
      .describe(
        'DEV (opening in stages, so not every organization has it) options, nested under the BulkPublish channel id: { "12": { "title": "Paging without offsets", "tags": ["webdev", "database"] } }. A flat object applies to every DEV channel on the post. The post becomes an article: Markdown up to 100,000 characters. Up to 20 images of 20 MB each, no video; the first becomes the cover. DEV shows the images from BulkPublish, so deleting a file from the media library removes it from the article. No first comments.'
      ),
    blogger: channelKeyedOrFlat(BLOGGER_OPTIONS)
      .optional()
      .describe(
        'Blogger (opening in stages, so not every organization has it) options, nested under the BulkPublish channel id: { "12": { "title": "Spring term dates", "labels": ["school"] } }. A flat object applies to every Blogger channel on the post. The post goes on a blog of the connected Google account: plain text up to 100,000 characters. Up to 20 images of 20 MB each, no video; the first goes above the text. Blogger shows the images from BulkPublish, so deleting a file from the media library removes it from the post. No first comments.'
      ),
    lemmy: channelKeyedOrFlat(LEMMY_OPTIONS)
      .optional()
      .describe(
        'Lemmy (opening in stages, so not every organization has it) options, nested under the BulkPublish channel id: { "12": { "title": "We open-sourced our backup tool", "community": "selfhosted@lemmy.world" } }. A flat object applies to every Lemmy channel on the post. The post goes to one community: a title, Markdown text up to 10,000 characters, and either a link or one image (up to 10 MB; only the first is used). No video, no first comments.'
      ),
    website: channelKeyedOrFlat(WEBSITE_OPTIONS)
      .optional()
      .describe(
        'Website options, nested under the BulkPublish channel id: { "12": { "title": "Open day on Saturday" } }. A flat object applies to every Website channel on the post. The post is added to a block on the customer\'s own site (Google Sites, Weebly, Jimdo Creator or any site that takes HTML), which shows the newest 20: plain text up to 100,000 characters. Up to 20 images of 20 MB each, no video; the first goes above the text. The block shows the images from BulkPublish, so deleting a file from the media library removes it from the site. No first comments.'
      ),
  })
  .optional()
  .describe(
    'Platform-specific settings, e.g. { "youtube": { "title": "…", "privacyStatus": "public" } }. Discord, Telegram, Tumblr, Snapchat, Shopify Blog, Webflow CMS, Dribbble, WordPress, WordPress.com, Ghost, DEV, Blogger, Lemmy and Website nest their options under the BulkPublish channel id, e.g. { "discord": { "12": { "channelId": "1090123456789012345" } } }. Full per-platform option lists (polls, quotes, tags, drafts, settings) are on each platform key; bad values are refused with 400 VALIDATION_ERROR. The first comment is _firstComment at the top level (every network) or inside a platform key (that network only).'
  );

// Schedules take the same platformSpecific with looser checking. Values are
// platform objects, except _firstComment at the top level, which is text: a
// record of records refused it outright.
export const SCHEDULE_PLATFORM_SPECIFIC_SCHEMA = z
  .record(z.string(), z.union([z.string(), z.record(z.string(), z.unknown())]))
  .optional();

/** `postTypes` on the post analytics reads. */
const POST_TYPES_FILTER_SCHEMA = z
  .string()
  .optional()
  .describe(
    "Comma-separated post types each destination was published as, e.g. \"reel,story\": post, video, reel, short, story, spotlight, carousel, thread, poll, article, document, event, offer, repost, unknown. Unknown values are ignored."
  );

/** A schedule's per-platform captions. Open keys: the server takes any platform. */
/** What a schedule copies onto every post besides its text, files and channels. */
const SCHEDULE_REPLAYED_OPTIONS = {
  linkTrackingOverride: z.boolean().nullable().optional().describe("Optional. Link tracking for every post the schedule creates: true shortens and counts links, false publishes them as written, null follows the organization's setting. On an update, omit to keep the stored value."),
  autoPlugEnabled: z.boolean().optional().describe("Optional (default false). Comment autoPlugText on each post the schedule creates once it reaches autoPlugThreshold likes."),
  autoPlugText: z.string().nullable().optional().describe("Optional. The comment autoPlugEnabled posts. Without it nothing is posted."),
  autoPlugThreshold: z.number().int().min(0).optional().describe("Optional (default 50). Likes that trigger the comment."),
  autoRepostEnabled: z.boolean().optional().describe("Optional (default false). Repost each post the schedule creates once it reaches autoRepostThreshold likes."),
  autoRepostThreshold: z.number().int().min(0).optional().describe("Optional (default 100). Likes that trigger the repost."),
};
const SCHEDULE_REPLAYED_KEYS = Object.keys(SCHEDULE_REPLAYED_OPTIONS) as Array<keyof typeof SCHEDULE_REPLAYED_OPTIONS>;

const SCHEDULE_PLATFORM_CONTENT_SCHEMA = z.record(z.string(), z.string()).optional();

const PLATFORM_CONTENT_SCHEMA = z
  .object({
    facebook: z.string().optional().describe("Text published on Facebook in place of content."),
    instagram: z.string().optional().describe("Text published on Instagram in place of content."),
    x: z.string().optional().describe("Text published on X in place of content."),
    tiktok: z.string().optional().describe("Text published on TikTok in place of content."),
    youtube: z.string().optional().describe("Text published on YouTube in place of content."),
    threads: z.string().optional().describe("Text published on Threads in place of content."),
    bluesky: z.string().optional().describe("Text published on Bluesky in place of content."),
    pinterest: z.string().optional().describe("Text published on Pinterest in place of content."),
    linkedin: z.string().optional().describe("Text published on LinkedIn in place of content."),
    mastodon: z.string().optional().describe("Text published on Mastodon in place of content."),
    gmb: z.string().optional().describe("Text published on Google Business Profile in place of content."),
    discord: z.string().optional().describe("Text published on Discord in place of content."),
    telegram: z.string().optional().describe("Text published on Telegram in place of content."),
    tumblr: z.string().optional().describe("Text published on Tumblr in place of content."),
    snapchat: z.string().optional().describe("Text published on Snapchat in place of content."),
    shopify: z.string().optional().describe("Article text published on Shopify Blog in place of content."),
    webflow: z.string().optional().describe("Article text published on Webflow CMS in place of content."),
    dribbble: z.string().optional().describe("Text published on Dribbble in place of content."),
    wordpress: z.string().optional().describe("Article text published on WordPress in place of content."),
    wpcom: z.string().optional().describe("Article text published on WordPress.com in place of content."),
    ghost: z.string().optional().describe("Article text published on Ghost in place of content."),
    devto: z.string().optional().describe("Article text published on DEV in place of content."),
    blogger: z.string().optional().describe("Article text published on Blogger in place of content."),
    lemmy: z.string().optional().describe("Text published on Lemmy in place of content."),
    website: z.string().optional().describe("Text published on the user's own website in place of content."),
  })
  .optional()
  .describe(
    'Per-platform content overrides, e.g. { "x": "Short tweet", "linkedin": "Longer LinkedIn post" }.'
  );

// Which of the post's attached files each platform publishes. Keys are the
// platform names, each a list of media file ids that must also be attached.
const PLATFORM_MEDIA_FILE_IDS_SCHEMA = z
  .object(
    Object.fromEntries(
      PLATFORM_ENUM.options.map((p) => [
        p,
        z.array(z.number().int().positive()).max(35).optional().describe(`Media file IDs published on ${p}, in this order. [] publishes it without media.`),
      ])
    ) as Record<string, z.ZodOptional<z.ZodArray<z.ZodNumber>>>
  )
  .optional()
  .describe(
    'Which of the attached files (mediaFileIds) each platform publishes, keyed by platform, e.g. { "instagram": [12, 14], "x": [12], "linkedin": [] }. A platform that is not listed publishes all of mediaFileIds, in order. A listed platform publishes exactly the files in its list, in that order; an empty list publishes it without media. Every id must also be in mediaFileIds, or the request is refused with 400 VALIDATION_ERROR. Each platform\'s media limits are checked against its own list. Ignored for thread posts, whose parts carry their own media. Instagram\'s userTags mediaIndex keeps counting mediaFileIds; TikTok\'s photoCoverIndex counts the images in TikTok\'s own list.'
  );

// ---------------------------------------------------------------------------
// HTTP helper
// ---------------------------------------------------------------------------

interface ApiResponse<T = unknown> {
  ok: boolean;
  status: number;
  data: T;
}

async function api<T = unknown>(
  method: string,
  path: string,
  body?: unknown
): Promise<ApiResponse<T>> {
  const network = networkScope.getStore();
  if (network) path = scopePath(network, method, path);
  const url = `${BASE_URL}${path}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${activeApiKey()}`,
    "Content-Type": "application/json",
  };

  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = (await res.json().catch(() => ({}))) as T;
  if (res.ok && path.startsWith("/api/media")) rememberMediaTypes(activeApiKey(), data);
  if (res.ok && network) data = scopeData(network, method, path, data) as T;
  return { ok: res.ok, status: res.status, data };
}

// The API's refusals are written for the web app and often end in an upgrade
// remedy ("Upgrade to Pro to use it.", "Upgrade to Pro or Business to post to
// it."). OpenAI's plugin guidelines say a plugin "must not display subscription
// plans, initiate new subscriptions, or promote upgrades", and both directories
// read this one server, so our upgrade sentences are dropped here. Only OUR
// phrasings are matched ("Upgrade to <plan>", "Upgrade to resume/enable/unlock",
// "Upgrade for …", "Upgrade, or …"), so a network's own advice such as
// Hashnode's "Upgrade the publication in its Hashnode dashboard" survives.
// A sentence that offers another way out keeps it: "Upgrade to Pro for more
// storage, or free space by removing unused media" becomes "Free space by
// removing unused media". Saying which plan a feature is on stays: that tells
// the user why the call failed, it does not sell anything.
const OUR_UPGRADE = String.raw`Upgrade(?: to (?:Pro|Business|Agency|Lifetime|Free|resume|enable|unlock)\b| for\b|,)`;
export function withoutUpsell(text: string): string {
  return text
    // "Upgrade, or turn off another feed, to resume it." -> "Turn off another feed to resume it."
    .replace(/(^|\s)Upgrade, or ([^,.!?]+), (to [^.!?]+[.!?])/g, (_m, sp: string, alt: string, rest: string) => `${sp}${alt.charAt(0).toUpperCase()}${alt.slice(1)} ${rest}`)
    .replace(new RegExp(String.raw`(^|\s)${OUR_UPGRADE}[^,.!?]*, or (\w)`, "g"), (_m, sp: string, c: string) => sp + c.toUpperCase())
    .replace(new RegExp(String.raw`(^|\s)${OUR_UPGRADE}[^.!?]*[.!?]?`, "g"), "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function formatResponse(res: ApiResponse): string {
  if (!res.ok) {
    // The API answers with either { error: { message, code } } or a bare
    // { error: "text" }. The bare form used to fall through to "HTTP 400
    // error" — the generic error the directory review rejects.
    const err = res.data as { error?: string | { message?: string; hint?: string }; message?: string };
    const raw =
      (typeof err?.error === "string" ? err.error : err?.error?.message) ||
      err?.message ||
      `HTTP ${res.status} error`;
    const msg = withoutUpsell(raw) || "This is not available on your current plan.";
    // A coded refusal can carry a remedy. Append it after the message — never
    // instead of it — so the text still starts with "Error: <message>" and
    // attachStructured still flags it as isError.
    const rawHint = typeof err?.error === "object" ? err.error?.hint : undefined;
    const hint = typeof rawHint === "string" ? withoutUpsell(rawHint) : "";
    if (hint && !msg.includes(hint)) return `Error: ${msg} ${hint}`;
    return `Error: ${msg}`;
  }
  return JSON.stringify(res.data, null, 2);
}

// ---------------------------------------------------------------------------
// Tool output schemas (MCP Connectors Directory recommendation)
// ---------------------------------------------------------------------------
// OpenAI's review flags every tool with no outputSchema: without one the host
// only sees an opaque JSON blob in a text block. The five widget tools declare
// theirs inline (registerWidget); these are the fifteen plain tools.
//
// Deliberately lenient, same rule as the widget schemas: every field optional
// and nullable, numerics accept string-encoded values, objects pass extras
// through. The schema documents the shape for the host without ever rejecting
// real API output — and the SDK REJECTS the whole call when structuredContent
// fails validation, so a strict schema here would turn a cosmetic warning into
// an outage. Shapes traced from the webapp handlers, not guessed.
const sStr = () => z.string().nullish();
const sNum = () => z.union([z.number(), z.string()]).nullish();
const sBool = () => z.boolean().nullish();
const sObj = (shape: Record<string, z.ZodTypeAny> = {}) =>
  z.object(shape).passthrough().nullish();
const sArr = (shape: Record<string, z.ZodTypeAny> = {}) =>
  z.array(z.object(shape).passthrough()).nullish();

// Lists of plain strings, and maps keyed by a name the schema cannot list in
// advance (a platform, a date). Same leniency as above.
const sStrArr = () => z.array(z.string()).nullish();
const sMap = (value: z.ZodTypeAny = z.any()) => z.record(z.string(), value).nullish();

// A workspace member, as embedded in posts and conversations.
const USER_REF: Record<string, z.ZodTypeAny> = {
  id: sNum().describe("The member's user ID."),
  name: sStr().describe("The member's display name."),
  image: sStr().describe("Address of the member's avatar, or null."),
};

// One media file, as returned by the media tools and embedded in posts.
const MEDIA_SHAPE: Record<string, z.ZodTypeAny> = {
  id: sNum().describe("The file's ID. This is what mediaFileIds takes."),
  fileName: sStr().describe("The file's name."),
  mimeType: sStr().describe("The file's type, e.g. image/jpeg or video/mp4."),
  sizeBytes: sNum().describe("The file's size in bytes."),
  width: sNum().describe("Width in pixels."),
  height: sNum().describe("Height in pixels."),
  duration: sNum().describe("Length of a video in seconds; null for an image."),
  altText: sStr().describe("Alternative text saved for the file, or null."),
  originalUrl: sStr().describe("Address of the file as uploaded."),
  thumbnailUrl: sStr().describe("Address of a small still of the file."),
  previewUrl: sStr().describe("Address of a medium-sized still of the file."),
  createdAt: sStr().describe("ISO 8601 time the file was uploaded."),
};

// One destination of a post.
const POST_PLATFORM_SHAPE: Record<string, z.ZodTypeAny> = {
  id: sNum().describe("The destination's ID (postPlatformId), used when replying to or moderating a comment."),
  channelId: sNum().describe("The connected account this destination publishes to."),
  platform: sStr().describe("The network, e.g. instagram or linkedin."),
  status: sStr().describe("This destination's own publish status, e.g. pending, published or failed."),
  platformPostId: sStr().describe("The network's ID for the published post, or null before it is published."),
  platformUrl: sStr().describe("Public link to the published post, or null when there is none."),
  errorMessage: sStr().describe("Why this destination failed, or null."),
  retryCount: sNum().describe("How many times publishing has been retried."),
  maxRetries: sNum().describe("How many retries are allowed."),
  publishedAt: sStr().describe("ISO 8601 time this destination was published."),
};

const LABEL_SHAPE: Record<string, z.ZodTypeAny> = {
  id: sNum().describe("The label's ID. This is what the labels input of create_post takes."),
  name: sStr().describe("The label's name."),
  color: sStr().describe("The label's colour as a hex code."),
};

// One post, as returned by GET/POST/PATCH /api/posts[/{id}] and the publish route.
const POST_SHAPE: Record<string, z.ZodTypeAny> = {
  id: sNum().describe("The post's ID, used by get_post, update_post, publish_post and delete_post."),
  content: sStr().describe("The post's main text."),
  status: sStr().describe("draft, scheduled, publishing, processing, published, partial or failed."),
  scheduledAt: sStr().describe("ISO 8601 time the post is scheduled for."),
  timezone: sStr().describe("Time zone the schedule was set in."),
  publishedAt: sStr().describe("ISO 8601 time the post was published."),
  createdAt: sStr().describe("ISO 8601 time the post was created."),
  updatedAt: sStr().describe("ISO 8601 time the post last changed. Pass it as ifUnmodifiedSince to update_post, approve_post or reject_post."),
  approvalStatus: sStr().describe("Team approval state: none, pending, approved or rejected."),
  rejectionReason: sStr().describe("The reason given when the post was rejected, or null."),
  publishWhenApproved: sBool().describe("Whether the post publishes on its own once approved."),
  author: sObj(USER_REF).describe("Who wrote the post: { id, name, image }. Null when that account is gone."),
  approver: sObj(USER_REF).describe("Who approved it: { id, name, image }. Null unless approvalStatus is approved."),
  assignee: sObj(USER_REF).describe("Who is expected to act on it next: { id, name, image }. Null when nobody is."),
  // POST and PATCH /api/posts echo the stored row, where this is the list of
  // media file IDs; GET resolves them to file objects. Declaring objects only
  // made every create_post/update_post WITH media fail output validation after
  // the post had already been saved (2026-09-11) — the host then reported an
  // error for a post that existed, which is how a retry duplicates it.
  mediaFiles: z.array(z.union([z.number(), z.string(), z.object({}).passthrough()])).nullish().describe("Media on the post itself: file IDs after create_post or update_post, full file objects from get_post and list_posts."),
  postPlatforms: sArr(POST_PLATFORM_SHAPE).describe("One entry per destination, with its platform and its own publish status."),
  labels: sArr(LABEL_SHAPE).describe("Labels on the post."),
  // Documentation only: z.any() accepts every value, so these can never fail
  // output validation whatever the API sends. .optional() is load-bearing:
  // without it the published schema lists them as required, and a host that
  // validates would refuse every create_post result, which has none of them.
  platformContent: z.any().optional().describe("Text that replaces content on one network, keyed by platform."),
  platformMediaFileIds: z.any().optional().describe("Which of the post's media file IDs each platform publishes, keyed by platform. A platform that is not listed publishes all of mediaFiles; an empty list publishes it without media."),
  threadParts: z.any().optional().describe("For a thread post: its parts, in order."),
  threadMediaFiles: z.any().optional().describe("get_post and list_posts: the media the thread parts reference. Not included in mediaFiles."),
  recurringSchedule: z.any().optional().describe("get_post and list_posts: the repeat schedule the post belongs to, or null."),
};

// The figures one metrics snapshot carries.
const METRIC_FIGURES: Record<string, z.ZodTypeAny> = {
  impressions: sNum().describe("Times the post was shown."),
  likes: sNum().describe("Likes or reactions."),
  comments: sNum().describe("Comments or replies."),
  shares: sNum().describe("Shares or reposts."),
};

// One weekday-and-hour slot of the best-times summary.
const BEST_TIME_SLOT: Record<string, z.ZodTypeAny> = {
  weekday: sStr().describe("monday to sunday, in the summary's timezone."),
  hour: sNum().describe("0 to 23, in the summary's timezone."),
  posts: sNum().describe("Destinations published in this slot."),
  avgEngagements: sNum().describe("Average likes, comments, shares and clicks per destination."),
  avgImpressions: sNum().describe("Average impressions, or null when no post in the slot reports them."),
};
const BT_FIELDS: Record<string, z.ZodTypeAny> = {
  timezone: sStr().describe("The timezone weekday and hour are in."),
  postCount: sNum().describe("Destinations counted in the averages."),
  excludedPosts: sNum().describe("Destinations left out because their network cannot report engagements or they have not been measured yet."),
  minPosts: sNum().describe("Posts a slot needs before it can be recommended (3)."),
  slots: sArr(BEST_TIME_SLOT).describe("Every weekday-and-hour slot with at least one post, Monday 00:00 first."),
  best: sArr(BEST_TIME_SLOT).describe("Up to 5 slots with at least minPosts posts, highest avgEngagements first. Empty when enoughData is false."),
  enoughData: sBool().describe("false when no slot has enough posts to recommend; say so rather than guessing."),
};
const SAVED_REPLY_SHAPE: Record<string, z.ZodTypeAny> = {
  id: sNum().describe("The saved reply's ID."),
  name: sStr().describe("Its name."),
  body: sStr().describe("The reply text, with any {{placeholder}} left as written."),
  createdBy: sStr().describe("User ID of the member who created it."),
  updatedAt: sStr().describe("When it was last changed."),
};

export const TOOL_OUTPUT_SCHEMAS: Record<string, Record<string, z.ZodTypeAny>> = {
  list_channels: {
    channels: sArr({
      id: sNum().describe("The channel's ID. This is the channelId that create_post and update_post take."),
      platform: sStr().describe("The network, e.g. instagram or linkedin."),
      accountName: sStr().describe("The connected account's name or handle."),
      isActive: sBool().describe("false when the channel has been disconnected."),
      needsReconnect: sBool().describe("true when the account must be reconnected before it can publish."),
      tokenStatus: sStr().describe("State of the connection to the network, e.g. valid."),
      profileImage: sStr().describe("Address of the account's picture, or null."),
    }).describe("Connected accounts. Each one's id is the channelId that create_post and update_post take."),
    capabilities: sObj({
      canCreatePosts: sBool().describe("Whether the caller may create and edit posts."),
      canPublishPosts: sBool().describe("Whether the caller may publish or schedule without approval."),
      canApprovePosts: sBool().describe("Whether the caller may approve or reject posts."),
    }).describe("Whether the caller may create, publish or approve posts, from its team role and its API key: a read-only key is false for all three."),
  },
  list_posts: {
    posts: sArr(POST_SHAPE).describe("The posts on this page."),
    total: sNum().describe("Posts matching the filters, across every page."), page: sNum().describe("This page's number."), limit: sNum().describe("Page size used."), totalPages: sNum().describe("How many pages there are."),
  },
  get_post: POST_SHAPE,
  create_post: POST_SHAPE,
  update_post: POST_SHAPE,
  publish_post: POST_SHAPE,
  retry_post: {
    ...POST_SHAPE,
    retriedCount: sNum().describe("How many destinations were retried."),
    skippedMaxRetries: sNum().describe("Destinations skipped for hitting the retry ceiling."),
  },
  delete_post: { success: sBool().describe("true when the post was deleted.") },
  get_post_metrics: {
    postId: sNum().describe("The post these metrics belong to."),
    platforms: sArr({
      platform: sStr().describe("The network this entry is for."),
      platformPostId: sStr().describe("The network's ID for the published post."),
      platformUrl: sStr().describe("Public link to the published post, or null."),
      status: sStr().describe("This destination's publish status."),
      metricsSupported: sBool().describe("false when this destination can never have metrics of its own."),
      supportedMetrics: sStrArr().describe("The metric names this network can report. A name not listed is a stored zero, not a measurement, so report it as unavailable."),
      linkClicks: sNum().describe("Clicks on bulkpubli.sh short links in this post, counted by BulkPublish. Separate from the network's own clicks; never add the two."),
      latest: sObj({
        ...METRIC_FIGURES,
        reach: sNum().describe("Distinct accounts that saw the post."),
        saves: sNum().describe("Saves or bookmarks."),
        clicks: sNum().describe("Clicks as reported by the network."),
        videoViews: sNum().describe("Video views."),
        engagementRate: sNum().describe("Engagement as a share of impressions."),
        platformSpecificMetrics: z.any().optional().describe("Extra figures only this network reports."),
        fetchedAt: sStr().describe("ISO 8601 time these figures were read."),
      }).describe("The most recent figures for this destination; null when none have been read yet."),
      history: sArr({ ...METRIC_FIGURES, fetchedAt: sStr().describe("ISO 8601 time of this earlier reading.") }).describe("Earlier readings, newest first."),
    }).describe("One entry per destination with its own figures, plus metricsSupported and supportedMetrics."),
    totals: sObj({
      ...METRIC_FIGURES,
      clicks: sNum().describe("Clicks as reported by the networks."),
      videoViews: sNum().describe("Video views."),
      linkClicks: sNum().describe("Short-link clicks counted by BulkPublish."),
    }).describe("Sums across destinations: impressions, likes, comments, shares, clicks, videoViews and linkClicks."),
  },
  // GET /api/labels answers with a bare array, which attachStructured wraps.
  list_labels: { items: sArr(LABEL_SHAPE).describe("The workspace's labels. id is what the labels input of create_post takes.") },
  get_channel_options: {
    type: sStr().describe("boards, sections, playlists, blogs, channels, locations, creator_info, audio, types, terms, parents or categories."),
    items: sArr({
      id: sNum().describe("The option's ID, for the matching platformSpecific field. WordPress post types have a slug instead."),
      name: sStr().describe("The option's name."),
      title: sStr().describe("Instagram audio: the track title."),
      artist: sStr().describe("Instagram audio: the artist, when known."),
      coverUrl: sStr().describe("Instagram audio: the track's artwork, when it has one. The link expires."),
      durationMs: sNum().describe("Instagram audio: the track's length in milliseconds, when known."),
      previewUrl: sStr().describe("Instagram audio: a short listening link, when there is one."),
      slug: sStr().describe("WordPress and WordPress.com post types: what postType takes."),
      parent: sNum().describe("WordPress and WordPress.com: the ID of the entry above this one, when there is one."),
      hierarchical: sBool().describe("WordPress and WordPress.com post types: entries can sit under one another (parentId)."),
      thumbnail: sBool().describe("WordPress and WordPress.com post types: the type takes a featured image."),
      taxonomies: sArr({
        slug: sStr().describe("The taxonomy's slug, for the taxonomy input."),
        name: sStr().describe("The taxonomy's name."),
        hierarchical: sBool().describe("Whether its terms nest."),
      }).describe("WordPress and WordPress.com post types: what entries can be filed under."),
    }).describe("The options of that type. Use an item's id in the matching platformSpecific field (for Instagram audio, platformSpecific.instagram.audio.audioId)."),
    defaultId: sStr().describe("Blogger: the account's default blog, when one is set and the account still has it."),
    info: sObj({
      nickname: sStr().describe("TikTok: the creator's display name."),
      avatarUrl: sStr().describe("TikTok: address of the creator's picture."),
      privacyLevelOptions: sStrArr().describe("TikTok: the privacy levels a post may use on this account."),
      commentDisabled: sBool().describe("TikTok: true when the account has comments turned off."),
      duetDisabled: sBool().describe("TikTok: true when the account has duets turned off."),
      stitchDisabled: sBool().describe("TikTok: true when the account has stitches turned off."),
      maxVideoPostDurationSec: sNum().describe("TikTok: the longest video, in seconds, this account may post."),
    }).describe("Extra details for types that are not a list, such as creator_info."),
    unavailable: z.union([z.boolean(), z.string()]).nullish().describe("Set when the options cannot be offered for this channel. Threads: true until location tagging is granted. Instagram audio: 'facebook_required' (the account must be reconnected with Facebook to add music) or 'disabled' (music is not available for this workspace right now)."),
  },
  update_channel: { success: sBool().describe("true when the settings were saved.") },
  approve_post: POST_SHAPE,
  reject_post: POST_SHAPE,
  get_queue_slot: {
    scheduledAt: sStr().describe("ISO timestamp of the next free slot."),
    dayLabel: sStr().describe('Human label, e.g. "Today" or "Wed, Feb 14".'),
  },
  list_media: {
    files: sArr(MEDIA_SHAPE).describe("Media files on this page. id is what mediaFileIds takes."),
    page: sNum().describe("This page's number."), limit: sNum().describe("Page size used."), total: sNum().describe("Files matching the filters, across every page."),
  },
  upload_media: {
    file: sObj(MEDIA_SHAPE).describe("The stored media file. file.id is what mediaFileIds takes."),
    // The result is { file } only. These five top-level keys have never been
    // sent; they stay declared (optional) because dropping a top-level key is
    // the one schema edit a strictly-validating host could object to.
    id: sNum().describe("Not filled in. Read file.id."), url: sStr().describe("Not filled in. Read file.originalUrl."), filename: sStr().describe("Not filled in. Read file.fileName."), mimeType: sStr().describe("Not filled in. Read file.mimeType."), sizeBytes: sNum().describe("Not filled in. Read file.sizeBytes."),
  },
  create_media_upload: {
    uploadUrl: sStr().describe("Address to send the file's bytes to with an HTTP PUT."),
    r2Key: sStr().describe("Reference for this upload; pass it to finalize_media_upload."),
    expiresIn: sNum().describe("Seconds until uploadUrl stops working."),
  },
  finalize_media_upload: { file: sObj(MEDIA_SHAPE).describe("The new media file. Its id is what mediaFileIds takes.") },
  get_account_analytics: {
    metrics: sArr({
      channelId: sNum().describe("The channel this snapshot belongs to."),
      date: sStr().describe("The day of the snapshot, YYYY-MM-DD."),
      followers: sNum().describe("Followers on that day."),
      impressions: sNum().describe("Impressions that day."),
      reach: sNum().describe("Reach that day."),
      profileViews: sNum().describe("Profile views that day (Facebook only; 0 elsewhere means not reported)."),
      websiteClicks: sNum().describe("Website clicks that day (Google Business only; 0 elsewhere means not reported)."),
      engagementRate: z.any().nullish().describe("Always null: no account-level rate is measured."),
    }).describe("Daily account snapshots, one per channel per day."),
    channels: sArr({
      id: sNum().describe("Channel id."),
      platform: sStr().describe("Platform key."),
      accountName: sStr().describe("The account's name on the platform."),
    }).describe("The channels the snapshots belong to."),
  },
  get_engagement_analytics: {
    totalImpressions: sNum().describe("Impressions across matching posts."),
    totalReach: sNum().describe("Reach across matching posts."),
    totalLikes: sNum().describe("Likes."),
    totalComments: sNum().describe("Comments."),
    totalShares: sNum().describe("Shares."),
    totalSaves: sNum().describe("Saves."),
    totalClicks: sNum().describe("Clicks."),
    totalVideoViews: sNum().describe("Video views."),
    avgEngagementRate: sNum().describe("Average post engagement rate."),
    byPlatform: sMap().describe("Totals per platform key."),
    byDay: z.array(z.any()).nullish().describe("Totals per day."),
    topPosts: z.array(z.any()).nullish().describe("Best posts by topBy (impressions unless set)."),
    allPosts: z.array(z.any()).nullish().describe("Every matching post with its per-platform metrics; empty when top is set."),
    unmeasuredPlatforms: z.array(z.any()).nullish().describe("Platforms in the window that cannot report per-post metrics; their zeros mean not reported."),
    bestTimes: sObj(BT_FIELDS).describe("With bestTimes: average engagements and impressions by weekday and hour, and the best slots."),
  },
  get_analytics: {
    totalPosts: sNum().describe("Posts in the date range."), published: sNum().describe("How many of them published."), failed: sNum().describe("How many failed."), scheduled: sNum().describe("Posts currently waiting to publish, whatever the date range."), partial: sNum().describe("How many published to only some destinations."),
    from: sStr().describe("Start of the date range."), to: sStr().describe("End of the date range."),
    byPlatform: sMap(z.object({
      total: sNum().describe("Destinations on this network in the range."),
      published: sNum().describe("How many of them published."),
      failed: sNum().describe("How many of them failed."),
    }).passthrough()).describe("Per platform: destinations in the range as { total, published, failed }."),
    byDay: sArr({
      date: sStr().describe("The day, as YYYY-MM-DD."),
      count: sNum().describe("Posts that went out that day."),
      platforms: sMap().describe("That day's count for each network, keyed by platform."),
    }).describe("Posts that went out per day: { date, count, platforms }."),
    publishedTimes: z.array(z.any()).nullish().describe("Not filled in by this tool."),
    previous: sObj({
      totalPosts: sNum().describe("Posts in the previous window."), published: sNum().describe("How many of them published."), failed: sNum().describe("How many failed."), scheduled: sNum().describe("Posts waiting to publish."), partial: sNum().describe("How many published to only some destinations."),
    }).describe("With compare: totalPosts, published, failed, scheduled and partial for the previous window; null when that window is not available."),
    previousWindow: sObj({
      from: sStr().describe("Start of the previous window."), to: sStr().describe("End of the previous window."), days: sNum().describe("Length of the window in days."), available: sBool().describe("false when the previous window cannot be compared."),
    }).describe("With compare: { from, to, days, available } for the previous window."),
  },
  // ---- Inbox profile (shapes from openapi.json, all lenient) --------------
  list_conversations: {
    conversations: sArr({
      id: sNum().describe("The conversation's ID, used by get_conversation, reply_to_conversation and update_conversation."),
      platform: sStr().describe("The network the conversation is on."),
      kind: sStr().describe("dm, review, comment or mention."),
      url: sStr().describe("Mentions only: a link to the post the mention was made in, when the network provides one."),
      labels: sArr(LABEL_SHAPE).describe("The conversation's Inbox labels. Change them with set_conversation_labels."),
      status: sStr().describe("open, archived or snoozed."),
      unreadCount: sNum().describe("Messages not yet read."),
      lastMessageAt: sStr().describe("ISO 8601 time of the newest message."),
      lastMessagePreview: sStr().describe("The start of the newest message."),
      rating: sNum().describe("For a review: its star rating; otherwise null."),
      canReply: sBool().describe("Whether a reply sent now can be delivered; replyNotice says why not."),
      replyNotice: sStr().describe("Why a reply cannot be sent, or a limit to know about; null when there is nothing to say."),
      participant: sObj({
        id: sNum().describe("The network's ID for the other person."),
        name: sStr().describe("Their display name."),
        handle: sStr().describe("Their handle on the network."),
        profileUrl: sStr().describe("Link to their profile."),
      }).describe("The other person in the conversation."),
      channel: sObj({
        id: sNum().describe("The connected account's channel ID."),
        accountName: sStr().describe("The connected account's name."),
      }).describe("The connected account the conversation belongs to."),
      assignee: sObj(USER_REF).describe("The member the conversation is assigned to, or null."),
    }).describe("The conversations on this page, newest first."),
    nextCursor: sStr().describe("Pass back as cursor for the next page; null on the last page."),
    offset: sNum().describe("Where this page started when paging by position; 0 when paging by cursor."),
    total: sNum().describe("How many conversations match the filters, across every page."),
  },
  get_conversation: {
    conversationId: sNum().describe("The conversation these messages belong to."),
    messages: sArr({
      id: sNum().describe("The message's ID."),
      direction: sStr().describe("in (from the other person), out (sent by the workspace) or note (an internal note for the team, never sent)."),
      text: sStr().describe("The message text."),
      sentAt: sStr().describe("ISO 8601 time the message was sent."),
      readAt: sStr().describe("ISO 8601 time the message was read, or null."),
      rating: sNum().describe("For a review: its star rating; otherwise null."),
      attachments: z.any().optional().describe("Files on the message as { name, type, url }, or null."),
      author: sObj(USER_REF).describe("For a sent message or a note: the member who wrote it; otherwise null."),
    }).describe("The messages in the conversation, oldest first."),
  },
  reply_to_conversation: { success: sBool().describe("true when the reply was sent."), messageId: sStr().describe("The platform's id for the sent message.") },
  update_conversation: { success: sBool().describe("true when the change was saved.") },
  list_post_comments: {
    postId: sNum().describe("The post these comments belong to."),
    platforms: sArr({
      postPlatformId: sNum().describe("The destination's ID. Pass it when replying to or moderating a comment."),
      platform: sStr().describe("The network this entry is for."),
      accountName: sStr().describe("The connected account the post went out from."),
      platformUrl: sStr().describe("Public link to the published post, or null."),
      engagement: sObj({
        comments: z.array(z.any()).nullish().describe("The comments on this destination, with their replies."),
        reactions: z.array(z.any()).nullish().describe("Reactions on this destination: { id, type, actor }."),
        hasMoreComments: sBool().describe("true when there are more comments than were returned."),
        hasMoreReactions: sBool().describe("true when there are more reactions than were returned."),
        commentActions: sStrArr().describe("The moderation actions available on this destination's comments."),
        notice: sStr().describe("Something to know about reading this destination's comments."),
        replyNotice: sStr().describe("Something to know before replying on this destination."),
      }).describe("This destination's comments and reactions; null when they could not be read."),
      error: sStr().describe("Why the comments could not be read, when they could not."),
    }).describe("One entry per destination: its comments and reactions under engagement, or error when they could not be read. postPlatformId identifies the destination when replying to or moderating a comment."),
  },
  reply_to_comment: { success: sBool().describe("true when the reply was posted."), replyId: sStr().describe("The platform's id for the new reply."), accountName: sStr().describe("The account the reply was posted as.") },
  moderate_comment: { success: sBool().describe("true when the action was applied."), action: sStr().describe("The action that was applied.") },
  // ---- Management tools joined to the hosted profile 2026-11-20 -----------
  // Shapes traced from the webapp routes (pages/api/...), all lenient.
  get_channel_health: {
    healthy: sBool().describe("true when the connection works."),
    tokenStatus: sStr().describe("valid, expired, error, or unknown (the live check was skipped)."),
    message: sStr().describe("What is wrong and what to do; absent when healthy."),
  },
  get_media: {
    file: sObj({
      id: sNum().describe("The file's ID, as passed in mediaFileIds."),
      fileName: sStr().describe("The original file name."),
      mimeType: sStr().describe("The file type, e.g. image/jpeg or video/mp4."),
      sizeBytes: sNum().describe("Size in bytes."),
      width: sNum().describe("Width in pixels."),
      height: sNum().describe("Height in pixels."),
      duration: sNum().describe("Length of a video in seconds, or null."),
      altText: sStr().describe("The file's alt text, or null."),
      originalUrl: sStr().describe("Address of the full-size file."),
      thumbnailUrl: sStr().describe("Address of a small preview, or null."),
      previewUrl: sStr().describe("Address of a medium preview, or null."),
      largeUrl: sStr().describe("Address of a large preview, or null."),
      isOriginalDeleted: sBool().describe("true when only the previews remain (the original was removed after publishing)."),
      createdAt: sStr().describe("When it was uploaded."),
    }).describe("The media file."),
  },
  update_media: {
    file: sObj({
      id: sNum().describe("The file's ID."),
      altText: sStr().describe("The alt text now saved, or null when cleared."),
    }).describe("The updated media file."),
  },
  delete_media: {
    success: sBool().describe("true when the file was deleted."),
    deletedId: sNum().describe("The ID of the deleted file."),
  },
  list_templates: {
    templates: sArr({
      id: sNum().describe("The template's ID."),
      name: sStr().describe("The template's name."),
      content: sStr().describe("The saved text."),
      kind: sStr().describe("caption (a whole post) or first_comment (text for a post's first comment)."),
      channelIds: z.array(z.any()).nullish().describe("Channels a caption template targets, or null."),
      postFormat: sStr().describe("The post format a caption template keeps, or null."),
      postTypeOverrides: sMap().describe("Per-platform post types a caption template keeps, or null."),
      mediaFileIds: z.array(z.any()).nullish().describe("Media a caption template keeps, or null."),
      media: z.array(z.any()).nullish().describe("Those media files with their preview addresses."),
      updatedAt: sStr().describe("When it was last changed."),
    }).describe("The workspace's saved templates."),
  },
  list_hashtag_groups: {
    groups: sArr({
      id: sNum().describe("The group's ID."),
      name: sStr().describe("The group's name."),
      hashtags: sStrArr().describe("The hashtags in the group."),
    }).describe("The workspace's hashtag groups, sorted by name."),
  },
  list_schedules: {
    items: sArr({
      id: sNum().describe("The schedule's ID, as update_schedule and delete_schedule take."),
      name: sStr().describe("The schedule's name."),
      frequency: sStr().describe("daily, weekly, biweekly or monthly."),
      timeOfDay: sStr().describe("Time it posts, HH:MM."),
      dayOfWeek: z.any().optional().describe("Weekly and biweekly: the day or days it posts on."),
      dayOfMonth: sNum().describe("Monthly: the day of the month."),
      timezone: sStr().describe("The timezone timeOfDay is in."),
      channelIds: z.array(z.any()).nullish().describe("The channels it posts to."),
      contentTemplate: sStr().describe("The text each run posts."),
      platformContent: sMap().describe("Captions used instead of contentTemplate, keyed by platform; {} when none."),
      labelIds: z.array(z.any()).nullish().describe("Post label IDs put on every post it creates; [] when none."),
      linkTrackingOverride: sBool().describe("Link tracking on every post it creates; null follows the organization's setting."),
      autoPlugEnabled: sBool().describe("Whether each post gets a comment once it reaches autoPlugThreshold likes."),
      autoPlugText: sStr().describe("That comment."),
      autoPlugThreshold: sNum().describe("Likes that trigger the comment."),
      autoRepostEnabled: sBool().describe("Whether each post is reposted once it reaches autoRepostThreshold likes."),
      autoRepostThreshold: sNum().describe("Likes that trigger the repost."),
      isActive: sBool().describe("false when the schedule is paused."),
      nextRunAt: sStr().describe("When it next posts, or null."),
      lastRunAt: sStr().describe("When it last posted, or null."),
    }).describe("The recurring schedules, newest first."),
  },
  update_schedule: {
    id: sNum().describe("The schedule's ID."),
    name: sStr().describe("The schedule's name."),
    frequency: sStr().describe("daily, weekly, biweekly or monthly."),
    timeOfDay: sStr().describe("Time it posts, HH:MM."),
    timezone: sStr().describe("The timezone timeOfDay is in."),
    isActive: sBool().describe("false when the schedule is paused."),
    nextRunAt: sStr().describe("When it next posts, recomputed after a timing change, or null."),
  },
  delete_schedule: { success: sBool().describe("true when the schedule was deleted.") },
  share_post: {
    shareToken: sStr().describe("The link's token."),
    url: sStr().describe("The review link. Anyone who has it can open the post without signing in."),
    created: sBool().describe("true when this call made the link; false when an existing one was returned."),
  },
  unshare_post: {
    success: sBool().describe("true when the call succeeded."),
    revoked: sBool().describe("true when a link existed and now no longer works; false when there was none."),
  },
  create_label: {
    id: sNum().describe("The new label's ID, as create_post and update_post take in labels."),
    name: sStr().describe("The label's name."),
    color: sStr().describe("The label's colour, as a hex value."),
    type: sStr().describe("What the label is for: post, media or inbox."),
  },
  // ---- Joined the hosted profile 2026-11-21 (shapes from openapi.json) ----
  add_conversation_note: {
    success: sBool().describe("true when the note was saved."),
    message: sObj({
      id: sNum().describe("The note's ID."),
      direction: sStr().describe("Always note."),
      text: sStr().describe("The note as saved."),
      sentAt: sStr().describe("ISO 8601 time it was added."),
      author: sObj(USER_REF).describe("The member the note was written as."),
    }).describe("The saved note."),
  },
  set_conversation_labels: {
    success: sBool().describe("true when the labels were set."),
    labelIds: z.array(z.union([z.number(), z.string()])).nullish().describe("The label IDs now on the conversation."),
  },
  list_saved_replies: {
    savedReplies: sArr(SAVED_REPLY_SHAPE).describe("The workspace's saved replies, sorted by name."),
    variables: sArr({
      key: sStr().describe("The placeholder, written in a reply as {{key}}."),
      description: sStr().describe("What it stands for."),
    }).describe("Placeholders a saved reply may contain. They are not filled in for you: replace them before sending."),
  },
  create_saved_reply: SAVED_REPLY_SHAPE,
  get_best_times: {
    from: sStr().describe("Start of the window."),
    to: sStr().describe("End of the window."),
    ...BT_FIELDS,
  },
  get_post_metrics_history: {
    postId: sNum().describe("The post."),
    publishedAt: sStr().describe("When it was published."),
    series: sArr({
      postPlatformId: sNum().describe("The destination."),
      platform: sStr().describe("The network."),
      channelId: sNum().describe("The connected account."),
      accountName: sStr().describe("The account's name."),
      metricsSupported: sBool().describe("false when this destination's figures are stored zeros, not measurements."),
      supportedMetrics: sStrArr().describe("The figures this network reports; others are stored zeros."),
      points: z.array(z.any()).nullish().describe("Readings, oldest first: { fetchedAt, impressions, reach, likes, comments, shares, saves, clicks, videoViews, engagementRate }."),
    }).describe("One series per destination."),
  },
  get_link_analytics: {
    from: sStr().describe("Start of the window."),
    to: sStr().describe("End of the window."),
    totalClicks: sNum().describe("Clicks on every tracked link in the window."),
    totalLinks: sNum().describe("Tracked links in the window."),
    links: sArr({
      shortUrl: sStr().describe("The short link."),
      originalUrl: sStr().describe("Where it leads."),
      clicks: sNum().describe("Clicks, bots and link previews excluded."),
      lastClickAt: sStr().describe("Time of the latest click, or null."),
      platform: sStr().describe("The network the post went to."),
      postId: sNum().describe("The post the link is in."),
      postContent: sStr().describe("The start of that post's text."),
    }).describe("Links, most clicked first, at most 2,000."),
    previous: sObj({ totalClicks: sNum().describe("Clicks in the previous window."), totalLinks: sNum().describe("Links in the previous window.") }).describe("With compare: the previous window's totals, or null."),
  },
  create_schedule: {
    id: sNum().describe("The new schedule's ID, as update_schedule and delete_schedule take."),
    name: sStr().describe("The schedule's name."),
    frequency: sStr().describe("daily, weekly, biweekly or monthly."),
    timeOfDay: sStr().describe("Time it posts, HH:MM."),
    timezone: sStr().describe("The timezone timeOfDay is in."),
    isActive: sBool().describe("false when the schedule is paused."),
    nextRunAt: sStr().describe("When it first posts, or null."),
  },
  bulk_posts: {
    success: sBool().describe("true when the action ran."),
    action: sStr().describe("The action that ran."),
    affected: sNum().describe("How many posts it applied to."),
    skippedInProgress: sNum().describe("delete: posts left alone because they were being published."),
  },
};

// Turns a plain tool's text-only result into one carrying structuredContent,
// which the SDK requires whenever a tool declares an outputSchema. formatResponse
// prefixes every failure with "Error: " (both the API's !ok path and the local
// guards, e.g. an unreadable file), and the SDK skips validation when isError is
// set — so failures are flagged rather than forced to fit the success schema.
function attachStructured(result: unknown, toolName: string): unknown {
  if (!result || typeof result !== "object") return result;
  const r = result as Record<string, unknown>;
  if (!("content" in r) || r.structuredContent !== undefined) return result;
  const first = Array.isArray(r.content) ? (r.content[0] as { text?: string }) : undefined;
  const text = typeof first?.text === "string" ? first.text : "";
  if (r.isError === true || text.startsWith("Error: ")) return { ...r, isError: true };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON: no structured view to offer. Flagging it as an error is honest —
    // the alternative is the SDK throwing "no structured content was provided".
    return { ...r, isError: true };
  }
  const data =
    Array.isArray(parsed) ? { items: parsed }
    : parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>)
    : { value: parsed };
  return { ...r, structuredContent: data };
}

// ---------------------------------------------------------------------------
// MCP Server
// ---------------------------------------------------------------------------


// ---------------------------------------------------------------------------
// Tool profiles
// ---------------------------------------------------------------------------
// The hosted server (mcp.bulkpublish.com) is what the Anthropic and OpenAI
// directories review, and 82 tools is more surface than a reviewer can verify
// or a chat model can pick from well. `core` is the publishing workflow only:
// channels, posts, media, analytics, labels, approvals, post comments and the panels — 26 tools. Everything a
// panel calls back through the host bridge (create_post, publish_post,
// retry_post, update_post, delete_post, list_channels, list_media,
// create_media_upload, finalize_media_upload, get_post) MUST stay in core or
// the panel's buttons break. `full` is every tool; the npm/stdio server
// defaults to it so existing local setups lose nothing.
//
// `inbox` is what mcp.bulkpublish.com/mcp serves (BULKPUBLISH_TOOL_PROFILE=inbox
// on the hosted server), so it is the surface both directories list. It is core plus
// INBOX_TOOLS: the six Inbox and comment-reply tools, and since 2026-11-20 the
// day-to-day management tools a chat user asks for (account analytics, channel
// health, templates, hashtag groups, repeat posts, media upkeep, review links,
// labels), and since 2026-11-21 Inbox notes, conversation labels and saved
// replies, best posting times, post metric history, link clicks,
// create_schedule and bulk_posts. The name stays `inbox` so the deployed
// setting does not have to change.
// Left out of it on purpose, and of /mcp with it: quota tools (OpenAI does not
// allow showing plans or upgrades), the multipart upload trio (a hosted chat
// cannot upload the chunks), editing or removing shared library items (saved
// replies, templates, hashtag groups, labels: list and create are served, update
// and delete are not), and tools that duplicate a served one or reach further
// than chat needs (publish_story, RSS feeds, client connect links, batch review
// links). /mcp/full serves them.
// Core's own tools are byte-identical in both: the parity fixtures pin each
// profile, and check-annotations fails if a core tool differs between them.
//
// BULKPUBLISH_TOOL_PROFILE=core|inbox|full overrides either default.
export type ToolProfile = "core" | "inbox" | "full";
export const CORE_TOOLS: ReadonlySet<string> = new Set([
  "list_channels",
  "list_posts",
  "get_post",
  "create_post",
  "update_post",
  "delete_post",
  "publish_post",
  "retry_post",
  "get_queue_slot",
  "upload_media",
  "list_media",
  "create_media_upload",
  "finalize_media_upload",
  "get_analytics",
  "get_post_metrics",
  "list_post_comments",
  "list_labels",
  "get_channel_options",
  "update_channel",
  "approve_post",
  "reject_post",
  "compose_post",
  "view_posts",
  "view_channels",
  "view_media",
  "view_analytics",
]);
export const INBOX_TOOLS: ReadonlySet<string> = new Set([
  "list_conversations",
  "get_conversation",
  "reply_to_conversation",
  "update_conversation",
  "reply_to_comment",
  "moderate_comment",
  "get_account_analytics",
  "get_engagement_analytics",
  "get_channel_health",
  "get_media",
  "update_media",
  "delete_media",
  "list_templates",
  "list_hashtag_groups",
  "list_schedules",
  "update_schedule",
  "delete_schedule",
  "share_post",
  "unshare_post",
  "create_label",
  // Joined 2026-11-21: the Inbox team workflow (notes, labels, saved replies),
  // best posting times, and three published reads that had no tool.
  "add_conversation_note",
  "set_conversation_labels",
  "list_saved_replies",
  "create_saved_reply",
  "get_best_times",
  "get_post_metrics_history",
  "get_link_analytics",
  // create_schedule joins update/delete_schedule, which were already served;
  // bulk_posts is what "move all of next week's posts" needs.
  "create_schedule",
  "bulk_posts",
]);
export function resolveToolProfile(fallback: ToolProfile): ToolProfile {
  const v = process.env.BULKPUBLISH_TOOL_PROFILE;
  if (v === "core" || v === "inbox" || v === "full") return v;
  if (v) console.error(`Warning: BULKPUBLISH_TOOL_PROFILE=${v} is not core|inbox|full — using ${fallback}.`);
  return fallback;
}
function toolInProfile(name: string, profile: ToolProfile): boolean {
  if (profile === "full" || CORE_TOOLS.has(name)) return true;
  return profile === "inbox" && INBOX_TOOLS.has(name);
}

// ---------------------------------------------------------------------------
// Tool annotations
// ---------------------------------------------------------------------------
// Every hint is REQUIRED and explicit. OpenAI's plugin review (2026-09-09
// rejection of v1.0.1) asks that each annotation be "explicitly set to true
// or false (not null) for every tool" and that the values match what the
// tool actually does, with a written justification. The `why` line IS that
// justification — `npm run check:annotations` prints the table pasted into
// the submission form, so the form and the server cannot drift.
//
// Definitions used (OpenAI app-review + MCP spec):
//   readOnlyHint    true only if the call changes nothing.
//   destructiveHint true if the call can delete, overwrite, revoke access, or
//                   trigger something that cannot be undone — even in one
//                   mode or via an indirect effect. Publishing to a public
//                   platform cannot be undone from here, so it counts.
//   openWorldHint   true if the call reaches the public internet or an
//                   external entity: publishes to a platform, fetches a
//                   remote URL, or schedules content that will publish.
//   idempotentHint  true if repeating the call with the same arguments
//                   leaves the same state as calling it once.
type ToolAnn = {
  title: string;
  readOnlyHint: boolean;
  destructiveHint: boolean;
  idempotentHint: boolean;
  openWorldHint: boolean;
  why: string;
};
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
export const TOOL_ANNOTATIONS: Record<string, ToolAnn> = {
  // ---- Read-only: GET against the caller's own BulkPublish account -------
  list_channels: { title: "List channels", ...READ, why: "GET /api/channels. Lists the caller's connected accounts; changes nothing, calls no platform." },
  list_platforms: { title: "List platforms", ...READ, why: "GET /api/platforms. Returns which platforms are enabled; changes nothing." },
  list_posts: { title: "List posts", ...READ, why: "GET /api/posts with filters; a paginated read of the caller's own posts." },
  get_post: { title: "Get post", ...READ, why: "GET /api/posts/{id}; reads one post." },
  get_post_metrics: { title: "Get post metrics", ...READ, why: "GET stored metrics for one post; nothing is fetched from a platform during the call." },
  list_media: { title: "List media", ...READ, why: "GET /api/media; lists the caller's media library." },
  get_media: { title: "Get media file", ...READ, why: "GET /api/media/{id}; reads one file's record." },
  list_labels: { title: "List labels", ...READ, why: "GET /api/labels." },
  list_hashtag_groups: { title: "List hashtag groups", ...READ, why: "GET /api/hashtag-groups." },
  list_templates: { title: "List post templates", ...READ, why: "GET /api/templates." },
  list_review_links: { title: "List client review links", ...READ, why: "GET /api/review-links; lists links already created, does not create or revoke any." },
  list_client_connect_links: { title: "List client connect links", ...READ, why: "GET /api/client-connect-links; read of existing links." },
  list_calendar_notes: { title: "List calendar notes", ...READ, why: "GET /api/calendar-notes for a date range." },
  list_schedules: { title: "List recurring schedules", ...READ, why: "GET /api/schedules." },
  get_analytics: { title: "Get analytics", ...READ, why: "GET /api/analytics/summary; aggregates already-stored metrics." },
  get_account_analytics: { title: "Get account analytics", ...READ, why: "GET /api/analytics/account; reads stored daily account snapshots, fetches nothing from a platform." },
  get_engagement_analytics: { title: "Get engagement analytics", ...READ, why: "GET /api/analytics/engagement; aggregates already-stored post metrics." },
  get_quota_usage: { title: "Get quota usage", ...READ, why: "GET /api/quotas/usage; reads plan limits and current counters." },
  get_queue_slot: { title: "Get next queue slot", ...READ, why: "GET /api/posts/queue-slot; computes the next free slot and reserves nothing." },
  get_channel_health: { title: "Get channel health", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true, why: "GET /api/channels/{id}/health. Verifies the token live with the platform, so open world. Not read-only: a check the platform refuses marks the channel as needing reconnection, which changes what list_channels reports and holds its posts until it is reconnected (renewing an expired token on the way is housekeeping, the same as list_post_comments does, and changes nothing the user sees). Not destructive: the flag records what the platform said and nothing the user set is overwritten; reconnecting clears it. On X the live check uses the workspace's paid X read budget, cached for 60 seconds. Repeating it leaves the same state." },
  get_channel_options: { title: "Get channel post-type options", ...READ, why: "GET /api/channels/{id}/options; static capability data." },
  list_channel_sets: { title: "List channel sets", ...READ, why: "GET /api/channel-sets." },
  list_rss_feeds: { title: "List RSS feeds", ...READ, why: "GET /api/rss-feeds; lists configured feeds, fetches none of them." },
  search_mentions: { title: "Search mentions", ...READ, openWorldHint: true, why: "Read-only, but the lookup is proxied to the connected platform's own search (X, Bluesky, Mastodon, LinkedIn, Facebook, Instagram), so it reaches an external service." },
  // ---- Widgets: the tool call itself only loads data for the panel -------
  // Any action taken inside the panel is a separate tools/call to the tool
  // named below (create_post, publish_post, delete_post, …), which carries
  // its own annotations, so the loader is honestly read-only.
  compose_post: { title: "Compose a post", ...READ, why: "Loads active channels and recent media (two GETs) to open the composer panel. Submitting the panel calls create_post / publish_post as separate tool calls with their own annotations; this call writes nothing and publishes nothing." },
  view_posts: { title: "View posts", ...READ, why: "GET /api/posts to render the posts panel. Buttons in the panel call publish_post, retry_post, update_post or delete_post separately." },
  view_channels: { title: "View channels", ...READ, why: "GET /api/channels to render the channels panel." },
  view_media: { title: "View media", ...READ, why: "GET /api/media to render the media panel." },
  view_analytics: { title: "View analytics", ...READ, why: "GET /api/analytics/summary to render the analytics panel." },
  view_quota: { title: "View quota", ...READ, why: "GET /api/quotas/usage to render the usage panel." },
  // ---- Creates: add a record, overwrite nothing --------------------------
  create_post: { title: "Create post", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/posts. Destructive in some modes, though a draft is purely additive: with status 'scheduled' the post publishes to public platforms at scheduledAt with no further call, and a live post cannot be recalled from BulkPublish; deleteMediaAfterPublish=true removes the attached files from the media library once it publishes; autoRepost and autoPlug repost or comment publicly by themselves. Not idempotent: each call creates another post. Open world: scheduled posts publish to public platforms." },
  create_label: { title: "Create label", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "POST /api/labels; adds an internal label. Repeating creates a duplicate." },
  create_hashtag_group: { title: "Create hashtag group", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "POST /api/hashtag-groups; adds an internal record." },
  create_template: { title: "Create post template", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "POST /api/templates; adds an internal record." },
  create_calendar_note: { title: "Create calendar note", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "POST /api/calendar-notes; adds an internal note, publishes nothing." },
  create_channel_set: { title: "Create channel set", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "POST /api/channel-sets; adds an internal grouping." },
  create_schedule: { title: "Create recurring schedule", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/schedules. Adds a rule that creates and publishes posts to public platforms on a cadence with no further call; a published post cannot be recalled from BulkPublish, so destructive even though the rule itself can be deleted. Open world for the same reason. Each call adds another rule." },
  create_rss_feed: { title: "Add RSS feed", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/rss-feeds. BulkPublish will fetch the given public feed URL and publish new items to the chosen channels with no further call; a published post cannot be recalled from BulkPublish, so destructive even though the feed can be paused or deleted. Open world: it fetches a public URL and publishes to public platforms." },
  create_review_link: { title: "Create client review link", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "POST /api/review-links; mints a link that a client can open. Nothing is sent to anyone; the caller decides where to share it." },
  create_client_connect_link: { title: "Create client connect link", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "POST /api/client-connect-links; mints a one-time link. Nothing is sent to anyone." },
  share_post: { title: "Create post review link", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/posts/{id}/share returns the post's review link, creating it on first call; repeating without regenerate returns the same link, but regenerate=true makes a new one on every call, so not idempotent. Open world: anyone holding the link can open the post without signing in. Nothing is sent to anyone, but regenerate=true replaces the link and the old one stops working for whoever has it, so destructive in that mode." },
  // ---- Media uploads -----------------------------------------------------
  upload_media: { title: "Upload media", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true, why: "Downloads the file from the given public URL (or reads a local path) and stores it in the caller's library — fetching an arbitrary URL is an open-world read. Adds a file, overwrites nothing; each call stores another copy." },
  create_media_upload: { title: "Start media upload", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "POST /api/media/presign; reserves an upload slot and returns a signed URL. Stores no file yet, overwrites nothing." },
  finalize_media_upload: { title: "Finalize media upload", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "POST /api/media/finalize; records the uploaded object as a library file. Overwrites nothing." },
  create_multipart_upload: { title: "Start chunked media upload", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "Reserves a chunked upload; stores nothing final." },
  complete_multipart_upload: { title: "Complete chunked media upload", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false, why: "Assembles the uploaded parts into one library file. Overwrites nothing." },
  abort_multipart_upload: { title: "Abort chunked media upload", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "Discards the parts uploaded so far; they cannot be recovered. Aborting twice is a no-op." },
  // ---- Updates: overwrite fields of an existing record -------------------
  // Overwriting is 'destructive' under the review definition even though
  // the record survives, because the previous value is not recoverable.
  update_post: { title: "Update post", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true, why: "PATCH /api/posts/{id}. Overwrites the post's content, media, labels or schedule; the previous values are not kept, so destructive. Open-world: status='scheduled' arms the post to publish to public platforms. Same payload twice leaves the same state." },
  update_media: { title: "Set media alt text", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "PATCH /api/media/{id}; overwrites the alt text (previous value not kept). Same value twice is a no-op." },
  update_label: { title: "Update label", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "PATCH; overwrites name/colour." },
  update_hashtag_group: { title: "Update hashtag group", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "PATCH; overwrites the group's name or hashtags." },
  update_template: { title: "Update post template", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "PUT /api/templates/{id}; overwrites the template's text or setup." },
  update_calendar_note: { title: "Update calendar note", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "PATCH; overwrites the note." },
  update_channel: { title: "Update channel settings", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true, why: "PATCH /api/channels/{id}. Overwrites the channel's X sync switches or a Blogger account's default blog (previous value not kept, so destructive under the review definition). Turning one on makes BulkPublish read from X on that channel's behalf, which is billed per read, so open world. Same values twice is a no-op. Never connects, disconnects or deletes a channel." },
  update_channel_set: { title: "Update channel set", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "PATCH; overwrites the set's name or members." },
  update_schedule: { title: "Update recurring schedule", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true, why: "PATCH; overwrites the rule that generates future public posts." },
  update_rss_feed: { title: "Update RSS feed", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true, why: "PATCH; overwrites the feed URL or target channels for future auto-publishing." },
  // ---- Publishing: reaches public platforms, cannot be undone here --------
  publish_post: { title: "Publish post now", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/posts/{id}/publish. Sends the post to the connected public platforms immediately; a live post cannot be recalled from BulkPublish, so destructive. Not idempotent: the server refuses to re-publish a live post, but a retry after a lost response can duplicate it." },
  retry_post: { title: "Retry failed post", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/posts/{id}/retry. Re-sends to the platforms that failed; with republish=true it can also re-send 'unconfirmed' platforms and create a duplicate. Same reasoning as publish_post." },
  approve_post: { title: "Approve pending post", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true, why: "POST /api/posts/{id}/approve. Releases a post held for team approval so it publishes at its scheduled time (or now, if that time passed less than 15 minutes ago, or later with whenLate 'publish' / publishWhenApproved) to public platforms. Approving twice changes nothing: the second call is refused." },
  reject_post: { title: "Reject pending post", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "POST /api/posts/{id}/reject. Cancels the pending approval and returns the post to draft with a reason, so the post no longer publishes at its scheduled time; that cancellation is destructive even though the post can be resubmitted. Nothing is published or deleted. Rejecting twice changes nothing: the second call is refused." },
  publish_story: { title: "Publish story", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/posts/{id}/story. Publishes an Instagram/Facebook story immediately; cannot be recalled from here, and each call posts another story." },
  bulk_posts: { title: "Bulk post actions", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/posts/bulk with action delete | retry | reschedule over many posts. 'delete' removes posts permanently and 'retry' re-publishes to public platforms, so the tool's widest reach is destructive and open-world. Not idempotent because 'retry' can duplicate." },
  // ---- Deletes / revokes ---------------------------------------------------
  delete_post: { title: "Delete post", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/posts/{id}. Permanently removes a post from BulkPublish (refused only while it is publishing); anything already published stays live on its network, so nothing is removed from a platform. Deleting twice leaves the same state." },
  delete_media: { title: "Delete media", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/media/{id}; the file leaves the library and cannot be restored. Posts that used it keep a preview picture; an unpublished post that uses it will fail to publish. Deleting twice leaves the same state (the second call answers not found)." },
  delete_label: { title: "Delete label", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/labels/{id}." },
  delete_hashtag_group: { title: "Delete hashtag group", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/hashtag-groups/{id}." },
  delete_template: { title: "Delete post template", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/templates/{id}." },
  delete_calendar_note: { title: "Delete calendar note", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/calendar-notes/{id}." },
  delete_channel_set: { title: "Delete channel set", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/channel-sets/{id}; the channels themselves stay connected." },
  delete_schedule: { title: "Delete recurring schedule", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/schedules/{id}; stops future generation, posts already created stay." },
  delete_rss_feed: { title: "Delete RSS feed", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/rss-feeds/{id}; stops auto-publishing from that feed." },
  unshare_post: { title: "Revoke post review link", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/posts/{id}/share; revokes access for anyone holding the link." },
  delete_review_link: { title: "Revoke client review link", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/review-links/{id}; revokes access. The posts it covered are unaffected." },
  // ---- Inbox and comments -------------------------------------------------
  list_conversations: { title: "List Inbox conversations", ...READ, why: "GET /api/inbox/conversations; reads the workspace's stored conversations. Calls no platform and does not mark anything read." },
  get_conversation: { title: "Get Inbox conversation", ...READ, why: "GET /api/inbox/conversations/{id}/messages; reads stored messages. Reading does not mark the conversation read." },
  list_post_comments: { title: "List post comments", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true, why: "GET /api/posts/{id}/engagement. Reads comments and reactions live from the social platforms, so open world; changes nothing in BulkPublish or on the platform, and only reads the caller's own published posts. A short-lived platform token may be renewed on the way, which changes nothing the user sees." },
  update_conversation: { title: "Update Inbox conversation", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true, why: "PATCH /api/inbox/conversations/{id}. Marks read/unread, archives, reopens, snoozes or assigns. Each change overwrites the conversation's previous status or assignee, which is not kept, so destructive under the review definition even though another call can set it back; nothing is sent to the other person or changed on the platform. Open world because assigning notifies the teammate, which can reach them by email. Same payload twice leaves the same state." },
  reply_to_conversation: { title: "Reply in Inbox conversation", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/inbox/conversations/{id}/messages. Sends a message to a person on a public platform immediately; it cannot be unsent from BulkPublish, so destructive. Each call sends another message." },
  reply_to_comment: { title: "Reply to comment", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/posts/{id}/comments/reply. Posts a public reply on the platform immediately; it cannot be taken back from BulkPublish, so destructive. Each call posts another reply." },
  moderate_comment: { title: "Like, hide or delete comment", readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true, why: "POST /api/posts/{id}/comments/moderate. Acts on a comment on the platform: delete is permanent and hiding changes what others see, so destructive. Not idempotent: some platforms refuse a repeated like or hide rather than ignoring it." },
  add_conversation_note: { title: "Add Inbox note", readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true, why: "POST /api/inbox/conversations/{id}/notes. Adds an internal note for the team; it is never sent to the other person and nothing changes on the platform, and it overwrites nothing, so not destructive. Open world because a mentioned teammate, and the assignee, are notified, which can reach them by email. Each call adds another note." },
  set_conversation_labels: { title: "Set Inbox conversation labels", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "PUT /api/inbox/conversations/{id}/labels. Replaces the conversation's labels with exactly the ids sent; the previous set is not kept, so destructive under the review definition even though another call can restore it. Internal only: nothing is sent to anyone. Same ids twice leaves the same state." },
  list_saved_replies: { title: "List saved replies", ...READ, why: "GET /api/inbox/saved-replies; reads the workspace's saved reply texts." },
  create_saved_reply: { title: "Create saved reply", readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false, why: "POST /api/inbox/saved-replies; adds a reusable reply text for the workspace and sends nothing. Names are unique, so repeating the call is refused rather than adding a second copy: the state is the same as after one call." },
  update_saved_reply: { title: "Update saved reply", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "PUT /api/inbox/saved-replies/{id}; overwrites the reply's name and text for the whole workspace (previous value not kept). Sends nothing. Same values twice is a no-op." },
  delete_saved_reply: { title: "Delete saved reply", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/inbox/saved-replies/{id}; removes it for the whole workspace and it cannot be restored. Replies already sent are unaffected. Deleting twice leaves the same state." },
  get_best_times: { title: "Get best times to post", ...READ, why: "GET /api/analytics/engagement?bestTimes=1; averages already-stored post metrics by weekday and hour. Fetches nothing from a platform." },
  get_post_metrics_history: { title: "Get post metrics history", ...READ, why: "GET /api/analytics/post-history; reads the stored metric snapshots of one post. Fetches nothing from a platform." },
  get_link_analytics: { title: "Get link click analytics", ...READ, why: "GET /api/analytics/links; reads stored short-link click counts for a date range." },
  delete_client_connect_link: { title: "Revoke client connect link", readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false, why: "DELETE /api/client-connect-links/{id}; revokes an unused link. An account it already connected stays connected." },
};

// The version announced in the handshake is the package's own. The file sits
// one level above both src/ and dist/; a bundled build that has no
// package.json beside it falls back rather than failing to start.
const SERVER_VERSION: string = (() => {
  try {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    return typeof pkg.version === "string" ? pkg.version : "1.0.0";
  } catch {
    return "1.0.0";
  }
})();

// Sent to the model on every connection, so it stays short and names only
// tools every profile serves (the core set).
const SERVER_INSTRUCTIONS =
  "BulkPublish schedules and publishes social media posts to the user's connected accounts. " +
  "Start with list_channels: it returns the channel IDs every post needs, plus a capabilities object saying whether the caller may create, publish or approve posts (all false for a read-only API key, which can only read). " +
  "To post: upload_media for any attachment, then create_post with those channel IDs. A post is saved as a draft unless status is \"scheduled\" with a scheduledAt time. " +
  "publish_post sends a post to public platforms immediately and cannot be undone, so confirm with the user before calling it. " +
  "YouTube needs a video; TikTok needs a video or images. Use get_channel_options for per-channel choices such as Pinterest boards or YouTube playlists. " +
  "For results, use get_post, get_post_metrics and get_analytics.";

const SERVER_INFO: ConstructorParameters<typeof McpServer>[0] = {
  // `name` is the stable identifier clients key on; never change it.
  name: "bulkpublish",
  title: "BulkPublish",
  version: SERVER_VERSION,
  description:
    "Schedule and publish social media posts to your connected accounts, manage media, and read post analytics and comments.",
  websiteUrl: "https://www.bulkpublish.com",
  icons: [
    {
      src: "https://www.bulkpublish.com/favicon.svg",
      mimeType: "image/svg+xml",
      sizes: ["any"],
    },
  ],
};

// A single-network endpoint introduces itself as that network's: its own name
// (so a client holding several connections can tell them apart), title,
// description and instructions. Everything else is the general server's.
function serverInfoFor(network?: Network): ConstructorParameters<typeof McpServer>[0] {
  if (!network) return SERVER_INFO;
  return { ...SERVER_INFO, name: `bulkpublish-${network}`, title: networkTitle(network), description: networkDescription(network) };
}
function instructionsFor(network?: Network): string {
  return network ? networkInstructions(network) : SERVER_INSTRUCTIONS;
}

// The network's own post types and options, read from the same schemas
// create_post validates with, so the sentence cannot drift from them. Put at the
// front of create_post's description on that network's endpoint.
type ZodLike = { unwrap?: () => ZodLike; shape?: Record<string, unknown>; options?: unknown[] };
function bare(s: unknown): ZodLike | undefined {
  let cur = s as ZodLike | undefined;
  for (let i = 0; cur && typeof cur.unwrap === "function" && i < 5; i++) cur = cur.unwrap();
  return cur;
}
function networkOptionsSummary(network: Network): string {
  const N = NETWORK_NAMES[network];
  const parts: string[] = [];
  const types = bare(bare(POST_TYPE_OVERRIDES_SCHEMA)?.shape?.[network])?.options;
  if (Array.isArray(types) && types.length) {
    parts.push(`${N} post types (postTypeOverrides.${network}): ${types.join(", ")}.`);
  }
  let opts = bare(bare(PLATFORM_SPECIFIC_SCHEMA)?.shape?.[network]);
  // Discord, Telegram, Tumblr, Snapchat, Dribbble, Lemmy, Website and the article destinations accept the
  // options flat or keyed by channel id; the flat object carries the keys.
  if (opts && !opts.shape && Array.isArray(opts.options)) {
    opts = opts.options.map(bare).find((o) => o?.shape);
  }
  const keys = opts?.shape ? Object.keys(opts.shape) : [];
  if (keys.length) parts.push(`${N} options (platformSpecific.${network}): ${keys.join(", ")}.`);
  return parts.join(" ");
}

// Build a fully-registered MCP server instance. Called once for stdio (below)
// and once per profile by the hosted HTTP server, which gives each request its
// own server over those definitions (createServerFactory) and its caller's API
// key via requestContext. With `network`, the server of that network's endpoint
// (see networkServerFactory).
export function createServer(
  opts: { profile?: ToolProfile; hosted?: boolean; tasks?: TaskStore; network?: Network } = {}
): McpServer {
  if (opts.network) return createServerFactory(opts)({ tasks: opts.tasks });
  return buildServer(opts);
}

// `forNetworks` builds the one registry every single-network endpoint of a
// profile shares: the profile's tools that any network serves, each wrapped to
// act on the network of the call (networkScope). Without it, the general server,
// exactly as it has always been.
function buildServer(
  opts: { profile?: ToolProfile; hosted?: boolean; tasks?: TaskStore; forNetworks?: boolean }
): McpServer {
  const profile: ToolProfile = opts.profile ?? "full";
  const forNetworks = opts.forNetworks === true;
  const serves = (name: string): boolean =>
    toolInProfile(name, profile) && (!forNetworks || NETWORKS.some((n) => servesOnNetwork(name, n)));
  // Hosted (src/http.ts): the tools run on OUR machine, not the caller's, so
  // anything that reads the local filesystem must refuse rather than hand a
  // remote caller the server's own files.
  const hosted = opts.hosted ?? false;
  const server = new McpServer(SERVER_INFO, { instructions: SERVER_INSTRUCTIONS });
  // Names of the tools this instance actually registers (profile and
  // HIDE_BILLING applied), so prompts are listed only when they can run.
  const servedTools = new Set<string>();

  // --- Tool annotations (MCP Connectors Directory requirement) -------------
  // Directory review requires every tool to expose a human-readable `title`
  // plus the applicable readOnly/destructive hint. Both registration paths —
  // plain tools (server.registerTool) and widgets (registerAppTool →
  // server.registerTool) — funnel through the SDK's internal
  // _createRegisteredTool (slot layout in TOOL_SLOT below), so we inject
  // annotations there by tool name from this one
  // map instead of threading an argument through ~37 call sites. Guarded so it
  // degrades to "no annotations" (rather than crashing) if the SDK changes.
  // "Use this when…" hints appended to each tool's description — OpenAI's Apps
  // SDK + Claude both use these to pick the right tool and disambiguate similar
  // tools. Describe what the tool does and when it is useful only; never
  // instruct the model to avoid its own built-in tools (web search, browsing) —
  // tool choice is the host model's, and steering it fails directory review.
  const TOOL_USE_HINTS: Record<string, string> = {
    list_channels: "the user wants to see which social accounts are connected.",
    list_posts: "the user wants to browse, filter, or check the status of existing posts as raw data (not the visual dashboard).",
    get_post: "the user references one specific post by its ID.",
    get_post_metrics: "the user asks how a specific post performed (likes, views, engagement).",
    list_media: "the user wants a list of their uploaded media files.",
    get_media: "the user references one specific media file by ID.",
    list_labels: "the user wants their labels/tags for posts, media or Inbox conversations.",
    list_hashtag_groups: "the user wants their saved hashtag sets, or you need hashtags to add to a post.",
    create_hashtag_group: "the user wants to save a set of hashtags for reuse.",
    update_hashtag_group: "the user wants to rename a hashtag group or change its hashtags.",
    delete_hashtag_group: "the user wants to remove a saved hashtag group.",
    update_media: "the user wants to add or change an image's alt text / accessibility description.",
    list_templates: "the user wants their saved post templates, or wants to start a post from one.",
    create_template: "the user wants to save post text, or a post setup (channels, format, media), for reuse.",
    update_template: "the user wants to rename a template or change its text or setup.",
    delete_template: "the user wants to remove a saved template.",
    list_calendar_notes: "the user asks what is noted on the content calendar for a period (campaigns, holidays, reminders).",
    create_calendar_note: "the user wants to pin a note, reminder or campaign marker to a calendar day without creating a post.",
    update_calendar_note: "the user wants to move, reword or recolour a calendar note.",
    delete_calendar_note: "the user wants to remove a calendar note.",
    share_post: "the user wants a link a client or colleague can open to review a post without an account.",
    unshare_post: "the user wants to stop a shared review link from working.",
    list_review_links: "the user wants to see the client review links they have created for batches of posts.",
    create_review_link: "the user wants one link a client can open to review several posts at once, e.g. a week's worth of scheduled content, instead of sharing each post separately.",
    delete_review_link: "the user wants to stop a batch review link from working. The posts it covered are unaffected.",
    list_client_connect_links: "the user wants to see the client-connect links they have created and whether each has been used yet.",
    create_client_connect_link: "the user (an agency) wants a client to connect their own platform account without giving the agency their login, and without the client needing a BulkPublish account.",
    delete_client_connect_link: "the user wants to stop a client-connect link from working before it has been used. Any account it already connected is unaffected.",
    list_schedules: "the user wants their recurring posting schedules.",
    get_analytics: "the user asks how their content performed overall, across channels and over a date range.",
    get_account_analytics: "the user asks how an account is doing: followers, reach, impressions or profile views over time.",
    get_engagement_analytics: "the user asks which posts did best, or for likes, comments, shares, views or engagement rate across posts in a date range.",
    get_quota_usage: "the user asks about plan limits or current usage.",
    get_queue_slot: "the user asks when the next available scheduling slot is, or wants a post moved to the top or bottom of the queue (then update_post with the returned scheduledAt).",
    get_channel_health: "the user asks whether a channel's connection/token is healthy.",
    get_channel_options: "you need a platform's valid post types before creating a post for it.",
    search_mentions: "you need @mention suggestions from a connected channel while drafting a post.",
    create_post: "the user wants to draft or schedule one new post. It never publishes immediately; publish_post does that.",
    update_post: "the user wants to edit an existing post.",
    list_platforms: "the user asks which platforms are supported or available, or a connect/publish attempt failed with PLATFORM_DISABLED.",
    bulk_posts: "the user wants to delete, retry, or reschedule many posts in a single request.",
    upload_media: "the user provides an image, video or document to attach to a post.",
    create_media_upload: "you need an upload link for a large direct upload (advanced; prefer upload_media for normal files).",
    finalize_media_upload: "a direct upload finished and the file must be registered (advanced).",
    create_multipart_upload: "a file is too large for a single upload (e.g. a video over 100MB, up to 1GB) and must be sent in 10MB chunks.",
    complete_multipart_upload: "all parts of a chunked upload are PUT and their ETags collected.",
    abort_multipart_upload: "a chunked upload should be cancelled and its stored parts freed.",
    list_channel_sets: "the user wants their saved channel groups (channel sets).",
    create_channel_set: "the user wants to save a group of channels for one-click targeting.",
    update_channel: "the user wants to turn analytics sync or direct-message/reply reading on or off for an X channel, or to choose a Blogger account's default blog.",
    update_channel_set: "the user wants to rename a channel set or change its channels.",
    delete_channel_set: "the user wants to remove a saved channel set.",
    list_rss_feeds: "the user wants their RSS autopost feeds.",
    create_rss_feed: "the user wants new items from an RSS/Atom feed to become posts automatically.",
    update_rss_feed: "the user wants to change, pause, or re-point an RSS autopost feed.",
    delete_rss_feed: "the user wants to stop and remove an RSS autopost feed.",
    create_label: "the user wants a new label/tag.",
    update_label: "the user wants to rename or recolor a label.",
    create_schedule: "the user wants a recurring posting schedule.",
    update_schedule: "the user wants to change a recurring schedule.",
    publish_post: "the user wants to publish an existing draft or scheduled post right now.",
    retry_post: "a post failed on some platforms and the user wants to retry just those.",
    approve_post: "the user (an owner/admin/approver) wants to approve a post awaiting team approval.",
    reject_post: "the user (an owner/admin/approver) wants to reject a post awaiting team approval, optionally with a reason.",
    publish_story: "the user wants to post an Instagram/Facebook story.",
    delete_post: "the user wants to permanently remove a post.",
    delete_media: "the user wants to delete a media file.",
    delete_label: "the user wants to delete a label.",
    delete_schedule: "the user wants to stop and delete a recurring schedule.",
    compose_post: "the user wants to compose a post interactively in a UI — prefer this over create_post when they'd review before posting.",
    view_posts: "the user wants to see their posts as an interactive dashboard — prefer over list_posts for a visual view.",
    view_channels: "the user wants an interactive view of their connected channels.",
    view_media: "the user wants to browse their media library visually.",
    view_analytics: "the user wants an interactive analytics dashboard — prefer over get_analytics for a visual view.",
    view_quota: "the user wants a visual view of their plan usage.",
    list_conversations: "the user asks about their direct messages, reviews or comment threads, or what is waiting for a reply.",
    get_conversation: "the user wants to read one Inbox conversation in full.",
    reply_to_conversation: "the user wants to answer a direct message, review or comment thread in their Inbox.",
    update_conversation: "the user wants to mark a conversation read or unread, archive or reopen it, snooze it, or assign it to a teammate.",
    list_post_comments: "the user asks who commented on one of their published posts, or needs a comment's id to reply to or moderate it.",
    reply_to_comment: "the user wants to answer a comment on one of their published posts.",
    moderate_comment: "the user wants to like, hide or delete a comment on one of their published posts.",
    add_conversation_note: "the user wants to leave a note on an Inbox conversation for their team, or tell a teammate about it, without answering the person.",
    set_conversation_labels: "the user wants to tag, re-tag or untag an Inbox conversation.",
    list_saved_replies: "the user wants their saved Inbox replies, or you are answering a common question their team already has a saved reply for.",
    create_saved_reply: "the user wants to save an answer for the team to reuse in the Inbox.",
    update_saved_reply: "the user wants to rename or reword a saved Inbox reply.",
    delete_saved_reply: "the user wants to remove a saved Inbox reply.",
    get_best_times: "the user asks when they should post, or which days and hours get the most engagement.",
    get_post_metrics_history: "the user asks how one post's figures grew over time since it was published.",
    get_link_analytics: "the user asks how many clicks the links in their posts got, or which links did best.",
  };
  {
    // _createRegisteredTool's positional arguments in @modelcontextprotocol/server
    // 2.x. SDK 1.x had no icons or scopeChallenge, so _meta and the handler sat
    // two slots earlier; a hook still using those indices would wrap
    // scopeChallenge and leave the real handler without structuredContent,
    // silently. The length check below turns the next reshuffle into an error.
    const TOOL_SLOT = { name: 0, title: 1, description: 2, inputSchema: 3, outputSchema: 4, annotations: 5, icons: 6, execution: 7, scopeChallenge: 8, meta: 9, handler: 10 } as const;
    const TOOL_SLOT_COUNT = 11;
    // 2.x writes every tool schema as JSON Schema 2020-12; 1.x wrote draft-07,
    // and that is what both directories approved and what every client has
    // seen. The SDK fixes the dialect internally, so each schema is handed over
    // as a thin wrapper whose JSON conversion asks zod for draft-07. Parsing
    // and validation (`~standard.validate`, zod's own methods) are inherited
    // from the real schema untouched; only the published JSON changes.
    const asDraft07 = (schema: unknown): unknown => {
      const std = (schema as { "~standard"?: { jsonSchema?: Record<"input" | "output", (o: object) => unknown> } } | undefined)?.["~standard"];
      if (!std?.jsonSchema) return schema;
      const json = std.jsonSchema;
      const wrapped = Object.create(schema as object);
      Object.defineProperty(wrapped, "~standard", {
        value: {
          ...std,
          jsonSchema: {
            input: (o: object) => json.input({ ...o, target: "draft-07" }),
            output: (o: object) => json.output({ ...o, target: "draft-07" }),
          },
        },
      });
      return wrapped;
    };
    const srv = server as unknown as {
      _createRegisteredTool?: (...a: unknown[]) => unknown;
    };
    const original = srv._createRegisteredTool;
    if (typeof original !== "function") {
      // The SDK's private registration seam moved. Fail loudly: shipping a
      // server with no annotations is exactly what gets a directory
      // submission rejected.
      throw new Error("McpServer._createRegisteredTool is missing — update the annotation hook for this SDK version.");
    }
    const bound = original.bind(server);
    srv._createRegisteredTool = (...args: unknown[]) => {
      if (args.length !== TOOL_SLOT_COUNT || typeof args[TOOL_SLOT.handler] !== "function") {
        throw new Error("McpServer._createRegisteredTool changed shape — update TOOL_SLOT for this SDK version.");
      }
      const name = args[TOOL_SLOT.name] as string;
      const ann = TOOL_ANNOTATIONS[name];
      if (!ann) {
        // Every tool needs an entry — that is where its title, hints and the
        // review justification live. Unannotated tools do not ship.
        throw new Error(`Tool "${name}" has no TOOL_ANNOTATIONS entry.`);
      }
      if (!serves(name)) {
        // Outside the active profile (or not served on this network): skip
        // registration entirely. Callers ignore the returned handle, so a
        // disabled stub is enough.
        return { enabled: false, disable() {}, enable() {}, update() {}, remove() {} };
      }
      servedTools.add(name);
      if (forNetworks) {
        // Refuse a channel, post or destination of another network before the
        // call runs; the call itself then runs with its reads narrowed to the
        // network (api() reads networkScope). The lookups the refusal makes run
        // outside the scope, so they see which network a foreign channel is on.
        // Wrapped before the structuredContent wrapper below, so a refusal is
        // flagged isError like any other "Error: …" answer.
        const run = args[TOOL_SLOT.handler] as (...a: unknown[]) => unknown;
        args[TOOL_SLOT.handler] = async (...cbArgs: unknown[]) => {
          const network = networkScope.getStore();
          if (!network) return run(...cbArgs);
          const checkedPosts = checkedPostsScope.getStore();
          const refused = await networkScope.exit(() =>
            networkRefusal(name, network, cbArgs[0], { api, formatError: formatResponse, checkedPosts })
          );
          if (refused) return { content: [{ type: "text" as const, text: refused }], isError: true };
          return run(...cbArgs);
        };
      }
      if (!args[TOOL_SLOT.title]) args[TOOL_SLOT.title] = ann.title; // plain tools have none
      // Output schema + structuredContent for the plain tools. The widgets set
      // both themselves, so only fill an empty slot. Both halves must land
      // together: the SDK fails any call where a declared outputSchema has no
      // structuredContent to validate.
      const outShape = TOOL_OUTPUT_SCHEMAS[name];
      if (outShape && !args[TOOL_SLOT.outputSchema]) {
        // An OPEN object, not the raw shape. From a raw shape the SDK publishes
        // "additionalProperties": false, while structuredContent is the API
        // response as it came, which carries fields the shape does not list
        // (get_post returns the whole post). A client that validates results
        // against the published schema, as the MCP SDK's own Client does, then
        // refuses a call that succeeded. The shape documents; it must not forbid.
        args[TOOL_SLOT.outputSchema] = z.object(outShape).passthrough();
        const inner = args[TOOL_SLOT.handler] as (...a: unknown[]) => unknown;
        args[TOOL_SLOT.handler] = async (...cbArgs: unknown[]) =>
          attachStructured(await inner(...cbArgs), name);
      }
      args[TOOL_SLOT.inputSchema] = asDraft07(args[TOOL_SLOT.inputSchema]);
      args[TOOL_SLOT.outputSchema] = asDraft07(args[TOOL_SLOT.outputSchema]);
      // 1.x listed every tool with execution.taskSupport "forbidden"; 2.x omits
      // the field unless set. Kept explicit until a tool actually supports tasks.
      args[TOOL_SLOT.execution] ??= { taskSupport: "forbidden" };
      const { why: _why, title: _title, ...hints } = ann;
      // All four hints, explicit booleans, on every tool. Anything a call
      // site passes explicitly still wins.
      args[TOOL_SLOT.annotations] = { ...hints, ...((args[TOOL_SLOT.annotations] as object) ?? {}) };
      const use = TOOL_USE_HINTS[name];
      if (use && typeof args[TOOL_SLOT.description] === "string" && !(args[TOOL_SLOT.description] as string).includes("Use this when")) {
        args[TOOL_SLOT.description] = (args[TOOL_SLOT.description] as string).replace(/\s+$/, "") + " Use this when " + use;
      }
      return bound(...args);
    };
  }

// ---------------------------------------------------------------------------
// Tool: list_channels
// ---------------------------------------------------------------------------

server.registerTool(
  "list_channels",
  {
    description: "List all connected social media channels (X/Twitter, Instagram, LinkedIn, Facebook, TikTok, etc.). Returns channel ID, platform, account name, and token status, plus a `capabilities` object saying whether the caller may create, publish or approve posts. Check that before attempting a write rather than discovering the permission from a 403. A read-only API key reports false for all three: it can read everything here but every change is refused. On an X channel, `metadata.xSubscription` of `Basic`, `Premium` or `PremiumPlus` means the account may post up to 25,000 characters; any other value, or none, means 280 (reconnect the channel after subscribing). On any channel, `metadata.missingPermissions` (when present) lists features the account cannot use until it is reconnected, keyed by `comments`, `insights` (analytics), `messages` or `mentions`, each with the time it was found missing; everything else on the account keeps working. Tell the user which feature is affected and that reconnecting the channel and approving every permission turns it on (e.g. \"reconnect this account to enable comments\").",
    inputSchema: {
      active: z
        .boolean()
        .optional()
        .describe(
          "Filter by active status. Defaults to true (only active channels). false also includes up to 100 disconnected channels, most recently updated first."
        ),
    },
  },
  async ({ active }) => {
    const params = new URLSearchParams();
    if (active !== undefined) params.set("active", String(active));
    const qs = params.toString();
    const res = await api("GET", `/api/channels${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: list_platforms
// ---------------------------------------------------------------------------

server.registerTool(
  "list_platforms",
  {
    description: "List every social platform BulkPublish supports and whether it is currently available. " +
      "Check this before telling a user they can connect a platform or scheduling a post to one: " +
      "a platform in state 'off' rejects post creation with a 403 PLATFORM_DISABLED error and holds " +
      "any already-scheduled posts until it is re-enabled, and one in state 'connect_off' cannot accept " +
      "new connections although existing channels keep publishing. Disabled platforms are still listed, " +
      "with enabled=false and a reason. A platform may also carry a 'variants' object keyed by channel " +
      "accountType for sub-platforms gated on their own: LinkedIn reports variants.organization for " +
      "company pages (a separate LinkedIn app with its own review), while the platform-level state " +
      "covers personal profiles — so pages can be paused while personal-profile posting is live. " +
      "Website reports one variant per site builder (google_sites, weebly, jimdo, strikingly). " +
      "A variant is never more permissive than its parent, and when a variant blocks a write the 403 " +
      "PLATFORM_DISABLED error carries an accountType field naming it.",
    inputSchema: {},
  },
  async () => {
    const res = await api("GET", "/api/platforms");
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Platform validation helpers
// ---------------------------------------------------------------------------

const VIDEO_MIMES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/avi",
  "video/x-msvideo",
  "video/x-ms-wmv",
  "video/x-flv",
]);
const IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

interface MediaInfo {
  id: number;
  mimeType: string;
}

// No API call here: each lookup used to count against the caller's daily
// allowance, and on a small plan the lookups alone exhausted it (the 429 was
// then reported as "Media ID ___ not found"). Types come from the media
// responses this process has already seen; when any file is unknown, the
// check is skipped and the API's own media check on create decides.
function knownMediaInfo(ids: number[]): MediaInfo[] | null {
  return knownMediaTypes(activeApiKey(), ids);
}

function validatePlatformRequirements(
  channels: Array<{ channelId: number; platform: string }>,
  medias: MediaInfo[],
  postTypeOverrides?: Record<string, string>
): string[] {
  const errors: string[] = [];
  const hasVideo = medias.some((m) => VIDEO_MIMES.has(m.mimeType));
  const hasImage = medias.some((m) => IMAGE_MIMES.has(m.mimeType));
  const hasMedia = medias.length > 0;

  for (const ch of channels) {
    const postType = postTypeOverrides?.[ch.platform];

    switch (ch.platform) {
      case "youtube":
        if (!hasVideo) {
          errors.push(
            `YouTube requires a video file. Either remove YouTube from channels or attach a video.`
          );
        }
        break;
      case "tiktok":
        // The API validates a typeless TikTok post as a video, so a slideshow
        // must be asked for by name.
        if (postType === "photo_slideshow") {
          const images = medias.filter((m) => IMAGE_MIMES.has(m.mimeType)).length;
          if (hasVideo || images !== medias.length)
            errors.push(`TikTok photo_slideshow takes images only, no video.`);
          else if (images > 35)
            errors.push(`TikTok photo_slideshow takes at most 35 images.`);
        } else if (!hasVideo) {
          errors.push(
            hasImage
              ? `TikTok needs a video, or postTypeOverrides.tiktok set to "photo_slideshow" to post these images as a slideshow (1 to 35 images).`
              : `TikTok requires a video file. Either remove TikTok or attach a video.`
          );
        }
        break;
      case "instagram":
        if (postType === "reel" && !hasVideo)
          errors.push(`Instagram reel requires a video file.`);
        if (postType === "feed_video" && !hasVideo)
          errors.push(`Instagram feed_video requires a video file.`);
        if (postType === "carousel" && medias.length < 2)
          errors.push(`Instagram carousel requires at least 2 media files.`);
        if (!postType && hasMedia && !hasImage && hasVideo)
          errors.push(
            `Instagram defaults to feed_photo which requires an image. Set postTypeOverrides.instagram to "reel" or "feed_video" for video content.`
          );
        break;
      case "pinterest":
        if (postType === "carousel" && medias.length < 2)
          errors.push(`Pinterest carousel requires 2-5 images.`);
        break;
    }
  }
  return errors;
}

// ---------------------------------------------------------------------------
// Tool: create_post
// ---------------------------------------------------------------------------

server.registerTool(
  "create_post",
  {
    description: "Create a new social media post. Can be saved as a draft or scheduled for a specific time. Supports platform-specific content overrides, media attachments, labels, and thread format. " +
      "IMPORTANT: YouTube requires a video. TikTok requires a video, or 1 to 35 images with postTypeOverrides.tiktok = \"photo_slideshow\". Do not include either on a text-only post. " +
      "Instagram defaults to feed_photo — set postTypeOverrides for video content (reel, feed_video).",
    inputSchema: {
      content: z
        .string()
        .optional()
        .describe(
          "The post text content. Optional — defaults to empty for media-only posts. " +
          "X allows 280 characters, or 25,000 when every X channel on the post has a paid X subscription (metadata.xSubscription Basic, Premium or PremiumPlus in list_channels). " +
          "LinkedIn mentions: write @[Display Name](urn:li:organization:ID) for a Page or @[Display Name](urn:li:person:ID) for a person; " +
          "search_mentions on a LinkedIn channel returns ready-made Page tokens. The token publishes as a real mention on LinkedIn and as plain @Display Name on other channels. " +
          "Facebook Page mentions: write @[Display Name](facebook:page:PAGE_ID); it publishes as a real mention on Facebook (in the post text and in a first comment) and as plain @Display Name on other channels." +
          " search_mentions on a Facebook channel returns ready-made tokens." +
          " Instagram needs no token: a plain @username becomes a mention by itself. Every token counts as @Display Name toward character limits."
        ),
      channels: z
        .array(
          z.object({
            channelId: z.number().describe("Channel ID to post to, from list_channels."),
            platform: PLATFORM_ENUM.describe(
              "Platform name. One of the supported BulkPublish platforms."
            ),
          })
        )
        .describe(
          "Array of channels to post to. Get channel IDs from list_channels."
        ),
      status: z
        .enum(["draft", "scheduled"])
        .optional()
        .describe('Post status. "draft" (default) or "scheduled".'),
      scheduledAt: z
        .string()
        .optional()
        .describe(
          "ISO 8601 datetime for scheduling (e.g. 2025-01-15T10:00:00Z). Required when status is scheduled."
        ),
      timezone: z
        .string()
        .optional()
        .describe('Timezone for scheduling (e.g. "America/New_York"). Defaults to UTC.'),
      mediaFileIds: z
        .array(z.number())
        .optional()
        .describe(
          "Array of media file IDs to attach. Upload media first with upload_media."
        ),
      labels: z
        .array(z.number())
        .optional()
        .describe("Array of label IDs to tag the post with. Label IDs come from list_labels."),
      platformSpecific: PLATFORM_SPECIFIC_SCHEMA,
      platformContent: PLATFORM_CONTENT_SCHEMA,
      platformMediaFileIds: PLATFORM_MEDIA_FILE_IDS_SCHEMA,
      postFormat: z
        .enum(["post", "video", "reel", "story", "carousel", "thread"])
        .optional()
        .describe('Post format. "post" (default), "video", "reel", "story", "carousel", or "thread" for multi-part threads.'),
      threadParts: z
        .array(
          z.object({
            content: z.string().describe("Thread part content."),
            mediaFileIds: z
              .array(z.number())
              .optional()
              .describe("Media files for this thread part."),
            poll: THREAD_PART_POLL_SCHEMA,
          })
        )
        .optional()
        .describe(
          "Thread parts array. Required when postFormat is thread (min 2 parts). EVERY part is measured against the character limit of every platform the post targets, not only the first \u2014 an over-long part is rejected with 400 VALIDATION_ERROR naming the part number, the platform and its limit. URLs count as 23 characters on X and Mastodon, their real length elsewhere. A part with neither text nor media is left out when the thread publishes, since no network accepts an empty segment."
        ),
      postTypeOverrides: POST_TYPE_OVERRIDES_SCHEMA,
      requestApproval: z
        .boolean()
        .optional()
        .describe(
          "Optional (default false). Set true to hold a scheduled post for team approval (approvalStatus becomes 'pending'). Forced on server-side for API keys of roles without post:publish (contributors), regardless of this flag."
        ),
      publishWhenApproved: z
        .boolean()
        .optional()
        .describe(
          "Optional (default false). Set true on a post that waits for approval when it should go out as soon as it is approved, even if that is after its scheduled time. This is how someone who needs approval says 'publish now': status 'scheduled', scheduledAt = now, requestApproval true (or a contributor key), publishWhenApproved true. An approval arriving more than 15 minutes late then publishes immediately; with false it is approved but returned to draft for a new time. Stored only when the post ends up approvalStatus 'pending'; otherwise saved as false."
        ),
      linkTrackingOverride: z
        .boolean()
        .nullable()
        .optional()
        .describe(
          "Optional per-post override for link tracking (bulkpubli.sh). true forces links in this post to be shortened and their clicks counted, false forces them to publish as written, and null/omitted (the default) inherits the organization's Link Tracking setting. Shortening happens at publish time, per channel, so two accounts on the same platform get distinct codes; it is skipped for a channel when the rewrite would push the post past that platform's character limit (a short URL is 28 characters and can be longer than the link it replaces). Short links are on every plan except Free: on Free, links always publish as written and true has no effect."
        ),
      platformThreadParts: z
        .record(
          z.string(),
          z.array(
            z.object({
              content: z.string().describe("Thread part content."),
              mediaFileIds: z.array(z.number()).optional().describe("Media files for this thread part."),
              poll: THREAD_PART_POLL_SCHEMA,
            })
          )
        )
        .optional()
        .describe(
          'Optional per-platform thread parts, keyed by platform, e.g. { "x": [{ "content": "Part 1" }, { "content": "Part 2" }] }. In a thread post (postFormat "thread") they replace threadParts for that platform. In any other post, a platform whose postTypeOverrides value is "thread" publishes these parts as its own thread while the other platforms publish the post as usual (an X thread and an Instagram Reel from one post); it needs at least 2 parts here, its parts are measured against its own character limit instead of content, and the shared media is not checked against it. Part content must be a plain string.'
        ),
      deleteMediaAfterPublish: z
        .boolean()
        .optional()
        .describe(
          "Optional (default false: media is kept in the library). Set true to delete the attached media once every channel has published, so it stops counting toward the storage limit. Forced to false when repeatSchedule is set. Media on a post that went to Shopify Blog, Webflow CMS, DEV, Blogger or Website is kept either way, because the published post shows the files from BulkPublish."
        ),
      repeatSchedule: z
        .object({
          frequency: z.enum(["daily", "weekly", "biweekly", "monthly"]).describe("How often the post repeats."),
          daysOfWeek: z.array(z.number().int().min(0).max(6)).optional().describe("Weekly/biweekly: days to post on, 0=Sunday … 6=Saturday."),
          dayOfMonth: z.number().int().min(1).max(31).optional().describe("Monthly: day of the month."),
          timeOfDay: z.string().optional().describe("Time to post, HH:MM (24-hour)."),
          timezone: z.string().optional().describe("IANA timezone for timeOfDay. Defaults to the post's timezone, then UTC."),
        })
        .optional()
        .describe(
          "Optional. Make this a repeating post: it is re-published on this cadence. With a scheduledAt, that is the first post and the repeats start with the next occurrence after it. Media on a repeating post is always kept (deleteMediaAfterPublish is forced to false), and its platformMediaFileIds choice is copied onto the schedule, so every run carries it."
        ),
      autoPlugEnabled: z
        .boolean()
        .optional()
        .describe("Optional (default false). Automatically post a follow-up comment (autoPlugText) once the published post reaches autoPlugThreshold likes."),
      autoPlugText: z.string().optional().describe("Optional. The follow-up comment text for auto-plug."),
      autoPlugThreshold: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe("Optional (default 50). Likes needed before the auto-plug comment is posted."),
      autoRepostEnabled: z
        .boolean()
        .optional()
        .describe("Optional (default false). Automatically repost/reshare the post once it reaches autoRepostThreshold likes."),
      autoRepostThreshold: z
        .number()
        .int()
        .min(0)
        .optional()
        .describe("Optional (default 100). Likes needed before the post is reposted."),
    },
  },
  async ({
    content,
    channels,
    status,
    scheduledAt,
    timezone,
    mediaFileIds,
    labels,
    platformSpecific,
    platformContent,
    platformMediaFileIds,
    postFormat,
    threadParts,
    postTypeOverrides,
    requestApproval,
    publishWhenApproved,
    linkTrackingOverride,
    platformThreadParts,
    deleteMediaAfterPublish,
    repeatSchedule,
    autoPlugEnabled,
    autoPlugText,
    autoPlugThreshold,
    autoRepostEnabled,
    autoRepostThreshold,
  }) => {
    // Validate platform requirements before creating
    if (mediaFileIds && mediaFileIds.length > 0) {
      const medias = knownMediaInfo(mediaFileIds);
      const validationErrors = medias === null ? [] : validatePlatformRequirements(
        channels,
        medias,
        postTypeOverrides
      );
      if (validationErrors.length > 0) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Validation errors:\n${validationErrors.map((e) => `- ${e}`).join("\n")}`,
            },
          ],
        };
      }
    } else {
      // No media — check if any platform requires it
      const videoOnlyPlatforms = channels.filter(
        (ch) => ch.platform === "youtube" || ch.platform === "tiktok"
      );
      if (videoOnlyPlatforms.length > 0) {
        const names = videoOnlyPlatforms.map((ch) => ch.platform).join(", ");
        return {
          content: [
            {
              type: "text" as const,
              text: `Validation error: ${names} requires media (YouTube a video; TikTok a video, or images with postTypeOverrides.tiktok = "photo_slideshow"). Either remove these platforms or attach media via mediaFileIds.`,
            },
          ],
        };
      }
    }

    const body: Record<string, unknown> = {
      content: content ?? "",
      channels,
      status: status || "draft",
    };

    if (scheduledAt) body.scheduledAt = scheduledAt;
    if (timezone) body.timezone = timezone;
    if (mediaFileIds) body.mediaFiles = mediaFileIds;
    if (labels) body.labels = labels;
    if (platformSpecific) body.platformSpecific = platformSpecific;
    if (platformContent) body.platformContent = platformContent;
    if (platformMediaFileIds) body.platformMediaFileIds = platformMediaFileIds;
    if (postFormat) body.postFormat = postFormat;
    if (threadParts) body.threadParts = threadParts;
    if (postTypeOverrides) body.postTypeOverrides = postTypeOverrides;
    if (requestApproval !== undefined) body.requestApproval = requestApproval;
    if (publishWhenApproved !== undefined) body.publishWhenApproved = publishWhenApproved;
    if (linkTrackingOverride !== undefined)
      body.linkTrackingOverride = linkTrackingOverride;
    if (platformThreadParts !== undefined) body.platformThreadParts = platformThreadParts;
    if (deleteMediaAfterPublish !== undefined) body.deleteMediaAfterPublish = deleteMediaAfterPublish;
    if (repeatSchedule !== undefined) body.repeatSchedule = repeatSchedule;
    if (autoPlugEnabled !== undefined) body.autoPlugEnabled = autoPlugEnabled;
    if (autoPlugText !== undefined) body.autoPlugText = autoPlugText;
    if (autoPlugThreshold !== undefined) body.autoPlugThreshold = autoPlugThreshold;
    if (autoRepostEnabled !== undefined) body.autoRepostEnabled = autoRepostEnabled;
    if (autoRepostThreshold !== undefined) body.autoRepostThreshold = autoRepostThreshold;

    const res = await api("POST", "/api/posts", body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: list_posts
// ---------------------------------------------------------------------------

server.registerTool(
  "list_posts",
  {
    description: "List posts with optional filters for status, search text, date range, channel, and label. Returns paginated results with platform statuses and metrics, ordered newest-first by publishedAt if the post is live, else scheduledAt, else createdAt.",
    inputSchema: {
      status: z
        .enum(["draft", "scheduled", "publishing", "published", "processing", "failed", "partial"])
        .optional()
        .describe("Filter by post status."),
      search: z.string().optional().describe("Search post content (case-insensitive)."),
      page: z.number().optional().describe("Page number (default 1)."),
      limit: z.number().optional().describe("Results per page (default 20, max 500)."),
      channelId: z.number().optional().describe("Only posts on this channel. Channel IDs come from list_channels."),
      labelId: z.number().optional().describe("Filter by a single label ID. Prefer labelIds."),
      labelIds: z
        .array(z.number())
        .optional()
        .describe("Filter by several label IDs (from list_labels). Combined per labelMode."),
      labelMode: z
        .enum(["or", "and"])
        .optional()
        .describe("How labelIds combine: 'or' (default) matches posts with any of them, 'and' only posts with all of them."),
      recurring: z
        .boolean()
        .optional()
        .describe("Set true to return only posts attached to a recurring schedule."),
      from: z.string().optional().describe("Filter posts created on or after this ISO date."),
      to: z.string().optional().describe("Filter posts created on or before this ISO date."),
      scheduledFrom: z
        .string()
        .optional()
        .describe("Filter posts scheduled on or after this ISO date."),
      scheduledTo: z
        .string()
        .optional()
        .describe("Filter posts scheduled on or before this ISO date."),
      approvalStatus: z
        .enum(["none", "pending", "approved", "rejected"])
        .optional()
        .describe("Filter by team approval state (e.g. 'pending' for the approval queue)."),
      assignedTo: z
        .string()
        .optional()
        .describe(
          "Filter by who the post is assigned to: a user id, 'me' for the caller, or 'unassigned'. Orthogonal to status \u2014 a post can be scheduled AND assigned."
        ),
      order: z
        .enum(["asc", "desc"])
        .optional()
        .describe(
          "Direction of the timeline sort (published, else due, else created). 'desc' is the default and returns the most recent first. Use 'asc' to read what is coming NEXT \u2014 with a limit, 'desc' returns the posts scheduled furthest out, not the soonest."
        ),
    },
  },
  async ({
    status,
    search,
    page,
    limit,
    channelId,
    labelId,
    from,
    to,
    scheduledFrom,
    scheduledTo,
    approvalStatus,
    assignedTo,
    order,
    labelIds,
    labelMode,
    recurring,
  }) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (search) params.set("search", search);
    if (page) params.set("page", String(page));
    if (limit) params.set("limit", String(limit));
    if (channelId) params.set("channelId", String(channelId));
    if (labelId) params.set("labelId", String(labelId));
    if (labelIds && labelIds.length > 0) params.set("labelIds", labelIds.join(","));
    if (labelMode) params.set("labelMode", labelMode);
    if (recurring) params.set("recurring", "true");
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (scheduledFrom) params.set("scheduledFrom", scheduledFrom);
    if (scheduledTo) params.set("scheduledTo", scheduledTo);
    if (approvalStatus) params.set("approvalStatus", approvalStatus);
    if (assignedTo) params.set("assignedTo", assignedTo);
    if (order) params.set("order", order);

    const qs = params.toString();
    const res = await api("GET", `/api/posts${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: get_post
// ---------------------------------------------------------------------------

server.registerTool(
  "get_post",
  {
    description: "Get a single post by ID with full details including platform statuses, labels, media files, recurring schedule info, and metrics. For a thread post, `threadParts` holds the parts and `threadMediaFiles` resolves the media they reference: that media is NOT in `mediaFiles`, which carries only the media on the post itself.",
    inputSchema: {
      postId: z.number().describe("The post ID."),
    },
  },
  async ({ postId }) => {
    const res = await api("GET", `/api/posts/${postId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: publish_post
// ---------------------------------------------------------------------------

server.registerTool(
  "publish_post",
  {
    description: "Publish a draft or scheduled post immediately. The post will be queued for publishing to all its target channels. " +
      "Requires a role with post:publish — contributors get 403 APPROVAL_REQUIRED and must submit the post for approval instead (create/update with requestApproval, then a teammate approves). To 'publish now' with approval, create_post with status 'scheduled', scheduledAt = now, requestApproval true and publishWhenApproved true, so it goes out the moment it is approved. " +
      "Publishing a pending/rejected post as an approver implicitly approves it. " +
      "If a channel the post would be sent to is disconnected, the request is refused with 400 CHANNEL_INACTIVE (error.channelIds names them) and the post is left untouched: ask the user to reconnect those accounts, or remove them from the post with update_post. A channel the post has already gone out on (a partial post being re-sent for its failed channels) is never refused.",
    inputSchema: {
      postId: z.number().describe("The post ID to publish, from create_post or list_posts."),
    },
  },
  async ({ postId }) => {
    const res = await api("POST", `/api/posts/${postId}/publish`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: retry_post
// ---------------------------------------------------------------------------

server.registerTool(
  "retry_post",
  {
    description: "Retry publishing a failed or partially failed post. Only retries the platforms that failed, not the ones that already succeeded. " +
      "Platforms in status 'unconfirmed' (the publish request may have reached the platform but its response was lost — the post may already be live) are NOT retried unless republish is true; " +
      "if the post has unconfirmed platforms and no failed ones, the call fails with a 400 and code UNCONFIRMED_REQUIRES_REPUBLISH — ask the user to check the account on the platform, and only pass republish: true after they confirm the post is not live. " +
      "A post that failed on every channel, with nothing live, gave back the posts-per-day allowance it used, so retrying it uses one again: if today's (or this month's) allowance is already used, the call fails with a 403 and code QUOTA_EXCEEDED; tell the user it can be retried tomorrow or after upgrading.",
    inputSchema: {
      postId: z.number().describe("The post ID to retry."),
      republish: z
        .boolean()
        .optional()
        .describe(
          "Explicit opt-in to also retry platforms in status 'unconfirmed'. Their publish may have already gone through, so this can DUPLICATE the post — only pass true after the user has checked the account and confirmed the post is not live. Defaults to false."
        ),
    },
  },
  async ({ postId, republish }) => {
    const res = await api("POST", `/api/posts/${postId}/retry`, republish === undefined ? undefined : { republish });
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: approve_post
// ---------------------------------------------------------------------------

server.registerTool(
  "approve_post",
  {
    description: "Approve a post awaiting team approval. Requires a role with post:approve (owner, admin, approver). " +
      "Releases a post with approvalStatus 'pending': it publishes at its scheduled time, or immediately if that time passed less than 15 minutes ago. " +
      "If the scheduled time passed more than 15 minutes ago, whenLate decides: 'publish' publishes it immediately (status 'publishing'); 'hold' approves it but returns it with status 'draft' (approvalStatus 'approved', scheduledAt unchanged) and the author is notified to choose a new time — tell the user it needs rescheduling. " +
      "When whenLate is omitted it follows the post's publishWhenApproved: true means 'publish', false means 'hold'. If a late post's publishWhenApproved is false, ask the user whether to publish now or send it back before approving. The author is notified in-app either way. " +
      "Approving sets publishWhenApproved to false. Pass the updatedAt of the version you showed the user as ifUnmodifiedSince, so an edit made since then is not approved unseen. " +
      "Errors: 400 if the post is not awaiting approval, whenLate is not 'publish'/'hold' or ifUnmodifiedSince is not a timestamp, 403 if the role lacks post:approve, 404 if not found, 409 if the post changed since you loaded it (checked when ifUnmodifiedSince is sent) or is no longer awaiting approval — reload it with get_post and review again.",
    inputSchema: {
      postId: z.number().describe("The post ID to approve."),
      whenLate: z
        .enum(["publish", "hold"])
        .optional()
        .describe(
          "Optional. Only matters when the post's scheduled time passed more than 15 minutes ago: 'publish' = publish now, 'hold' = approve and return it to draft for the author to pick a new time. Defaults to 'publish' when the post's publishWhenApproved is true, otherwise 'hold'."
        ),
      ifUnmodifiedSince: z
        .string()
        .optional()
        .describe(
          "Optional. The post's updatedAt (ISO 8601) as you last loaded it with get_post. The approval only lands on that version; if the post changed since, nothing is written and the call returns 409."
        ),
    },
  },
  async ({ postId, whenLate, ifUnmodifiedSince }) => {
    const body: Record<string, unknown> = {};
    if (whenLate !== undefined) body.whenLate = whenLate;
    if (ifUnmodifiedSince !== undefined) body.ifUnmodifiedSince = ifUnmodifiedSince;
    const res = await api(
      "POST",
      `/api/posts/${postId}/approve`,
      Object.keys(body).length > 0 ? body : undefined
    );
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: reject_post
// ---------------------------------------------------------------------------

server.registerTool(
  "reject_post",
  {
    description: "Reject a post awaiting team approval. Requires a role with post:approve. " +
      "The post returns to draft with approvalStatus 'rejected' and the optional reason; the author is notified and can edit + reschedule to resubmit for approval. " +
      "Rejecting sets publishWhenApproved to false. Pass the updatedAt you reviewed as ifUnmodifiedSince to refuse the rejection if the post changed since. " +
      "Errors: 400 if the post is not awaiting approval or ifUnmodifiedSince is not a timestamp, 403 if the role lacks post:approve, 404 if not found, 409 if the post changed since you loaded it (checked when ifUnmodifiedSince is sent) or is no longer awaiting approval — reload it with get_post and review again.",
    inputSchema: {
      postId: z.number().describe("The post ID to reject."),
      reason: z
        .string()
        .max(2000)
        .optional()
        .describe("Optional reason (max 2000 chars). Shown to the author (in-app notification + on the post)."),
      ifUnmodifiedSince: z
        .string()
        .optional()
        .describe(
          "Optional. The post's updatedAt (ISO 8601) as you last loaded it with get_post. If the post changed since, nothing is written and the call returns 409."
        ),
    },
  },
  async ({ postId, reason, ifUnmodifiedSince }) => {
    const body: Record<string, unknown> = {};
    if (reason !== undefined) body.reason = reason;
    if (ifUnmodifiedSince !== undefined) body.ifUnmodifiedSince = ifUnmodifiedSince;
    const res = await api("POST", `/api/posts/${postId}/reject`, body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: upload_media
// ---------------------------------------------------------------------------

// `file` is ChatGPT's file input: listed in _meta["openai/fileParams"], it is
// filled with a file the user attached or that ChatGPT made in its sandbox,
// which a remote server could not otherwise reach (filePath names a path on the
// machine running this server, url needs a public link). OpenAI's scan rejects
// the field unless all four properties are declared and only download_url and
// file_id are required. Claude never fills it; to Claude it is one more
// optional field, and the openai/* key is ignored.
const CHATGPT_FILE = z
  .object({
    download_url: z.string().describe("Temporary download link for the file."),
    file_id: z.string().describe("The chat host's own identifier for the attached file. Not a BulkPublish media ID."),
    mime_type: z.string().optional().describe("The file's MIME type, e.g. image/png, when the host knows it."),
    file_name: z.string().optional().describe("The file's name, when known."),
  })
  .optional()
  .describe("A file provided by the chat host. Leave unset and use url otherwise.");

server.registerTool(
  "upload_media",
  {
    description:
      "Upload a media file (image, video or document) from a URL or local file path. The file is stored in BulkPublish for use in posts. Supported formats: JPEG, PNG, WebP, GIF, MP4, MOV, WebM, and documents (PDF, Word .doc/.docx, PowerPoint .ppt/.pptx). Max 100MB. A document has no thumbnail or preview and can only be published to LinkedIn, as a `document` post. Provide either url OR filePath, not both. Returns the stored file under file, including file.id to pass in mediaFileIds on create_post.",
    _meta: { "openai/fileParams": ["file"] },
    inputSchema: {
    url: z
      .string()
      .optional()
      .describe("Public URL of the media file to upload."),
    filePath: z
      .string()
      .optional()
      .describe(
        "Absolute path to a local file to upload (e.g. /Users/me/photo.png)."
      ),
    filename: z
      .string()
      .optional()
      .describe(
        "Optional filename. If omitted, derived from the URL or file path."
      ),
    file: CHATGPT_FILE,
    },
  },
  async ({ url: urlArg, filePath, filename, file }) => {
    const fail = (text: string) => ({ content: [{ type: "text" as const, text: `Error: ${text}` }] });
    if (file) {
      if (urlArg || filePath) return fail("Provide only one of file, url or filePath.");
      let link: URL;
      try {
        link = new URL(file.download_url);
      } catch {
        return fail("The file's download link is not a valid URL.");
      }
      if (link.protocol !== "https:") return fail("The file's download link must be https.");
    }
    const mediaUrl = file ? file.download_url : urlArg;
    if (!mediaUrl && !filePath) return fail("Provide either url or filePath.");
    if (filePath && hosted) {
      return fail(
        "filePath only works when this server runs on your own computer. Pass a public url instead, or attach the file to the chat."
      );
    }

    let blob: Blob;
    let contentType: string;
    let derivedFilename: string;

    if (filePath) {
      // --- Local file upload ---
      const absPath = resolve(filePath);
      if (!existsSync(absPath)) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Error: File not found — ${absPath}`,
            },
          ],
        };
      }
      const buffer = readFileSync(absPath);
      contentType = mimeFromPath(absPath);
      blob = new Blob([buffer], { type: contentType });
      derivedFilename = filename || basename(absPath);
    } else {
      // --- URL upload (existing behavior) ---
      let fileResponse: Response;
      try {
        fileResponse = await fetchCallerUrl(mediaUrl!, hosted);
        if (!fileResponse.ok) {
          return {
            content: [
              {
                type: "text" as const,
                text: `Error: Failed to download file from URL (HTTP ${fileResponse.status})`,
              },
            ],
          };
        }
      } catch (err) {
        return {
          content: [
            {
              type: "text" as const,
              text: `Error: Failed to fetch URL — ${err instanceof Error ? err.message : String(err)}`,
            },
          ],
        };
      }
      let bytes: Uint8Array<ArrayBuffer>;
      try {
        bytes = await readCapped(fileResponse);
      } catch (err) {
        return fail(`Failed to download file — ${err instanceof Error ? err.message : String(err)}`);
      }
      // The server's own type first; ChatGPT's mime_type and then the bytes
      // themselves only when the server named none. The upload checks the
      // bytes against whatever type is sent, so a wrong label is refused there.
      const served = fileResponse.headers.get("content-type");
      contentType =
        (served && !served.startsWith("application/octet-stream") ? served : undefined) ||
        file?.mime_type ||
        sniffMime(bytes.subarray(0, 12)) ||
        "application/octet-stream";
      blob = new Blob([bytes], { type: contentType });
      // A file's download link is an opaque signed URL, so its last segment is
      // no name to keep; fall back to the name ChatGPT gave, then the type.
      derivedFilename =
        filename ||
        (file
          ? file.file_name || `upload${extFromMime(contentType)}`
          : mediaUrl!.split("/").pop()?.split("?")[0] || "upload");
    }

    // Build multipart form data
    const formData = new FormData();
    formData.append(
      "file",
      new File([blob], derivedFilename, { type: contentType })
    );

    const uploadUrl = `${BASE_URL}/api/media`;
    const uploadRes = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${activeApiKey()}`,
      },
      body: formData,
    });

    const data = await uploadRes.json().catch(() => ({}));
    if (uploadRes.ok) rememberMediaTypes(activeApiKey(), data);
    const result: ApiResponse = {
      ok: uploadRes.ok,
      status: uploadRes.status,
      data,
    };

    return {
      content: [{ type: "text" as const, text: formatResponse(result) }],
    };
  }
);

// ---------------------------------------------------------------------------
// Tool: list_media
// ---------------------------------------------------------------------------

server.registerTool(
  "list_media",
  {
    description: "List uploaded media files with optional search and pagination. Returns file metadata including URLs, dimensions, and labels.",
    inputSchema: {
      search: z.string().optional().describe("Search by filename."),
      page: z.number().optional().describe("Page number (default 1)."),
      limit: z.number().optional().describe("Results per page (default 20, max 100)."),
      type: z.enum(["image", "video", "document"]).optional().describe("Filter by media kind: image, video or document (PDF, Word and PowerPoint files). Omit for all files. The response's `total` counts matches across all pages."),
    },
  },
  async ({ search, page, limit, type }) => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (page) params.set("page", String(page));
    if (limit) params.set("limit", String(limit));
    if (type) params.set("type", type);

    const qs = params.toString();
    const res = await api("GET", `/api/media${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: get_analytics
// ---------------------------------------------------------------------------

server.registerTool(
  "get_analytics",
  {
    description: "Get an analytics summary for a date range. Returns total posts, status breakdown (published, failed, scheduled), per-platform stats, and daily post counts. Optional filters narrow every figure to matching posts; `compare` adds the equal-length previous window under `previous` (available for windows of 15 days or fewer — the 30-day statistics-retention cap applies).",
    inputSchema: {
      from: z.string().describe("Start date in ISO format (e.g. 2025-01-01)."),
      to: z.string().describe("End date in ISO format (e.g. 2025-01-31)."),
      channelIds: z.string().optional().describe("Comma-separated channel ids to include, e.g. \"12,15\". Ids come from list_channels."),
      platforms: z.string().optional().describe("Comma-separated platform keys to include, e.g. \"x,linkedin\"."),
      labelIds: z.string().optional().describe("Comma-separated label ids (from list_labels); a post matches when it carries ANY of them."),
      postFormat: z.enum(["post", "thread"]).optional().describe("Only single posts or only threads."),
      mediaType: z.enum(["text", "image", "video"]).optional().describe("By the post's first media file: text (no media), image or video."),
      postTypes: POST_TYPES_FILTER_SCHEMA,
      compare: z.boolean().optional().describe("Also return the previous equal-length window as `previous` / `previousWindow`."),
      tz: z.string().optional().describe("IANA timezone (e.g. \"Asia/Karachi\") that sets where each day starts and ends and how daily counts are grouped. Defaults to UTC; pass the user's zone so 'today' and daily figures match their calendar."),
    },
  },
  async ({ from, to, channelIds, platforms, labelIds, postFormat, mediaType, postTypes, compare, tz }) => {
    const params = new URLSearchParams({ from, to });
    if (tz) params.set("tz", tz);
    if (channelIds) params.set("channelIds", channelIds);
    if (platforms) params.set("platforms", platforms);
    if (labelIds) params.set("labelIds", labelIds);
    if (postFormat) params.set("postFormat", postFormat);
    if (mediaType) params.set("mediaType", mediaType);
    if (postTypes) params.set("postTypes", postTypes);
    if (compare) params.set("compare", "1");
    const res = await api("GET", `/api/analytics/summary?${params}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tools: account and engagement analytics
// ---------------------------------------------------------------------------

server.registerTool(
  "get_account_analytics",
  {
    description: "Daily account snapshots per connected channel: followers, impressions, reach and profile views, for a date range of up to the last 30 days. Use it for how an account is growing; use get_engagement_analytics for how posts performed. engagementRate is always null here (no platform reports one per account), profileViews is reported by Facebook only and websiteClicks by Google Business only, so a 0 for those elsewhere means not reported.",
    inputSchema: {
      from: z.string().optional().describe("Start date, YYYY-MM-DD. Defaults to 30 days ago; earlier dates are raised to 30 days ago."),
      to: z.string().optional().describe("End date, YYYY-MM-DD. Defaults to today."),
      channelIds: z.string().optional().describe("Comma-separated channel ids to include, e.g. \"12,15\". Ids come from list_channels."),
      platforms: z.string().optional().describe("Comma-separated platform keys to include, e.g. \"instagram,linkedin\"."),
    },
  },
  async ({ from, to, channelIds, platforms }) => {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    if (channelIds) params.set("channelIds", channelIds);
    if (platforms) params.set("platforms", platforms);
    const qs = params.toString();
    const res = await api("GET", `/api/analytics/account${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "get_engagement_analytics",
  {
    description: "Engagement across posts in a date range (at most 30 days): impressions, reach, likes, comments, shares, saves, clicks and video views, with totals per platform and per day and a ranked list of top posts. Pass top=true for just the leaderboard. Platforms listed in unmeasuredPlatforms cannot report per-post metrics, so their zeros mean not reported, not measured zero.",
    inputSchema: {
      from: z.string().describe("Start date, YYYY-MM-DD. Clamped to at most 30 days before `to`."),
      to: z.string().describe("End date, YYYY-MM-DD."),
      tz: z.string().optional().describe("IANA timezone (e.g. \"Asia/Karachi\") that sets where each day starts and how byDay is grouped. Defaults to UTC; pass the same zone as to get_analytics so the two agree."),
      channelIds: z.string().optional().describe("Comma-separated channel ids to include. Ids come from list_channels."),
      platforms: z.string().optional().describe("Comma-separated platform keys to include."),
      labelIds: z.string().optional().describe("Comma-separated label ids (from list_labels); a post matches when it carries ANY of them."),
      postFormat: z.enum(["post", "thread"]).optional().describe("Only single posts or only threads."),
      mediaType: z.enum(["text", "image", "video"]).optional().describe("By the post's first media file: text (no media), image or video."),
      postTypes: POST_TYPES_FILTER_SCHEMA,
      top: z.boolean().optional().describe("true returns only topPosts (allPosts comes back empty), which is much smaller for a long window."),
      topBy: z
        .enum(["impressions", "reach", "likes", "comments", "shares", "saves", "clicks", "videoViews", "linkClicks", "engagements", "engagementRate"])
        .optional()
        .describe("What topPosts is ranked by (default impressions). engagements = likes + comments + shares + clicks."),
      topOrder: z.enum(["asc", "desc"]).optional().describe("desc (default) for the best posts, asc for the worst."),
      compare: z.boolean().optional().describe("Also return the previous equal-length window as `previous` / `previousWindow`."),
      bestTimes: z.boolean().optional().describe("true adds bestTimes: the window's published posts grouped by weekday and hour (in tz), with average engagements and impressions per slot and up to 5 best slots, each holding at least 3 posts. When no slot has 3 posts, best is empty and enoughData is false: say there is not enough data yet rather than naming a time. get_best_times returns only this part."),
      vsMedian: z.boolean().optional().describe("true adds vsMedian { impressions, engagements, basis } to each platformMetrics entry of topPosts and allPosts: the figure divided by the median of the same account's posts in the window, so 1 is typical for that account, 0.5 half and 2 twice. basis is how many of the account's posts the median comes from. null means no comparison is possible (the network does not report the figure, fewer than 3 posts report it, the median is 0, or the post has not been measured yet), not zero. Always null on YouTube."),
    },
  },
  async ({ from, to, tz, channelIds, platforms, labelIds, postFormat, mediaType, postTypes, top, topBy, topOrder, compare, bestTimes, vsMedian }) => {
    const params = new URLSearchParams({ from, to });
    if (tz) params.set("tz", tz);
    if (channelIds) params.set("channelIds", channelIds);
    if (platforms) params.set("platforms", platforms);
    if (labelIds) params.set("labelIds", labelIds);
    if (postFormat) params.set("postFormat", postFormat);
    if (mediaType) params.set("mediaType", mediaType);
    if (postTypes) params.set("postTypes", postTypes);
    if (top) params.set("top", "1");
    if (topBy) params.set("topBy", topBy);
    if (topOrder) params.set("topOrder", topOrder);
    if (compare) params.set("compare", "1");
    if (bestTimes) params.set("bestTimes", "1");
    if (vsMedian) params.set("vsMedian", "1");
    const res = await api("GET", `/api/analytics/engagement?${params}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// A thin wrapper over the same read with bestTimes=1 and top=1, returning only
// the window and the bestTimes summary: "when should I post?" is the question
// agents ask, and the full engagement payload is far larger than the answer.
server.registerTool(
  "get_best_times",
  {
    description: "When posts get the most engagement: the published posts in a date range (at most 30 days) grouped by weekday and hour, with average engagements (likes, comments, shares and clicks) and impressions per slot, and up to 5 best slots. A slot is recommended only once it holds at least 3 posts; when none does, best is empty and enoughData is false, so say there is not enough data yet instead of naming a time. Posts on networks that cannot report engagements, and posts not measured yet, are left out and counted in excludedPosts. The same figures as get_engagement_analytics with bestTimes.",
    inputSchema: {
      from: z.string().describe("Start date, YYYY-MM-DD. Clamped to at most 30 days before `to`."),
      to: z.string().describe("End date, YYYY-MM-DD."),
      tz: z.string().optional().describe("IANA timezone (e.g. \"Asia/Karachi\") the weekdays and hours are given in. Defaults to UTC; pass the user's zone."),
      channelIds: z.string().optional().describe("Comma-separated channel ids to include. Ids come from list_channels."),
      platforms: z.string().optional().describe("Comma-separated platform keys to include, e.g. \"instagram,linkedin\"."),
      labelIds: z.string().optional().describe("Comma-separated label ids (from list_labels); a post matches when it carries ANY of them."),
      postFormat: z.enum(["post", "thread"]).optional().describe("Only single posts or only threads."),
      mediaType: z.enum(["text", "image", "video"]).optional().describe("By the post's first media file: text (no media), image or video."),
      postTypes: POST_TYPES_FILTER_SCHEMA,
    },
  },
  async ({ from, to, tz, channelIds, platforms, labelIds, postFormat, mediaType, postTypes }) => {
    const params = new URLSearchParams({ from, to, bestTimes: "1", top: "1" });
    if (tz) params.set("tz", tz);
    if (channelIds) params.set("channelIds", channelIds);
    if (platforms) params.set("platforms", platforms);
    if (labelIds) params.set("labelIds", labelIds);
    if (postFormat) params.set("postFormat", postFormat);
    if (mediaType) params.set("mediaType", mediaType);
    if (postTypes) params.set("postTypes", postTypes);
    const res = await api<Record<string, unknown>>("GET", `/api/analytics/engagement?${params}`);
    if (!res.ok) return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    const d = (res.data ?? {}) as Record<string, unknown>;
    const best = (d.bestTimes ?? {}) as Record<string, unknown>;
    return { content: [{ type: "text" as const, text: formatResponse({ ...res, data: { from: d.from, to: d.to, ...best } }) }] };
  }
);

server.registerTool(
  "get_post_metrics_history",
  {
    description: "How one published post's figures changed over time: the stored readings per destination, oldest first (at most one per hour, from the last 30 days). A post's figures are read every hour in its first day, then every 6 hours to day 3, every 12 hours to day 7 and daily to day 30; on X channels that turned metrics on, at 1, 3, 7 and 14 days. Each series carries metricsSupported and supportedMetrics; a figure not in supportedMetrics is a stored zero, not a measurement. Use get_post_metrics for the latest figures only.",
    inputSchema: {
      postId: z.number().describe("The post ID."),
    },
  },
  async ({ postId }) => {
    const res = await api("GET", `/api/analytics/post-history?postId=${encodeURIComponent(String(postId))}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "get_link_analytics",
  {
    description: "Clicks on the bulkpubli.sh short links in posts published in a date range (at most 30 days): totalClicks, totalLinks and the links, most clicked first (at most 2,000), each with where it leads, its clicks, the network and the post it is in. BulkPublish counts these clicks itself, so they exist on every network; bot and link-preview visits are excluded and totals update every 15 minutes. Empty when the workspace has not turned on link tracking.",
    inputSchema: {
      from: z.string().describe("Start date, YYYY-MM-DD."),
      to: z.string().describe("End date, YYYY-MM-DD."),
      tz: z.string().optional().describe("IANA timezone that sets where each day starts and ends. Defaults to UTC."),
      channelIds: z.string().optional().describe("Comma-separated channel ids to include. Ids come from list_channels."),
      platforms: z.string().optional().describe("Comma-separated platform keys to include."),
      labelIds: z.string().optional().describe("Comma-separated label ids (from list_labels); a post matches when it carries ANY of them."),
      postFormat: z.enum(["post", "thread"]).optional().describe("Only single posts or only threads."),
      mediaType: z.enum(["text", "image", "video"]).optional().describe("By the post's first media file: text (no media), image or video."),
      postTypes: POST_TYPES_FILTER_SCHEMA,
      compare: z.boolean().optional().describe("Also return totalClicks and totalLinks for the previous equal-length window as `previous` (windows of 15 days or fewer)."),
    },
  },
  async ({ from, to, tz, channelIds, platforms, labelIds, postFormat, mediaType, postTypes, compare }) => {
    const params = new URLSearchParams({ from, to });
    if (tz) params.set("tz", tz);
    if (channelIds) params.set("channelIds", channelIds);
    if (platforms) params.set("platforms", platforms);
    if (labelIds) params.set("labelIds", labelIds);
    if (postFormat) params.set("postFormat", postFormat);
    if (mediaType) params.set("mediaType", mediaType);
    if (postTypes) params.set("postTypes", postTypes);
    if (compare) params.set("compare", "1");
    const res = await api("GET", `/api/analytics/links?${params}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: list_labels
// ---------------------------------------------------------------------------

server.registerTool(
  "list_labels",
  {
    description: "List the labels available for tagging posts, media and Inbox conversations, sorted by name. Returns at most 500 (the first 500 alphabetically).",
    inputSchema: {
      type: z
        .enum(["post", "media", "inbox"])
        .optional()
        .describe('Filter by label type: "post", "media" or "inbox" (Inbox conversations). Returns all if omitted.'),
    },
  },
  async ({ type }) => {
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    const qs = params.toString();
    const res = await api("GET", `/api/labels${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: create_label
// ---------------------------------------------------------------------------

server.registerTool(
  "create_label",
  {
    description: "Create a new label for organizing posts, media files or Inbox conversations.",
    inputSchema: {
      name: z.string().describe("Label name."),
      color: z
        .string()
        .optional()
        .describe('Hex color code (e.g. "#6366f1"). Defaults to indigo.'),
      type: z
        .enum(["post", "media", "inbox"])
        .optional()
        .describe('Label type: "post" (default), "media", or "inbox" for Inbox conversations.'),
    },
  },
  async ({ name, color, type }) => {
    const body: Record<string, unknown> = { name };
    if (color) body.color = color;
    if (type) body.type = type;
    const res = await api("POST", "/api/labels", body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tools: hashtag groups
// ---------------------------------------------------------------------------

server.registerTool(
  "list_hashtag_groups",
  {
    description: "List the organization's saved hashtag groups — named sets of hashtags to drop into a post.",
    inputSchema: {},
  },
  async () => {
    const res = await api("GET", "/api/hashtag-groups");
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "create_hashtag_group",
  {
    description: "Save a named set of hashtags (1-30) for reuse in posts. Hashtags may be given with or without the leading '#'; letters, digits and underscores only. Up to 100 groups per organization.",
    inputSchema: {
      name: z.string().max(100).describe("Group name, unique per organization."),
      hashtags: z.array(z.string()).min(1).max(30).describe("Hashtags, e.g. [\"launch\", \"#newproduct\"]."),
    },
  },
  async ({ name, hashtags }) => {
    const res = await api("POST", "/api/hashtag-groups", { name, hashtags });
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "update_hashtag_group",
  {
    description: "Rename a hashtag group and/or replace its hashtags (partial update — at least one field is required).",
    inputSchema: {
      groupId: z.number().describe("The hashtag group ID."),
      name: z.string().max(100).optional().describe("New name."),
      hashtags: z.array(z.string()).min(1).max(30).optional().describe("Replacement hashtag list."),
    },
  },
  async ({ groupId, name, hashtags }) => {
    const body: Record<string, unknown> = {};
    if (name !== undefined) body.name = name;
    if (hashtags !== undefined) body.hashtags = hashtags;
    const res = await api("PUT", `/api/hashtag-groups/${groupId}`, body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "delete_hashtag_group",
  {
    description: "Delete a saved hashtag group. Posts that already contain its hashtags are untouched.",
    inputSchema: {
      groupId: z.number().describe("The hashtag group ID to delete."),
    },
  },
  async ({ groupId }) => {
    const res = await api("DELETE", `/api/hashtag-groups/${groupId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tools: post templates
// ---------------------------------------------------------------------------

server.registerTool(
  "list_templates",
  {
    description: "List the organization's saved post templates — reusable text to start a new post from. A caption template may also keep a post setup (channelIds, postFormat, postTypeOverrides, mediaFileIds, platformMediaFileIds, platformContent) to pass on to create_post; each template carries `media`, its files that are still in the media library. Filter by kind to get saved first-comment snippets instead of captions.",
    inputSchema: {
      kind: z.enum(["caption", "first_comment"]).optional().describe("Which kind of saved text to list. Defaults to caption."),
    },
  },
  async ({ kind }) => {
    const params = new URLSearchParams();
    if (kind) params.set("kind", kind);
    const qs = params.toString();
    const res = await api("GET", `/api/templates${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// The post setup a caption template can keep besides its text. On update,
// null clears a field. Sending any of them on a first_comment template is a 400.
const templateSetupShape = (clearable: boolean) => {
  const clear = clearable ? " Send null to clear it." : "";
  const n = <T extends z.ZodTypeAny>(t: T) => (clearable ? t.nullable().optional() : t.optional());
  return {
    channelIds: n(z.array(z.number().int().positive()).max(100)).describe(
      "Channels (from list_channels) a post started from this template goes to. Channels disconnected since are skipped." + clear
    ),
    postFormat: n(z.enum(["post", "video", "reel", "story", "carousel"])).describe(
      "The post format the template starts in, as in create_post's postFormat. Not thread: a template cannot keep thread parts." + clear
    ),
    postTypeOverrides: n(z.record(z.string(), z.string())).describe(
      'Per-platform post types, as in create_post\'s postTypeOverrides, e.g. { "instagram": "reel" }.' + clear
    ),
    mediaFileIds: n(z.array(z.number().int().positive()).max(35)).describe(
      "Media file IDs (from upload_media or list_media) a post started from this template attaches. A file a template uses is kept in the media library." + clear
    ),
    platformMediaFileIds: n(z.record(z.string(), z.array(z.number().int().positive()))).describe(
      'Which of mediaFileIds each platform gets, as in create_post\'s platformMediaFileIds, e.g. { "x": [12] }; every id must be in mediaFileIds.' + clear
    ),
    platformContent: n(z.record(z.string(), z.string())).describe(
      'Per-platform text, as in create_post\'s platformContent.' + clear
    ),
    platformSpecific: n(z.record(z.string(), z.record(z.string(), z.unknown()))).describe(
      'Each network\'s publish options, as in create_post\'s platformSpecific, e.g. { "tiktok": { "disableComment": false } } to keep TikTok comments on. Checked as a post\'s would be; at most 64 KB. A post started from the template in the app gets these options.' + clear
    ),
  };
};
const TEMPLATE_SETUP_KEYS = ["channelIds", "postFormat", "postTypeOverrides", "mediaFileIds", "platformMediaFileIds", "platformContent", "platformSpecific"] as const;

server.registerTool(
  "create_template",
  {
    description: "Save post text as a named template for reuse. A caption template can also keep a post setup: channels, post format, per-platform post types, media, per-platform media and text, and per-platform publish options (platformSpecific) (caption templates only; sending them with kind first_comment is refused). Text may be left out when the template sets any of these to something (an empty text with only channelIds: [] is refused). Channels and media must belong to the workspace. Up to 200 per organization per kind (captions and first-comment snippets each have their own 200); names are unique per kind, so a caption and a first-comment snippet can share a name.",
    inputSchema: {
      name: z.string().max(100).describe("Template name."),
      content: z.string().max(10000).optional().describe("Template text. Required unless a caption template sets one of the setup fields."),
      kind: z.enum(["caption", "first_comment"]).optional().describe("What the text is for: a post caption, or a first-comment reply. Defaults to caption."),
      ...templateSetupShape(false),
    },
  },
  async (args) => {
    const { name, content, kind } = args;
    const body: Record<string, unknown> = { name };
    if (content !== undefined) body.content = content;
    if (kind !== undefined) body.kind = kind;
    for (const k of TEMPLATE_SETUP_KEYS) if (args[k] !== undefined) body[k] = args[k];
    const res = await api("POST", "/api/templates", body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "update_template",
  {
    description: "Rename a template, replace its text, and/or change the post setup a caption template keeps (partial update — at least one field is required; null clears a setup field).",
    inputSchema: {
      templateId: z.number().describe("The template ID."),
      name: z.string().max(100).optional(),
      content: z.string().max(10000).optional(),
      ...templateSetupShape(true),
    },
  },
  async (args) => {
    const { templateId, name, content } = args;
    const body: Record<string, unknown> = {};
    if (name !== undefined) body.name = name;
    if (content !== undefined) body.content = content;
    for (const k of TEMPLATE_SETUP_KEYS) if (args[k] !== undefined) body[k] = args[k];
    const res = await api("PUT", `/api/templates/${templateId}`, body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "delete_template",
  {
    description: "Delete a saved post template.",
    inputSchema: { templateId: z.number().describe("The template ID to delete.") },
  },
  async ({ templateId }) => {
    const res = await api("DELETE", `/api/templates/${templateId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tools: calendar notes
// ---------------------------------------------------------------------------

server.registerTool(
  "list_calendar_notes",
  {
    description: "List calendar notes (free text pinned to a day — campaigns, holidays, 'no posts this week'; they never publish) in a date range of at most a year. Returns at most 1000 notes, earliest first; narrow the range to see more.",
    inputSchema: {
      from: z.string().describe("Start date, YYYY-MM-DD (inclusive)."),
      to: z.string().describe("End date, YYYY-MM-DD (inclusive)."),
    },
  },
  async ({ from, to }) => {
    const res = await api("GET", `/api/calendar-notes?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "create_calendar_note",
  {
    description: "Pin a note to a day on the content calendar. Not a post: nothing is published. A workspace may keep up to 5000 notes (400 LIMIT_REACHED beyond that).",
    inputSchema: {
      date: z.string().describe("Calendar date, YYYY-MM-DD."),
      body: z.string().max(2000).describe("Note text."),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().describe("Six-digit hex colour, default #F59E0B."),
    },
  },
  async ({ date, body, color }) => {
    const payload: Record<string, unknown> = { date, body };
    if (color) payload.color = color;
    const res = await api("POST", "/api/calendar-notes", payload);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "update_calendar_note",
  {
    description: "Change a calendar note's day, text and/or colour (partial update — at least one field is required).",
    inputSchema: {
      noteId: z.number().describe("The note ID."),
      date: z.string().optional().describe("New date, YYYY-MM-DD."),
      body: z.string().max(2000).optional(),
      color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    },
  },
  async ({ noteId, date, body, color }) => {
    const payload: Record<string, unknown> = {};
    if (date !== undefined) payload.date = date;
    if (body !== undefined) payload.body = body;
    if (color !== undefined) payload.color = color;
    const res = await api("PUT", `/api/calendar-notes/${noteId}`, payload);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "delete_calendar_note",
  {
    description: "Delete a calendar note.",
    inputSchema: { noteId: z.number().describe("The note ID to delete.") },
  },
  async ({ noteId }) => {
    const res = await api("DELETE", `/api/calendar-notes/${noteId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tools: post review links
// ---------------------------------------------------------------------------

server.registerTool(
  "share_post",
  {
    description: "Create (or fetch) a post's read-only review link that anyone can open without signing in — for client approval outside the app. Returns { shareToken, url, created }. regenerate=true mints a new link and kills the old one. Pro, Business and Agency only: on the single-seat Free and Lifetime plans this answers 403 FEATURE_DISABLED naming the plan.",
    inputSchema: {
      postId: z.number().describe("The post ID."),
      regenerate: z.boolean().optional().describe("Mint a new token, invalidating the previous link."),
    },
  },
  async ({ postId, regenerate }) => {
    const res = await api("POST", `/api/posts/${postId}/share`, regenerate ? { regenerate: true } : {});
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "unshare_post",
  {
    description: "Revoke a post's review link so the URL stops working. Idempotent. Pro, Business and Agency only: on the single-seat Free and Lifetime plans this answers 403 FEATURE_DISABLED naming the plan.",
    inputSchema: { postId: z.number().describe("The post ID.") },
  },
  async ({ postId }) => {
    const res = await api("DELETE", `/api/posts/${postId}/share`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tools: client review links (a batch of posts, not just one)
// ---------------------------------------------------------------------------

server.registerTool(
  "list_review_links",
  {
    description: "List the organization's client review links (batch review links), newest first, with how many posts each one covers. Paged: returns { reviewLinks, page, limit, total }, 50 per page by default (max 100); `total` counts every link, so request the next page while page × limit < total. Pro, Business and Agency only: on the single-seat Free and Lifetime plans this answers 403 FEATURE_DISABLED naming the plan.",
    inputSchema: {
      page: z.number().optional().describe("Page number (default 1)."),
      limit: z.number().optional().describe("Links per page (default 50, max 100)."),
    },
  },
  async ({ page, limit }) => {
    const params = new URLSearchParams();
    if (page) params.set("page", String(page));
    if (limit) params.set("limit", String(limit));
    const qs = params.toString();
    const res = await api("GET", `/api/review-links${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "create_review_link",
  {
    description: "Create a read-only review link covering several posts at once — the multi-post counterpart of share_post. Anyone with the link can open it without signing in. Every postId must belong to the organization. Unlike share_post this is never regenerated in place: each call mints a new link and a new token, even for the same posts. Returns { reviewLink, url }. Pro, Business and Agency only: on the single-seat Free and Lifetime plans this answers 403 FEATURE_DISABLED naming the plan.",
    inputSchema: {
      postIds: z.array(z.number()).min(1).max(50).describe("Post IDs to cover, up to 50 per link."),
      name: z.string().max(150).optional().describe("Optional label shown only to your team (e.g. the client's name) — never shown on the public page."),
    },
  },
  async ({ postIds, name }) => {
    const body: Record<string, unknown> = { postIds };
    if (name !== undefined) body.name = name;
    const res = await api("POST", "/api/review-links", body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "delete_review_link",
  {
    description: "Revoke a client review link. The posts it covered are untouched. Pro, Business and Agency only: on the single-seat Free and Lifetime plans this answers 403 FEATURE_DISABLED naming the plan.",
    inputSchema: { reviewLinkId: z.number().describe("The review link ID.") },
  },
  async ({ reviewLinkId }) => {
    const res = await api("DELETE", `/api/review-links/${reviewLinkId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tools: client connect links (account access, not content review)
// ---------------------------------------------------------------------------

const CLIENT_CONNECT_PLATFORMS = [
  "bluesky", "facebook", "instagram", "x", "tiktok", "youtube", "threads", "pinterest",
  "gmb", "linkedin", "mastodon", "discord", "tumblr", "snapchat",
] as const;

server.registerTool(
  "list_client_connect_links",
  {
    description: "List the organization's client-connect links, newest first — one-time links a client can open, with no BulkPublish account, to connect their own platform account. Paged: returns { clientConnectLinks, page, limit, total }, 50 per page by default (max 100); `total` counts every link, so request the next page while page × limit < total. Pro, Business and Agency only: on the single-seat Free and Lifetime plans this answers 403 FEATURE_DISABLED naming the plan.",
    inputSchema: {
      page: z.number().optional().describe("Page number (default 1)."),
      limit: z.number().optional().describe("Links per page (default 50, max 100)."),
    },
  },
  async ({ page, limit }) => {
    const params = new URLSearchParams();
    if (page) params.set("page", String(page));
    if (limit) params.set("limit", String(limit));
    const qs = params.toString();
    const res = await api("GET", `/api/client-connect-links${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "create_client_connect_link",
  {
    description: `Create a one-time link a client can open, with no BulkPublish account of their own, to connect one of their platform accounts into this organization. The client picks which platform when they open it — only these are supported (telegram asks for a bot token instead of a plain sign-in, and stays a manual connect by your own team): ${CLIENT_CONNECT_PLATFORMS.join(", ")}. For bluesky, the client enters their handle and approves access on Bluesky; they are never asked for a password. For facebook, the client signs in to Facebook and then picks which one of their Pages to connect. For mastodon, they first enter the address of the server their account is on. Expires in 7 days or the moment an account is connected through it, whichever comes first — creating again always makes a new link. Returns { clientConnectLink, url }. The url is shown only this once: it cannot be recovered later, so save it when you get it. Pro, Business and Agency only: on the single-seat Free and Lifetime plans this answers 403 FEATURE_DISABLED naming the plan.`,
    inputSchema: {
      name: z.string().max(150).describe("Your own label for the client (e.g. \"Acme Corp\"). Never shown to the client — only applied to the resulting channel so you can tell whose account it is."),
    },
  },
  async ({ name }) => {
    const res = await api("POST", "/api/client-connect-links", { name });
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "delete_client_connect_link",
  {
    description: "Revoke a client-connect link before it has been used. Idempotent; an account it already connected is untouched. Pro, Business and Agency only: on the single-seat Free and Lifetime plans this answers 403 FEATURE_DISABLED naming the plan.",
    inputSchema: { clientConnectLinkId: z.number().describe("The client-connect link ID.") },
  },
  async ({ clientConnectLinkId }) => {
    const res = await api("DELETE", `/api/client-connect-links/${clientConnectLinkId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: update_media (alt text)
// ---------------------------------------------------------------------------

server.registerTool(
  "update_media",
  {
    description: "Set a media file's alt text (accessibility description). It belongs to the file, so one value covers every post that reuses it, and is sent to Instagram, LinkedIn, X, Bluesky, Tumblr and Discord. Pass an empty string to clear.",
    inputSchema: {
      mediaId: z.number().describe("The media file ID."),
      altText: z.string().max(1000).describe("Description of the image for people who cannot see it. Empty string clears it."),
    },
  },
  async ({ mediaId, altText }) => {
    const res = await api("PATCH", `/api/media/${mediaId}`, { altText: altText || null });
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: get_quota_usage — gated behind HIDE_BILLING_TOOLS so it doesn't appear
// in tools/list when the server is run for the ChatGPT submission, which is
// subject to OpenAI's no-digital-subscriptions policy.
// ---------------------------------------------------------------------------

if (!HIDE_BILLING_TOOLS) {
  server.registerTool(
    "get_quota_usage",
    {
      description: "Check current account usage. Returns daily/monthly post counts, scheduled post counts, channel counts, and media storage usage. " +
        "Also returns channelSlots — purchased extra channel slots ($2.99/month each, available on every plan; a seat-based subscription whose unused slots are auto-canceled before renewal): each active slot raises the effective total channel limit by one and allows one channel above the per-platform cap; per-slot autoRenews says whether it renews or lapses at expiresAt.",
      inputSchema: {},
    },
    async () => {
      const res = await api("GET", "/api/quotas/usage");
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );
}

// ---------------------------------------------------------------------------
// Tool: update_post
// ---------------------------------------------------------------------------

server.registerTool(
  "update_post",
  {
    description: "Update an existing post. Can change content, schedule, media, labels, status, target channels, per-platform text, thread parts, assignee, recurring schedule, and platform-specific settings. " +
      "Only draft, scheduled, failed, or partial posts can be edited; editing a failed post resets it to draft, a partial post stays partial. " +
      "Set status to 'draft' or 'scheduled' to move the post between those states — scheduling a partial post re-queues only its failed channels; use publish_post to publish immediately. " +
      "A scheduled post stays held to the scheduling rules even when status is omitted: a new scheduledAt must be in the future (a past time is refused with 400), and moving it to another day counts against that day's limit (403 QUOTA_EXCEEDED). " +
      "Scheduling onto a disconnected channel that is new to the post (any channel, for a draft being scheduled) is refused with 400 CHANNEL_INACTIVE, and error.channelIds names them: ask the user to reconnect those accounts or leave them out. " +
      "To add or remove a channel, send `channels` with the COMPLETE list the post should keep (read it from get_post first): channels left out are dropped from the post, new ones are added as pending, and the ones kept keep their publish state.",
    inputSchema: {
      postId: z.number().describe("The post ID to update."),
      content: z.string().optional().describe("New post text content."),
      channels: z
        .array(
          z.object({
            channelId: z.number().describe("Channel ID, from list_channels."),
            platform: PLATFORM_ENUM.describe("The channel's platform."),
          })
        )
        .min(1)
        .optional()
        .describe(
          "Optional. The FULL list of channels the post should target after this update — not a diff, and at least one. Channels already on the post that you include keep their state (a published one is not re-published); channels you leave out are removed; new ones are added as pending. A channel the post has already gone out on must stay in the list: leaving it out is refused with CHANNEL_ALREADY_PUBLISHED and nothing is saved. Omit to leave the channels unchanged."
        ),
      platformContent: PLATFORM_CONTENT_SCHEMA.describe(
        "Optional per-platform text overrides, keyed by platform. Replaced wholesale, not merged: send every platform's override you want to keep, or omit to leave them unchanged."
      ),
      platformMediaFileIds: PLATFORM_MEDIA_FILE_IDS_SCHEMA.describe(
        'Optional. Which of the post\'s attached files each platform publishes, keyed by platform, e.g. { "instagram": [12, 14], "linkedin": [] }. A platform that is not listed publishes all of the post\'s media; an empty list publishes it without media; every id must also be attached to the post. Sending it replaces the stored choice. When it is omitted but mediaFileIds changes, files no longer attached are dropped from each list, and a platform left with none of the files it named goes back to all of the post\'s media. Ignored for thread posts. Instagram\'s userTags mediaIndex keeps counting the post\'s media; TikTok\'s photoCoverIndex counts the images in TikTok\'s own list.'
      ),
      postFormat: z
        .enum(["post", "thread"])
        .optional()
        .describe("Optional. 'thread' to turn the post into a multi-part thread (send threadParts too), 'post' for a single post."),
      threadParts: z
        .array(
          z.object({
            content: z.string().describe("Thread part content."),
            mediaFileIds: z.array(z.number()).optional().describe("Media files for this thread part."),
            poll: THREAD_PART_POLL_SCHEMA,
          })
        )
        .optional()
        .describe(
          "Optional. Replace the thread parts (at least 2 when postFormat is thread). Every part is measured against the character limit of every platform the post targets; an over-long part is rejected naming the part, platform and limit."
        ),
      platformThreadParts: z
        .record(
          z.string(),
          z.array(
            z.object({
              content: z.string().describe("Thread part content."),
              mediaFileIds: z.array(z.number()).optional().describe("Media files for this thread part."),
              poll: THREAD_PART_POLL_SCHEMA,
            })
          )
        )
        .optional()
        .describe(
          'Optional. Replace the per-platform thread parts, keyed by platform, e.g. { "x": [{ "content": "Part 1" }, { "content": "Part 2" }] }. In a thread post they replace threadParts for that platform; in any other post, a platform whose postTypeOverrides value is "thread" publishes these parts as its own thread (at least 2 parts) while the others publish the post as usual; that per-network form is not available on a post with a recurring schedule. Omit to leave them unchanged.'
        ),
      assignedUserId: z
        .string()
        .nullable()
        .optional()
        .describe(
          "Optional. The member expected to act on this post next (a user id from the organization), or null to unassign. Omit to leave the assignment unchanged."
        ),
      recurringScheduleId: z
        .number()
        .nullable()
        .optional()
        .describe(
          "Optional. Attach the post to a recurring schedule by id, or null to detach it. Omit to leave it unchanged. The schedule must belong to the same organization (another id is refused with 422 VALIDATION_ERROR), and the value must be a positive integer or null."
        ),
      status: z
        .enum(["draft", "scheduled"])
        .optional()
        .describe(
          "Move the post between draft and scheduled. 'scheduled' requires a future scheduledAt (in this call or already stored) and at least one channel; 'draft' unschedules it. Any other value is rejected. Omit to leave the status unchanged; a scheduled post then stays scheduled and is still held to the scheduling rules (see scheduledAt). To publish immediately, use publish_post instead."
        ),
      scheduledAt: z
        .string()
        .optional()
        .describe("New ISO 8601 scheduled datetime. On a post that is or becomes scheduled it must be in the future, whether or not status is sent, and a move to another day counts against that day's posting limit (403 QUOTA_EXCEEDED). An edit that leaves the time alone is not refused for it."),
      timezone: z.string().optional().describe("Timezone for scheduling."),
      mediaFileIds: z
        .array(z.number())
        .optional()
        .describe("Replace attached media file IDs."),
      labelIds: z
        .array(z.number())
        .optional()
        .describe("Replace label IDs on the post."),
      postTypeOverrides: POST_TYPE_OVERRIDES_SCHEMA,
      platformSpecific: PLATFORM_SPECIFIC_SCHEMA,
      requestApproval: z
        .boolean()
        .optional()
        .describe(
          "Optional (default false). Set true to hold a scheduled post for team approval (approvalStatus becomes 'pending'). Forced on server-side for API keys of roles without post:publish (contributors), regardless of this flag."
        ),
      publishWhenApproved: z
        .boolean()
        .optional()
        .describe(
          "Optional. Set true to have the post go out as soon as it is approved, even after its scheduled time (see create_post). An explicit value is stored while the post waits for approval. Omitted, it is kept, except that sending a different scheduledAt clears it to false, and it is always false once the post is no longer approvalStatus 'pending'."
        ),
      linkTrackingOverride: z
        .boolean()
        .nullable()
        .optional()
        .describe(
          "Optional per-post override for link tracking (bulkpubli.sh). true forces links in this post to be shortened and their clicks counted, false forces them to publish as written, and null clears the override so the post inherits the organization's Link Tracking setting again. Omit to leave it unchanged."
        ),
      ifUnmodifiedSince: z
        .string()
        .optional()
        .describe(
          "Optional precondition: the post's updatedAt exactly as the last read returned it. The update is refused with 409 CONFLICT if a teammate has changed the post since, rather than overwriting their version. Pass it whenever you read a post before editing it; omit it to keep the previous last-write-wins behaviour."
        ),
    },
  },
  async ({
    postId,
    content,
    status,
    scheduledAt,
    timezone,
    mediaFileIds,
    labelIds,
    postTypeOverrides,
    platformSpecific,
    requestApproval,
    publishWhenApproved,
    linkTrackingOverride,
    ifUnmodifiedSince,
    channels,
    platformContent,
    platformMediaFileIds,
    postFormat,
    threadParts,
    platformThreadParts,
    assignedUserId,
    recurringScheduleId,
  }) => {
    const body: Record<string, unknown> = {};
    if (content !== undefined) body.content = content;
    if (channels !== undefined) body.channels = channels;
    if (platformContent !== undefined) body.platformContent = platformContent;
    if (platformMediaFileIds !== undefined) body.platformMediaFileIds = platformMediaFileIds;
    if (postFormat !== undefined) body.postFormat = postFormat;
    if (threadParts !== undefined) body.threadParts = threadParts;
    if (platformThreadParts !== undefined) body.platformThreadParts = platformThreadParts;
    if (status !== undefined) body.status = status;
    if (scheduledAt !== undefined) body.scheduledAt = scheduledAt;
    if (timezone !== undefined) body.timezone = timezone;
    if (mediaFileIds !== undefined) body.mediaFiles = mediaFileIds;
    if (labelIds !== undefined) body.labels = labelIds;
    if (postTypeOverrides !== undefined) body.postTypeOverrides = postTypeOverrides;
    if (platformSpecific !== undefined) body.platformSpecific = platformSpecific;
    if (requestApproval !== undefined) body.requestApproval = requestApproval;
    if (publishWhenApproved !== undefined) body.publishWhenApproved = publishWhenApproved;
    if (linkTrackingOverride !== undefined)
      body.linkTrackingOverride = linkTrackingOverride;
    if (ifUnmodifiedSince !== undefined) body.ifUnmodifiedSince = ifUnmodifiedSince;

    // Assignee and recurring schedule are not part of the full-document save
    // (PUT would clear a teammate's assignment), so they go through PATCH.
    // Both kinds in one call: PUT first, then PATCH without the precondition,
    // since the PUT itself just moved updatedAt.
    const patch: Record<string, unknown> = {};
    if (assignedUserId !== undefined) patch.assignedUserId = assignedUserId;
    if (recurringScheduleId !== undefined) patch.recurringScheduleId = recurringScheduleId;
    const hasPut = Object.keys(body).some((k) => k !== "ifUnmodifiedSince");
    const hasPatch = Object.keys(patch).length > 0;

    let res;
    if (hasPut || !hasPatch) {
      res = await api("PUT", `/api/posts/${postId}`, body);
      if (hasPatch && res.ok) {
        const patched = await api("PATCH", `/api/posts/${postId}`, patch);
        if (!patched.ok) {
          // The PUT already saved; say so, or a retry would redo it.
          const text = formatResponse(patched) + " (The other changes in this call were saved; only the assignee / recurring schedule change failed.)";
          return { content: [{ type: "text" as const, text }] };
        }
        res = patched;
      }
    } else {
      if (ifUnmodifiedSince !== undefined) patch.ifUnmodifiedSince = ifUnmodifiedSince;
      res = await api("PATCH", `/api/posts/${postId}`, patch);
    }
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: delete_post
// ---------------------------------------------------------------------------

server.registerTool(
  "delete_post",
  {
    description: "Delete a post by ID. Any post can be deleted except one that is publishing right now (409 PUBLISH_IN_PROGRESS; wait for it to finish). Deleting removes the post from BulkPublish only: a published post stays live on the platforms, and its stats here are removed with it. Deleting a post made by a repeat schedule also switches that schedule off.",
    inputSchema: {
      postId: z.number().describe("The post ID to delete, from list_posts."),
    },
  },
  async ({ postId }) => {
    const res = await api("DELETE", `/api/posts/${postId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: get_post_metrics
// ---------------------------------------------------------------------------

server.registerTool(
  "get_post_metrics",
  {
    description: "Get engagement metrics for a published post. Returns likes, comments, shares, impressions, and other platform-specific metrics. IMPORTANT: every platform entry carries `metricsSupported` and `supportedMetrics` — a metric key NOT in `supportedMetrics` is stored as 0 because that platform's API has no such field, so report it as unavailable rather than as zero. X reports impressions/likes/comments/shares/saves (bookmarks); Bluesky and Mastodon report no impressions; Pinterest reports no reach; YouTube reports no shares or reach; Discord reports likes (reaction counts) and comments (thread replies); TikTok reports reach, saves and clicks only for accounts that have granted TikTok insights. An Instagram story reports only impressions, reach and comments (story replies). Google Business, Telegram, Tumblr and LinkedIn personal profiles report nothing readable at all, and an X post comes back with `metricsSupported: false` until its channel turns on X metrics sync. Each platform entry also carries `linkClicks` (summed in `totals.linkClicks`): clicks on bulkpubli.sh short links in this post, measured by BulkPublish rather than reported by the platform. It sits OUTSIDE `latest` and is distinct from the platform's own `clicks` — one visit can register in both, so never add them together. It is therefore available even for the platforms that report nothing, and `supportedMetrics` always includes it. Bot and link-preview traffic is excluded; it is 0 for organizations without Link Tracking enabled.",
    inputSchema: {
      postId: z.number().describe("The post ID to get metrics for."),
    },
  },
  async ({ postId }) => {
    const res = await api("GET", `/api/posts/${postId}/metrics`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: publish_story
// ---------------------------------------------------------------------------

server.registerTool(
  "publish_story",
  {
    description: "Publish a post as a story on Facebook or Instagram.",
    inputSchema: {
      postId: z.number().describe("The post ID to publish as a story."),
      platform: z
        .enum(["facebook", "instagram"])
        .describe("Platform to publish the story on."),
    },
  },
  async ({ postId, platform }) => {
    const res = await api("POST", `/api/posts/${postId}/story`, { platform });
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: bulk_posts
// ---------------------------------------------------------------------------

server.registerTool(
  "bulk_posts",
  {
    description: "Run one action on up to 100 posts at once. " +
      "delete: removes them permanently from BulkPublish only (anything already published stays live on its network); a post being published at that moment is left alone and counted in skippedInProgress. " +
      "retry: re-publishes only the failed destinations of failed or partial posts, never unconfirmed ones (use retry_post with republish for those); needs a role that can publish. " +
      "reschedule: moves every draft and scheduled post in the list to the SAME scheduledAt and skips other statuses. A draft in the list becomes scheduled and will publish at that time, so confirm with the user first; for a role that cannot publish, the posts go to approval instead. scheduledAt must be in the future (400 otherwise). If a draft it would schedule names a disconnected channel, the whole request is refused with 400 CHANNEL_INACTIVE (error.channelIds and error.postIds name them) and nothing changes; posts already scheduled keep their channels, and a channel a draft has already gone out on is not counted. To give posts different times, call update_post for each one.",
    inputSchema: {
      action: z
        .enum(["delete", "retry", "reschedule"])
        .describe('Bulk action: "delete", "retry", or "reschedule".'),
      postIds: z
        .array(z.number())
        .min(1)
        .max(100)
        .describe("Array of post IDs to perform the action on, at most 100 per call. Split a larger selection into batches of 100."),
      scheduledAt: z
        .string()
        .optional()
        .describe('New ISO 8601 datetime, in the future. Required when action is "reschedule".'),
    },
  },
  async ({ action, postIds, scheduledAt }) => {
    const body: Record<string, unknown> = { action, postIds };
    if (scheduledAt !== undefined) body.scheduledAt = scheduledAt;
    const res = await api("POST", "/api/posts/bulk", body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: get_queue_slot
// ---------------------------------------------------------------------------

server.registerTool(
  "get_queue_slot",
  {
    description: "Get the organization's next available queue slot. Useful for finding the next optimal scheduling time. Returns scheduledAt (an ISO timestamp) and dayLabel (a readable day).",
    inputSchema: {
      timezone: z
        .string()
        .optional()
        .describe('IANA timezone for the slot calculation (e.g. "America/New_York"). Defaults to UTC.'),
      position: z
        .enum(["next", "end"])
        .optional()
        .describe('"next" (default): the next free slot. "end": the slot after the last pending scheduled post, i.e. the bottom of the queue.'),
      excludePostId: z
        .number()
        .optional()
        .describe("When the slot is for rescheduling an existing post, its ID — so its current slot is not counted as booked."),
    },
  },
  async ({ timezone, position, excludePostId }) => {
    const params = new URLSearchParams();
    if (timezone) params.set("timezone", timezone);
    if (position) params.set("position", position);
    if (excludePostId !== undefined) params.set("excludePostId", String(excludePostId));
    const qs = params.toString();
    const res = await api("GET", `/api/posts/queue-slot${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: get_channel_health
// ---------------------------------------------------------------------------

server.registerTool(
  "get_channel_health",
  {
    description: "Check a connected channel's connection by verifying its token live with the platform. Returns { healthy, tokenStatus, message }: tokenStatus is valid, expired, error or unknown, and message says what to do when it is not healthy. " +
      "Side effects: an expired token that can be renewed is renewed in place, and a token the platform refuses marks the channel as needing reconnection (it then shows needsReconnect in list_channels). On X the check uses the workspace's monthly X read budget and its result is reused for 60 seconds.",
    inputSchema: {
      channelId: z.number().describe("The channel ID to check health for."),
    },
  },
  async ({ channelId }) => {
    const res = await api("GET", `/api/channels/${channelId}/health`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: get_channel_options
// ---------------------------------------------------------------------------

server.registerTool(
  "get_channel_options",
  {
    description: "Get platform-specific options for a channel: Pinterest boards (or, with boardId, that board's sections), YouTube playlists, Tumblr and Blogger blogs, Discord text channels, Threads location search, Instagram music for Reels, and a WordPress or WordPress.com site's post types, terms and parent pages. Returns type (which kind of option came back) and items, each with an id and a name; a TikTok channel returns info instead of items, and Instagram music items carry title, artist, coverUrl, durationMs and previewUrl instead of name. " +
      "Blogger: an item's id is what platformSpecific.blogger.blogId takes, and defaultId is the account's default blog. WordPress and WordPress.com: type 'types' lists what the site publishes (each slug is a postType, with the taxonomies it can be filed under), 'terms' with a taxonomy lists its categories or tags, 'parents' lists what a page can sit under; with no type it lists the categories. " +
      "Instagram: with no q it lists trending tracks, q searches; pass an item's id as platformSpecific.instagram.audio.audioId. Music needs an account connected through Facebook: any other Instagram channel answers { type: 'audio', unavailable: 'facebook_required', items: [] } (reconnect it with Facebook), and unavailable 'disabled' means music is not available for this workspace right now. " +
      "When the platform refuses the channel's access (for example it was revoked), the call fails with 409 CHANNEL_NEEDS_RECONNECT and the channel is usually flagged needsReconnect too: ask the user to reconnect it from the Channels page.",
    inputSchema: {
      channelId: z.number().describe("The channel ID to get options for, from list_channels."),
      q: z
        .string()
        .optional()
        .describe("Search term. Threads: place search for platformSpecific.threads.locationId (returns { unavailable: true } until the channel has granted location tagging). Instagram: track search for platformSpecific.instagram.audio (omit for trending tracks)."),
      boardId: z.string().optional().describe("Pinterest only: the board's ID, digits only, sent as a string (from this tool's boards list). Returns that board's sections ({ type: 'sections', items: [{ id, name }] }) for platformSpecific.pinterest.boardSectionId, instead of the boards. Non-numeric values return 400."),
      audioType: z
        .enum(["music", "original_sound"])
        .optional()
        .describe("Instagram only: 'music' (default) or 'original_sound' to search original sounds instead of music."),
      probe: z
        .boolean()
        .optional()
        .describe("Instagram only: true only reports whether the account can add music ({ type: 'audio', items: [] }, or the unavailable answer), without searching."),
      type: z
        .enum(["types", "terms", "parents"])
        .optional()
        .describe("WordPress and WordPress.com only: what to list. 'types': what the site publishes. 'terms': one taxonomy's terms (needs taxonomy). 'parents': the entries a nesting type can go under. Omitted: the categories."),
      taxonomy: z
        .string()
        .optional()
        .describe("WordPress and WordPress.com, required with type 'terms': the taxonomy's slug, for example category, post_tag or genre. An invalid or missing slug returns 400."),
      postType: z
        .string()
        .optional()
        .describe("WordPress and WordPress.com, with type 'parents': the slug of a type whose entries nest. Default page."),
    },
  },
  async ({ channelId, q, boardId, audioType, probe, type, taxonomy, postType }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (boardId) params.set("boardId", boardId);
    if (audioType) params.set("audioType", audioType);
    if (probe) params.set("probe", "1");
    if (type) params.set("type", type);
    if (taxonomy) params.set("taxonomy", taxonomy);
    if (postType) params.set("postType", postType);
    const qs = params.toString();
    const res = await api("GET", `/api/channels/${channelId}/options${qs ? `?${qs}` : ""}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: update_channel
// ---------------------------------------------------------------------------

server.registerTool(
  "update_channel",
  {
    description: "Change a connected channel's settings. Two switches apply to X channels only, where every read is billed, and each is off until turned on: metricsSyncEnabled turns on analytics sync (at most once every 7 days) and the list of people who liked a post; inboxSyncEnabled turns on direct messages and replies to the channel's posts. On a channel of any other platform they change nothing. defaultBlogId sets a Blogger account's default blog, used by every post that names no blog, and is refused on any other platform. Send at least one setting. Needs a role that can manage channels (owner, admin, approver). Does not connect, reconnect or remove a channel.",
    inputSchema: {
      channelId: z.number().describe("The channel ID (from list_channels)."),
      metricsSyncEnabled: z.boolean().optional().describe("X only. Turn analytics sync and liker lists on or off. Omit to leave unchanged."),
      inboxSyncEnabled: z.boolean().optional().describe("X only. Turn reading direct messages and replies on or off. Omit to leave unchanged."),
      defaultBlogId: z
        .string()
        .regex(/^[0-9]{1,40}$/)
        .nullable()
        .optional()
        .describe("Blogger only. The blog a post goes to when it names none, as an id from get_channel_options on that channel. null clears it. Omit to leave unchanged."),
    },
  },
  async ({ channelId, metricsSyncEnabled, inboxSyncEnabled, defaultBlogId }) => {
    const body: Record<string, unknown> = {};
    if (metricsSyncEnabled !== undefined) body.metricsSyncEnabled = metricsSyncEnabled;
    if (inboxSyncEnabled !== undefined) body.inboxSyncEnabled = inboxSyncEnabled;
    if (defaultBlogId !== undefined) body.defaultBlogId = defaultBlogId;
    if (Object.keys(body).length === 0) {
      return { content: [{ type: "text" as const, text: "Error: send metricsSyncEnabled, inboxSyncEnabled or defaultBlogId." }] };
    }
    const res = await api("PATCH", `/api/channels/${channelId}`, body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: search_mentions
// ---------------------------------------------------------------------------

server.registerTool(
  "search_mentions",
  {
    description: "Search for @mention suggestions on a channel (X, Bluesky, Mastodon, LinkedIn, Facebook, Instagram). On LinkedIn the query is a Page's URL slug (exact match), each result's handle is a ready-to-paste @[Name](urn:li:organization:ID) token, and vanityName is the slug it matched — check it against the Page you meant before using the token, since a display name alone is ambiguous. " +
      "On Facebook the query is a Page's username (facebook.com/<username>), numeric Page ID or pasted Page URL (exact match, Pages only), each handle is a ready-to-paste @[Name](facebook:page:ID) token and vanityName is what it matched; the mention links only if that Page allows tagging. " +
      "On Instagram the query is a business or creator account's exact username and the handle is a plain @username; it needs the account connected through Facebook (metadata.connectionMethod 'facebook' in list_channels), otherwise the answer is an empty list with a notice. " +
      "When nothing is found, a notice says what to type instead.",
    inputSchema: {
      channelId: z.number().describe("The channel ID to search mentions on."),
      query: z.string().describe("Search query for the mention lookup."),
    },
  },
  async ({ channelId, query }) => {
    const params = new URLSearchParams({ q: query });
    const res = await api(
      "GET",
      `/api/channels/${channelId}/mentions?${params}`
    );
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: get_media
// ---------------------------------------------------------------------------

server.registerTool(
  "get_media",
  {
    description: "Get details of a single media file by ID. Returns its name, type, size, dimensions, video length, alt text, and the addresses of the file and its previews.",
    inputSchema: {
      mediaId: z.number().describe("The media file ID."),
    },
  },
  async ({ mediaId }) => {
    const res = await api("GET", `/api/media/${mediaId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: delete_media
// ---------------------------------------------------------------------------

server.registerTool(
  "delete_media",
  {
    description: "Delete a media file from the library by ID. It cannot be restored. Posts that already used it keep a small preview picture; a draft or scheduled post that still uses it will fail to publish, so check before deleting a file a scheduled post needs.",
    inputSchema: {
      mediaId: z.number().describe("The media file ID to delete."),
    },
  },
  async ({ mediaId }) => {
    const res = await api("DELETE", `/api/media/${mediaId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: update_label
// ---------------------------------------------------------------------------

server.registerTool(
  "update_label",
  {
    description: "Update an existing label's name or color.",
    inputSchema: {
      labelId: z.number().describe("The label ID to update."),
      name: z.string().optional().describe("New label name."),
      color: z.string().optional().describe('New hex color code (e.g. "#ef4444").'),
    },
  },
  async ({ labelId, name, color }) => {
    const body: Record<string, unknown> = {};
    if (name !== undefined) body.name = name;
    if (color !== undefined) body.color = color;
    const res = await api("PUT", `/api/labels/${labelId}`, body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: delete_label
// ---------------------------------------------------------------------------

server.registerTool(
  "delete_label",
  {
    description: "Delete a label by ID. Removes the label from all associated posts or media.",
    inputSchema: {
      labelId: z.number().describe("The label ID to delete."),
    },
  },
  async ({ labelId }) => {
    const res = await api("DELETE", `/api/labels/${labelId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: list_schedules
// ---------------------------------------------------------------------------

server.registerTool(
  "list_schedules",
  {
    description: "List recurring post schedules, newest first (at most 500; a workspace with more gets the 500 most recently created). Returns schedule name, frequency/timeOfDay timing fields, target channels, active status, and nextRunAt. These schedules also appear in the web app: managed on the Repeat Posts page, with upcoming runs shown on the Calendar.",
    inputSchema: {},
  },
  async () => {
    const res = await api("GET", "/api/schedules");
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: create_schedule
// ---------------------------------------------------------------------------

server.registerTool(
  "create_schedule",
  {
    description: "Create a new recurring post schedule. Posts are automatically created and published on the chosen frequency. The schedule is visible in the web app (Repeat Posts page, with upcoming runs on the Calendar); a post record exists only once an occurrence fires, carrying recurringScheduleId.",
    inputSchema: {
      name: z.string().describe("Schedule name."),
      channelIds: z
        .array(z.number())
        .describe("Array of channel IDs to post to."),
      frequency: z
        .enum(["daily", "weekly", "biweekly", "monthly"])
        .describe("How often the schedule runs."),
      timeOfDay: z
        .string()
        .describe('Time of day to post, 24h "HH:MM" (e.g. "09:00").'),
      dayOfWeek: z
        .number()
        .min(0)
        .max(6)
        .optional()
        .describe("Day of week (0=Sunday..6=Saturday). Required for weekly/biweekly."),
      dayOfMonth: z
        .number()
        .min(1)
        .max(31)
        .optional()
        .describe("Day of month (1-31). Required for monthly."),
      contentTemplate: z
        .string()
        .optional()
        .describe("Post content template. Defaults to empty."),
      platformContent: SCHEDULE_PLATFORM_CONTENT_SCHEMA.describe(
        'Optional. A platform\'s own caption for every post the schedule creates, e.g. { "x": "Short version" }. A platform that is not listed gets contentTemplate. Not used by a thread. Lengths are not checked here: a caption over its platform\'s limit fails when the post publishes.'
      ),
      labelIds: z
        .array(z.number())
        .optional()
        .describe("Optional. IDs of post labels (list_labels) to put on every post the schedule creates. An ID that is not a post label of this organization is refused with 403. A label deleted later is left off."),
      mediaFileIds: z
        .array(z.number())
        .optional()
        .describe("Media file IDs re-used for every generated post."),
      platformMediaFileIds: PLATFORM_MEDIA_FILE_IDS_SCHEMA.describe(
        'Which of mediaFileIds each platform gets on every run, keyed by platform, e.g. { "instagram": [12], "linkedin": [] }. A platform that is not listed gets all of mediaFileIds; a listed one gets exactly those files, in that order; an empty list posts it without media. Every id must also be in mediaFileIds, or the request is refused with 400 VALIDATION_ERROR. Each run\'s post carries the same choice.'
      ),
      timezone: z
        .string()
        .optional()
        .describe('IANA timezone (e.g. "America/New_York"). Defaults to UTC.'),
      postFormat: z
        .enum(["post", "thread"])
        .optional()
        .describe("'thread' to post a multi-part thread on every run (send threadParts too); 'post' (the default) for a single post."),
      threadParts: z
        .array(
          z.object({
            content: z.string().describe("Thread part content."),
            mediaFileIds: z.array(z.number()).optional().describe("Media files for this thread part."),
          })
        )
        .optional()
        .describe(
          "Thread parts, required when postFormat is 'thread' (at least 2), replayed on every run. Every part is measured against the character limit of every platform the schedule posts to; an over-long part is refused naming the part, platform and limit."
        ),
      postTypeOverrides: POST_TYPE_OVERRIDES_SCHEMA,
      platformSpecific: SCHEDULE_PLATFORM_SPECIFIC_SCHEMA
        .describe(
          "Optional per-platform options for every generated post, keyed by platform, in the same shape as create_post's platformSpecific (e.g. { \"pinterest\": { \"title\": \"...\", \"boardId\": \"...\" } }), including the first comment: _firstComment (text) at the top level for every network, or inside a platform key for that network only. Replayed on every run, so an invalid value is refused here rather than failing each occurrence."
        ),
      isActive: z
        .boolean()
        .optional()
        .describe("Whether the schedule starts active. Defaults to true."),
      ...SCHEDULE_REPLAYED_OPTIONS,
      requireApproval: z
        .boolean()
        .optional()
        .describe(
          "Hold every occurrence this schedule generates for team approval — each generated post lands with approvalStatus 'pending' and does not publish until an approver releases it via approve_post. Defaults to false. Forced to true for API keys whose role cannot publish (contributors), regardless of what is sent here and on every update, so reporting it as off would be wrong."
        ),
    },
  },
  async ({ name, channelIds, frequency, timeOfDay, dayOfWeek, dayOfMonth, contentTemplate, platformContent, labelIds, mediaFileIds, platformMediaFileIds, postFormat, threadParts, postTypeOverrides, platformSpecific, timezone, isActive, requireApproval, ...rest }) => {
    const body: Record<string, unknown> = {
      name,
      channelIds,
      frequency,
      timeOfDay,
    };
    if (dayOfWeek !== undefined) body.dayOfWeek = dayOfWeek;
    if (dayOfMonth !== undefined) body.dayOfMonth = dayOfMonth;
    if (contentTemplate !== undefined) body.contentTemplate = contentTemplate;
    if (platformContent !== undefined) body.platformContent = platformContent;
    if (labelIds !== undefined) body.labelIds = labelIds;
    if (mediaFileIds !== undefined) body.mediaFileIds = mediaFileIds;
    if (platformMediaFileIds !== undefined) body.platformMediaFileIds = platformMediaFileIds;
    if (postFormat !== undefined) body.postFormat = postFormat;
    if (threadParts !== undefined) body.threadParts = threadParts;
    if (postTypeOverrides !== undefined) body.postTypeOverrides = postTypeOverrides;
    if (platformSpecific !== undefined) body.platformSpecific = platformSpecific;
    if (timezone) body.timezone = timezone;
    if (isActive !== undefined) body.isActive = isActive;
    if (requireApproval !== undefined) body.requireApproval = requireApproval;
    for (const key of SCHEDULE_REPLAYED_KEYS) if (rest[key] !== undefined) body[key] = rest[key];
    const res = await api("POST", "/api/schedules", body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: update_schedule
// ---------------------------------------------------------------------------

server.registerTool(
  "update_schedule",
  {
    description: "Update an existing recurring schedule. Can change name, content template, per-platform captions, labels, frequency/timing, timezone, media, thread parts, per-platform post types and options, or active status. The next run time is recomputed by the server when timing changes.",
    inputSchema: {
      scheduleId: z.number().describe("The schedule ID to update."),
      name: z.string().optional().describe("New schedule name."),
      contentTemplate: z.string().optional().describe("New post content template."),
      platformContent: SCHEDULE_PLATFORM_CONTENT_SCHEMA.describe(
        "Optional. A platform's own caption for every post the schedule creates. Replaces the stored object (not merged), so send every caption to keep; {} removes them all; omit to keep them. A platform that is not listed gets contentTemplate. Lengths are checked when the post publishes."
      ),
      labelIds: z
        .array(z.number())
        .optional()
        .describe("Optional. Post label IDs (list_labels) for every post the schedule creates. Replaces the stored list; [] removes every label; omit to keep it. An ID that is not a post label of this organization is refused with 403."),
      frequency: z
        .enum(["daily", "weekly", "biweekly", "monthly"])
        .optional()
        .describe("New frequency."),
      timeOfDay: z.string().optional().describe('New time of day, 24h "HH:MM".'),
      dayOfWeek: z
        .number()
        .min(0)
        .max(6)
        .optional()
        .describe("New day of week (0=Sunday..6=Saturday) for weekly/biweekly."),
      dayOfMonth: z
        .number()
        .min(1)
        .max(31)
        .optional()
        .describe("New day of month (1-31) for monthly."),
      mediaFileIds: z
        .array(z.number())
        .optional()
        .describe("Replace the media file IDs used for generated posts."),
      platformMediaFileIds: PLATFORM_MEDIA_FILE_IDS_SCHEMA.describe(
        'Optional. Which of mediaFileIds each platform gets on every run, keyed by platform, e.g. { "x": [12] }. A platform that is not listed gets all of them; an empty list posts it without media; every id must also be in the schedule\'s mediaFileIds. Sending it replaces the stored choice. When it is omitted but mediaFileIds changes, files no longer attached are dropped from each list, and a platform left with none of the files it named goes back to all of them.'
      ),
      timezone: z.string().optional().describe("New IANA timezone."),
      postFormat: z
        .enum(["post", "thread"])
        .optional()
        .describe("Optional. 'thread' to turn the schedule into a multi-part thread (needs threadParts, in this call or already stored), 'post' for a single post."),
      threadParts: z
        .array(
          z.object({
            content: z.string().describe("Thread part content."),
            mediaFileIds: z.array(z.number()).optional().describe("Media files for this thread part."),
          })
        )
        .optional()
        .describe(
          "Optional. Replace the thread parts (at least 2 for a thread). Every part is measured against the character limit of every platform the schedule posts to; an over-long part is refused naming the part, platform and limit."
        ),
      postTypeOverrides: POST_TYPE_OVERRIDES_SCHEMA,
      platformSpecific: SCHEDULE_PLATFORM_SPECIFIC_SCHEMA
        .describe(
          "Optional per-platform options for every generated post, keyed by platform, in the same shape as create_post's platformSpecific (e.g. { \"pinterest\": { \"title\": \"...\", \"boardId\": \"...\" } }), including the first comment: _firstComment (text) at the top level for every network, or inside a platform key for that network only. Replayed on every run, so an invalid value is refused here rather than failing each occurrence."
        ),
      isActive: z
        .boolean()
        .optional()
        .describe("Enable or disable the schedule."),
      ...SCHEDULE_REPLAYED_OPTIONS,
      requireApproval: z
        .boolean()
        .optional()
        .describe(
          "Hold every future occurrence this schedule generates for team approval — each generated post lands with approvalStatus 'pending' and does not publish until an approver releases it via approve_post. Defaults to false. Forced to true for API keys whose role cannot publish (contributors), regardless of what is sent here and on every update, so reporting it as off would be wrong."
        ),
    },
  },
  async ({ scheduleId, name, contentTemplate, platformContent, labelIds, frequency, timeOfDay, dayOfWeek, dayOfMonth, mediaFileIds, platformMediaFileIds, postFormat, threadParts, postTypeOverrides, platformSpecific, timezone, isActive, requireApproval, ...rest }) => {
    const body: Record<string, unknown> = {};
    if (name !== undefined) body.name = name;
    if (contentTemplate !== undefined) body.contentTemplate = contentTemplate;
    if (platformContent !== undefined) body.platformContent = platformContent;
    if (labelIds !== undefined) body.labelIds = labelIds;
    if (frequency !== undefined) body.frequency = frequency;
    if (timeOfDay !== undefined) body.timeOfDay = timeOfDay;
    if (dayOfWeek !== undefined) body.dayOfWeek = dayOfWeek;
    if (dayOfMonth !== undefined) body.dayOfMonth = dayOfMonth;
    if (mediaFileIds !== undefined) body.mediaFileIds = mediaFileIds;
    if (platformMediaFileIds !== undefined) body.platformMediaFileIds = platformMediaFileIds;
    if (postFormat !== undefined) body.postFormat = postFormat;
    if (threadParts !== undefined) body.threadParts = threadParts;
    if (postTypeOverrides !== undefined) body.postTypeOverrides = postTypeOverrides;
    if (platformSpecific !== undefined) body.platformSpecific = platformSpecific;
    if (timezone !== undefined) body.timezone = timezone;
    if (isActive !== undefined) body.isActive = isActive;
    if (requireApproval !== undefined) body.requireApproval = requireApproval;
    for (const key of SCHEDULE_REPLAYED_KEYS) if (rest[key] !== undefined) body[key] = rest[key];
    const res = await api("PUT", `/api/schedules/${scheduleId}`, body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: delete_schedule
// ---------------------------------------------------------------------------

server.registerTool(
  "delete_schedule",
  {
    description: "Delete a recurring schedule by ID. Stops all future posts from this schedule.",
    inputSchema: {
      scheduleId: z.number().describe("The schedule ID to delete."),
    },
  },
  async ({ scheduleId }) => {
    const res = await api("DELETE", `/api/schedules/${scheduleId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: list_channel_sets
// ---------------------------------------------------------------------------

server.registerTool(
  "list_channel_sets",
  {
    description: "List saved channel sets — named channel groupings for one-click multi-channel targeting. Returns id, name, and channelIds for each set, ordered by name.",
    inputSchema: {},
  },
  async () => {
    const res = await api("GET", "/api/channel-sets");
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: create_channel_set
// ---------------------------------------------------------------------------

server.registerTool(
  "create_channel_set",
  {
    description: "Create a channel set — a saved channel grouping for one-click multi-channel targeting. Names are unique per organization (a duplicate fails with a 409, code DUPLICATE_NAME); an organization can have up to 50 sets.",
    inputSchema: {
      name: z.string().max(100).describe("Set name (max 100 chars, unique per organization)."),
      channelIds: z
        .array(z.number())
        .min(1)
        .describe("IDs of channels in your organization (at least 1)."),
    },
  },
  async ({ name, channelIds }) => {
    const res = await api("POST", "/api/channel-sets", { name, channelIds });
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: update_channel_set
// ---------------------------------------------------------------------------

server.registerTool(
  "update_channel_set",
  {
    description: "Update a channel set's name and/or channels (partial update — at least one field is required). A name that collides with another set fails with a 409, code DUPLICATE_NAME.",
    inputSchema: {
      setId: z.number().describe("The channel set ID to update."),
      name: z.string().max(100).optional().describe("New set name (max 100 chars, unique per organization)."),
      channelIds: z
        .array(z.number())
        .min(1)
        .optional()
        .describe("Replacement channel IDs (at least 1)."),
    },
  },
  async ({ setId, name, channelIds }) => {
    const body: Record<string, unknown> = {};
    if (name !== undefined) body.name = name;
    if (channelIds !== undefined) body.channelIds = channelIds;
    const res = await api("PUT", `/api/channel-sets/${setId}`, body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: delete_channel_set
// ---------------------------------------------------------------------------

server.registerTool(
  "delete_channel_set",
  {
    description: "Delete a channel set by ID. Does not affect the channels themselves.",
    inputSchema: {
      setId: z.number().describe("The channel set ID to delete."),
    },
  },
  async ({ setId }) => {
    const res = await api("DELETE", `/api/channel-sets/${setId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: list_rss_feeds
// ---------------------------------------------------------------------------

server.registerTool(
  "list_rss_feeds",
  {
    description: "List RSS autopost feeds — RSS/Atom feeds, checked on a schedule set by the plan (every 60 minutes on Free and Lifetime, 30 on Pro, 15 on Business and Agency), whose new items automatically become posts. Returns name, feedUrl, channelIds, mode, fieldMapping (how items are rendered into posts; null = default), enabled, lastCheckedAt, and lastError for each feed.",
    inputSchema: {},
  },
  async () => {
    const res = await api("GET", "/api/rss-feeds");
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: create_rss_feed
// ---------------------------------------------------------------------------

// How an RSS item becomes post content (rss_feeds.fieldMapping). Omitted/null
// = the built-in default: template "{title}\n\n{link}", no media, stripHtml
// true, smart truncation.
const rssFieldMappingSchema = z
  .object({
    template: z
      .string()
      .max(2000)
      .describe(
        'Caption template (default "{title}\\n\\n{link}"). Standard tokens: {title} {link} {description} {content} {author} {categories} {feedName}. Any extra leaf field on the feed item also works as {fieldName} (lowercased localName). A line whose tokens all render empty is dropped.'
      ),
    mediaField: z
      .enum(["none", "image", "video", "auto"])
      .optional()
      .describe(
        "Which item enclosure to import and attach: none (default), image, video, or auto (video if present, else image). The file is re-hosted to the media library."
      ),
    articleImage: z
      .enum(["when_needed", "always", "never"])
      .optional()
      .describe(
        "Where to get a picture when the item has no usable enclosure. when_needed (default) takes one from the article the item links to, but only when a channel on the feed is on a platform that cannot publish without an image; always takes one whenever the item has none; never leaves those items without media. Candidates in order: the article's share image, a picture embedded in the item, then the largest pictures on the page; the first that imports cleanly and measures at least 200x200 wins, at most four are tried. Post-level like mediaField, so the picture reaches every channel of the feed. Image-required channels (Instagram, Pinterest, Snapchat) are skipped only when this finds nothing too; the video-only platforms (TikTok, YouTube) are always skipped for items with no video."
      ),
    stripHtml: z
      .boolean()
      .optional()
      .describe("Strip HTML tags/entities from item text. Default true."),
    truncate: z
      .enum(["smart", "hard", "skip"])
      .optional()
      .describe(
        "When rendered text exceeds the platform char limit: smart (default) trims at a word boundary keeping a trailing link line; hard cuts at the limit; skip drops that channel for the item."
      ),
    hashtags: z.string().max(500).optional().describe("Appended after the rendered template."),
    channelOverrides: z
      .record(
        z.string(),
        z.object({
          template: z.string().max(2000).optional(),
          hashtags: z.string().max(500).optional(),
          stripHtml: z.boolean().optional(),
          truncate: z.enum(["smart", "hard", "skip"]).optional(),
        })
      )
      .optional()
      .describe(
        "Per-channel text overrides keyed by channel id (as a string). Media selection cannot be overridden per channel; channels on the same platform share one rendered text."
      ),
  })
  .describe("Field mapping controlling how each feed item becomes a post.");

server.registerTool(
  "create_rss_feed",
  {
    description: "Add an RSS autopost feed. The feed is checked on a schedule set by the plan (every 60 minutes on Free and Lifetime, 30 on Pro, 15 on Business and Agency) and new items become posts on the chosen channels. The server validates that feedUrl is a reachable public RSS 2.0 or Atom feed. The number of feeds is capped by plan (Free 1, Lifetime 3, Pro 10, Business 50, Agency 125); one more is refused with 403 QUOTA_EXCEEDED. mode 'publish' needs a paid plan or Lifetime (403 FEATURE_DISABLED on Free).",
    inputSchema: {
      name: z.string().max(100).describe("Feed name (max 100 chars)."),
      feedUrl: z.string().describe("Public RSS 2.0 or Atom feed URL."),
      channelIds: z
        .array(z.number())
        .min(1)
        .describe("IDs of channels new items are posted to (at least 1)."),
      mode: z
        .enum(["draft", "publish"])
        .optional()
        .describe(
          "draft = new items become draft posts for review (the default); publish = auto-published."
        ),
      fieldMapping: rssFieldMappingSchema.optional(),
      requireApproval: z
        .boolean()
        .optional()
        .describe(
          "Hold items auto-published from this feed for team approval — each generated post lands with approvalStatus 'pending' and waits for approve_post. Only meaningful when mode is 'publish' (draft items never publish on their own, and a feed force-demoted to draft by the plan gate stays ungated). Defaults to false. Forced to true for API keys whose role cannot publish (contributors), regardless of what is sent here and on every update, so reporting it as off would be wrong."
        ),
    },
  },
  async ({ name, feedUrl, channelIds, mode, fieldMapping, requireApproval }) => {
    const body: Record<string, unknown> = { name, feedUrl, channelIds };
    if (mode !== undefined) body.mode = mode;
    if (fieldMapping !== undefined) body.fieldMapping = fieldMapping;
    if (requireApproval !== undefined) body.requireApproval = requireApproval;
    const res = await api("POST", "/api/rss-feeds", body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: update_rss_feed
// ---------------------------------------------------------------------------

server.registerTool(
  "update_rss_feed",
  {
    description: "Update an RSS autopost feed (partial update). Note: changing feedUrl re-baselines the feed — its check state resets and only items published after the change are posted, so the new feed's backlog is not flooded.",
    inputSchema: {
      feedId: z.number().describe("The RSS feed ID to update."),
      name: z.string().max(100).optional().describe("New feed name."),
      feedUrl: z
        .string()
        .optional()
        .describe(
          "New feed URL. Changing it re-baselines the feed (only items newer than the change are posted)."
        ),
      channelIds: z
        .array(z.number())
        .min(1)
        .optional()
        .describe("Replacement channel IDs (at least 1)."),
      mode: z
        .enum(["draft", "publish"])
        .optional()
        .describe("draft = new items become drafts for review; publish = auto-published."),
      fieldMapping: rssFieldMappingSchema
        .nullable()
        .optional()
        .describe("New field mapping; pass null to clear back to the built-in default."),
      enabled: z.boolean().optional().describe("Enable or disable polling of this feed."),
      requireApproval: z
        .boolean()
        .optional()
        .describe(
          "Hold items auto-published from this feed for team approval — each generated post lands with approvalStatus 'pending' and waits for approve_post. Only meaningful when mode is 'publish' (draft items never publish on their own, and a feed force-demoted to draft by the plan gate stays ungated). Defaults to false. Forced to true for API keys whose role cannot publish (contributors), regardless of what is sent here and on every update, so reporting it as off would be wrong."
        ),
    },
  },
  async ({ feedId, name, feedUrl, channelIds, mode, fieldMapping, enabled, requireApproval }) => {
    const body: Record<string, unknown> = {};
    if (name !== undefined) body.name = name;
    if (feedUrl !== undefined) body.feedUrl = feedUrl;
    if (channelIds !== undefined) body.channelIds = channelIds;
    if (mode !== undefined) body.mode = mode;
    if (fieldMapping !== undefined) body.fieldMapping = fieldMapping;
    if (enabled !== undefined) body.enabled = enabled;
    if (requireApproval !== undefined) body.requireApproval = requireApproval;
    const res = await api("PUT", `/api/rss-feeds/${feedId}`, body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tool: delete_rss_feed
// ---------------------------------------------------------------------------

server.registerTool(
  "delete_rss_feed",
  {
    description: "Delete an RSS autopost feed by ID. Stops polling; already-created posts are kept.",
    inputSchema: {
      feedId: z.number().describe("The RSS feed ID to delete."),
    },
  },
  async ({ feedId }) => {
    const res = await api("DELETE", `/api/rss-feeds/${feedId}`);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// Tools: media multipart upload (chunked direct-to-storage, videos up to 1GB)
//
// Three-step flow complementing create_media_upload/finalize_media_upload
// (which are single-PUT): create returns one presigned PUT URL per fixed 10MB
// part; the caller PUTs each slice and collects the ETag response header of
// every part (a failed part can be retried alone — a network drop never
// restarts the whole file); complete assembles + verifies and records the
// media file; abort cancels and frees stored parts.
// ---------------------------------------------------------------------------

server.registerTool(
  "create_multipart_upload",
  {
    description: "Start a chunked (multipart) direct-to-storage upload for large media — videos up to 1GB, images up to 100MB. Returns r2Key, uploadId, the fixed partSize (10485760 bytes = 10MB), and one PUT URL per part (valid 3600s). PUT each 10MB slice to its URL, collect each response's ETag header, then call complete_multipart_upload. For ordinary files prefer upload_media.",
    inputSchema: {
      contentType: z
        .string()
        .describe("File MIME type, e.g. video/mp4 or image/png."),
      sizeBytes: z
        .number()
        .describe("Exact file size in bytes. Videos up to 1GB; images up to 100MB."),
    },
  },
  async ({ contentType, sizeBytes }) => {
    const res = await api("POST", "/api/media/multipart/create", {
      contentType,
      sizeBytes,
    });
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "complete_multipart_upload",
  {
    description: "Complete a chunked upload: the server assembles the uploaded parts, verifies the stored object (existence, size, magic bytes, storage quota) and records the media file — same verification and response shape as finalize_media_upload. A failed assembly automatically aborts the upload.",
    inputSchema: {
      r2Key: z.string().describe("The r2Key returned by create_multipart_upload."),
      uploadId: z.string().describe("The uploadId returned by create_multipart_upload."),
      parts: z
        .array(
          z.object({
            partNumber: z.number().min(1).describe("1-based part number."),
            etag: z.string().describe("ETag response header from the part PUT."),
          })
        )
        .min(1)
        .describe("Every uploaded part with its ETag."),
      fileName: z.string().describe("Original file name."),
      mimeType: z.string().describe("File MIME type."),
      sizeBytes: z.number().describe("File size in bytes."),
      width: z.number().optional().describe("Pixel width (images/video)."),
      height: z.number().optional().describe("Pixel height (images/video)."),
      duration: z.number().optional().describe("Duration in seconds (video)."),
    },
  },
  async ({ r2Key, uploadId, parts, fileName, mimeType, sizeBytes, width, height, duration }) => {
    const body: Record<string, unknown> = {
      r2Key,
      uploadId,
      parts,
      fileName,
      mimeType,
      sizeBytes,
    };
    if (width !== undefined) body.width = width;
    if (height !== undefined) body.height = height;
    if (duration !== undefined) body.duration = duration;
    const res = await api("POST", "/api/media/multipart/complete", body);
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

server.registerTool(
  "abort_multipart_upload",
  {
    description: "Abort an in-progress chunked upload and permanently free its stored parts. Use only when the upload should be cancelled; do not use this after all parts have been uploaded if you intend to complete the upload. This action cannot be undone.",
    inputSchema: {
      r2Key: z.string().describe("The r2Key returned by create_multipart_upload."),
      uploadId: z.string().describe("The uploadId returned by create_multipart_upload."),
    },
  },
  async ({ r2Key, uploadId }) => {
    const res = await api("POST", "/api/media/multipart/abort", { r2Key, uploadId });
    return { content: [{ type: "text" as const, text: formatResponse(res) }] };
  }
);

// ---------------------------------------------------------------------------
// MCP Apps: interactive widgets
//
// Each widget is a self-contained View bundled under src/ui/<widget>/ (see
// vite.config.ts) and inlined into WIDGET_HTML. registerWidget wires up the
// pair: an app-tool that fetches data and returns it as structuredContent, plus
// the ui://bulkpublish/<widget> resource that serves the View. The View calls
// existing tools (e.g. create_post) back through the host bridge, so the
// sandboxed iframe never holds credentials. Hosts without MCP Apps support just
// receive the text summary, so nothing breaks.
// ---------------------------------------------------------------------------

// ChatGPT extension metadata (openai/ui). Everything here lives under
// `openai/*` keys, which Claude ignores; `npm run check:parity` fails if any
// of it leaks into the surface Claude reads.
//   entrypoints — "global" adds the panel to ChatGPT's sidebar (full screen),
//     "thread" lets the user open it beside a conversation. The tool is called
//     with {} when opened this way, so it must have no required inputs.
//   displayMode — the mode ChatGPT should render the panel in first when the
//     model opens it. ChatGPT supports inline and fullscreen only.
// ChatGPT's app domain for the panels. OpenAI's reference types it as an
// origin (scheme + host), and its submission scan rejects a bare hostname.
// The host is the one this server has always sent, so only the scheme is new.
// The env override exists so the value can be put back without a release.
const OPENAI_WIDGET_DOMAIN =
  process.env.OPENAI_WIDGET_DOMAIN || "https://bulkpublish.com";

type OpenAiWidgetOptions = {
  entrypoints?: Array<{ type: "global" | "thread" }>;
  displayMode?: "inline" | "fullscreen";
  // A panel that should become openable without a conversation (Claude's
  // Artifacts page, ChatGPT's sidebar) once EXTRA_GLOBAL_ENTRYPOINTS is on.
  // Both hosts read the same openai/ui.entrypoints key, so this cannot be
  // switched on for one alone. The tool must work when called with {}.
  globalWhenEnabled?: boolean;
};

// Off by default: posts stays the only panel with a global entry point, which
// is what the ChatGPT listing was approved with. OpenAI's docs do not say how
// ChatGPT shows several global tools, so turn this on only after trying it
// there in developer mode.
const EXTRA_GLOBAL_ENTRYPOINTS = /^(1|on|true)$/i.test(process.env.EXTRA_GLOBAL_ENTRYPOINTS ?? "");

function registerWidget(config: {
  tool: string;
  widget: string;
  title: string;
  description: string;
  inputSchema: Record<string, z.ZodTypeAny>;
  outputSchema?: Record<string, z.ZodTypeAny>;
  // ChatGPT-only texts (openai/* keys, which Claude ignores):
  //   widgetDescription: what the panel shows, given to the model when it
  //     loads so the assistant does not narrate it again.
  //   invoking / invoked: status line while the tool runs and once it has
  //     finished. OpenAI caps each at 64 characters.
  widgetDescription: string;
  invoking: string;
  invoked: string;
  openai?: OpenAiWidgetOptions;
  load: (
    args: Record<string, any>
  ) => Promise<{ text: string; data: Record<string, unknown> }>;
}): void {
  if (!serves(config.tool)) return; // resource + tool both stay out
  const uri = `ui://bulkpublish/${config.widget}`;
  // Widgets render in a sandboxed iframe with no same-origin server, and the
  // host blocks any origin we don't declare. The composer + view_media show
  // media thumbnails served from R2's public CDN (images.bulkpublish.com) and
  // any legacy app-served media, so allow those as static-resource origins
  // (maps to CSP img-src). All JS/CSS is inlined, so nothing else is external.
  // CSP for the sandbox iframe — read by both Claude (under _meta.ui.csp) and
  // ChatGPT (under _meta["openai/widgetCSP"]). Image thumbnails come from R2's
  // public CDN; the composer PUTs presigned uploads directly to R2.
  const csp = {
    resourceDomains: [
      "https://images.bulkpublish.com",
      "https://app.bulkpublish.com",
    ],
    connectDomains: [R2_UPLOAD_ORIGIN],
  };
  // _meta.ui.domain is Claude's slot — it must be a "<hash>.claudemcpcontent.com"
  // subdomain that Claude assigns, so we MUST NOT set it ourselves (the validator
  // rejects any other value, including a bare app hostname). ChatGPT's app domain
  // lives under the OpenAI-namespaced key "openai/widgetDomain" — Claude ignores
  // namespaced keys, ChatGPT ignores plain `ui.*`, so the two clients don't
  // collide.
  // ChatGPT's compatibility key takes the SAME domain lists under snake_case
  // field names (connect_domains / resource_domains); the MCP Apps standard
  // `ui.csp` takes camelCase. Handing ChatGPT the camelCase object leaves it
  // with no recognized list, and directory tool-scanning rejects it with
  // "openai/widgetCSP must contain at least one CSP or redirect domain list".
  // Derive it from `csp` so the two can never drift apart.
  const openaiCsp = {
    connect_domains: csp.connectDomains,
    resource_domains: csp.resourceDomains,
  };
  const displayMode = config.openai?.displayMode;
  const meta = {
    ui: { csp },
    "openai/widgetDomain": OPENAI_WIDGET_DOMAIN,
    "openai/widgetDescription": config.widgetDescription,
    "openai/widgetCSP": openaiCsp,
    ...(displayMode && {
      "openai/ui": {
        preferredDisplayMode: displayMode,
        availableDisplayModes: ["inline", "fullscreen"],
      },
    }),
  };
  const entrypoints: Array<{ type: "global" | "thread" }> = [
    ...(config.openai?.entrypoints ?? []),
    ...(EXTRA_GLOBAL_ENTRYPOINTS &&
    config.openai?.globalWhenEnabled &&
    !config.openai.entrypoints?.some((e) => e.type === "global")
      ? [{ type: "global" as const }]
      : []),
  ];
  // Claude reads its display preference from _meta.ui on the content item
  // returned by resources/read (not on the resources/list entry): "fullscreen"
  // asks it to open the panel beside the conversation without a click. It is
  // Claude's own extension, not in the SDK's types. It is set only where the
  // panel already prefers fullscreen in ChatGPT, so both hosts get the same
  // intent, and a host that does not know the key ignores it.
  const contentMeta =
    displayMode === "fullscreen"
      ? { ...meta, ui: { ...meta.ui, preferredDisplayMode: "fullscreen" } }
      : meta;
  registerAppResource(
    server,
    config.title,
    uri,
    { description: config.widgetDescription, mimeType: RESOURCE_MIME_TYPE, _meta: meta },
    async () => ({
      contents: [
        {
          uri,
          mimeType: RESOURCE_MIME_TYPE,
          text: WIDGET_HTML[config.widget] ?? "",
          _meta: contentMeta,
        },
      ],
    })
  );
  registerAppTool(
    server,
    config.tool,
    {
      title: config.title,
      description: config.description,
      inputSchema: config.inputSchema,
      outputSchema: config.outputSchema,
      _meta: {
        ui: { resourceUri: uri },
        "openai/toolInvocation/invoking": config.invoking,
        "openai/toolInvocation/invoked": config.invoked,
        ...(entrypoints.length && { "openai/ui": { entrypoints } }),
      },
    },
    async (args) => {
      const { text, data } = await config.load(args as Record<string, any>);
      return {
        content: [{ type: "text" as const, text }],
        structuredContent: data,
      };
    }
  );
}

// Defensive shape helpers — the BulkPublish API responses vary, so widgets read
// loosely and we refine the contracts after a live test.
function asArray(data: unknown, ...keys: string[]): unknown[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") {
    for (const k of keys) {
      const v = (data as Record<string, unknown>)[k];
      if (Array.isArray(v)) return v;
    }
  }
  return [];
}
function asObject(data: unknown): Record<string, unknown> {
  return data && typeof data === "object" && !Array.isArray(data)
    ? (data as Record<string, unknown>)
    : { value: data };
}

// Lenient field builders for widget output schemas (the structuredContent shape).
// Everything is optional + nullable, numeric fields accept string-encoded values,
// and item objects pass through extras — so the schema documents the shape for
// the host (ChatGPT/Claude) without ever rejecting real, varied API output.
const oStr = () => z.string().nullish();
const oNum = () => z.union([z.number(), z.string()]).nullish();
const oItem = (shape: Record<string, z.ZodTypeAny>) =>
  z.object(shape).passthrough();

// Described once, used by the panels that list the same things.
const W_CHANNEL = {
  channelId: oNum().describe("The channel's ID. This is the channelId that create_post takes."),
  platform: oStr().describe("The network, e.g. instagram or linkedin."),
  accountName: oStr().describe("The connected account's name or handle."),
};
const W_MEDIA = {
  id: oNum().describe("The file's ID. This is what mediaFileIds takes."),
  url: oStr().describe("Address of a still of the file, for showing it."),
  filename: oStr().describe("The file's name."),
  mimeType: oStr().describe("The file's type, e.g. image/jpeg or video/mp4."),
};

// --- compose_post → composer ---
registerWidget({
  tool: "compose_post",
  widget: "composer",
  widgetDescription: "A post composer: pick connected channels, write the text, attach media, then save a draft, schedule it or publish it now.",
  invoking: "Opening the composer",
  invoked: "Composer ready",
  title: "Compose a post",
  description:
    "Open an interactive composer to draft, schedule or publish a social media post. " +
    "Shows the user's connected channels to pick from and pre-fills any provided text. " +
    "The user finishes in the UI; on submit it creates the post via create_post.",
  openai: { entrypoints: [{ type: "thread" }], displayMode: "inline" },
  inputSchema: {
    content: z
      .string()
      .optional()
      .describe("Optional initial text to pre-fill the composer with."),
  },
  outputSchema: {
    channels: z
      .array(oItem(W_CHANNEL))
      .nullish()
      .describe("The active connected accounts offered in the composer."),
    media: z
      .array(oItem(W_MEDIA))
      .nullish()
      .describe("Recent media files offered for attaching."),
  },
  load: async ({ content }) => {
    const [chRes, mdRes] = await Promise.all([
      api("GET", "/api/channels?active=true"),
      api("GET", "/api/media?limit=12"),
    ]);
    const channels = asArray(chRes.data, "channels", "data").map((c) => {
      const o = c as Record<string, unknown>;
      return {
        channelId: o.channelId ?? o.id,
        platform: o.platform,
        accountName: o.accountName ?? o.name ?? o.username,
      };
    });
    const media = asArray(mdRes.data, "files", "media", "data", "items").map(
      (m) => {
        const o = m as Record<string, any>;
        return {
          id: o.id,
          url: o.previewUrl ?? o.thumbnailUrl ?? o.originalUrl ?? o.url,
          filename: o.fileName ?? o.filename ?? o.name,
          mimeType: o.mimeType ?? o.type,
        };
      },
    );
    return {
      text: chRes.ok
        ? `Opening the composer${content ? " with your draft" : ""} — ${channels.length} channel(s), ${media.length} media file(s) available.`
        : formatResponse(chRes),
      data: { channels, media },
    };
  },
});

// --- view_analytics → analytics ---
registerWidget({
  tool: "view_analytics",
  widget: "analytics",
  widgetDescription: "An analytics dashboard for the chosen dates: post totals, status breakdown, per-platform counts and posts per day.",
  invoking: "Loading analytics",
  invoked: "Analytics ready",
  title: "Analytics dashboard",
  description:
    "Open an interactive analytics dashboard for a date range — totals, status " +
    "breakdown, per-platform stats, and daily post counts.",
  openai: { displayMode: "fullscreen", globalWhenEnabled: true },
  inputSchema: {
    from: z
      .string()
      .optional()
      .describe("Start date (ISO, e.g. 2025-01-01). Defaults to 30 days ago."),
    to: z.string().optional().describe("End date (ISO). Defaults to today."),
  },
  outputSchema: {
    from: oStr().describe("Start of the date range shown."),
    to: oStr().describe("End of the date range shown."),
    summary: oItem({
      totalPosts: oNum().describe("Posts in the date range."),
      published: oNum().describe("How many of them published."),
      scheduled: oNum().describe("Posts currently waiting to publish."),
      failed: oNum().describe("How many failed."),
      partial: oNum().describe("How many published to only some destinations."),
      byPlatform: z
        .array(oItem({
          platform: oStr().describe("The network."),
          count: oNum().describe("Destinations on this network in the range."),
          published: oNum().describe("How many of them published."),
          failed: oNum().describe("How many of them failed."),
        }))
        .nullish()
        .describe("One entry per network with its counts."),
      daily: z.array(z.unknown()).nullish().describe("Posts that went out per day: { date, count, platforms }."),
    }).nullish().describe("Post totals for the range, by status, by platform and by day."),
  },
  load: async ({ from, to }) => {
    const end = to || new Date().toISOString().slice(0, 10);
    const start =
      from || new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    const res = await api(
      "GET",
      `/api/analytics/summary?from=${start}&to=${end}`
    );
    // Normalize: API returns byPlatform as an object map and daily counts as
    // `byDay`; the View expects a byPlatform array and a `daily` array.
    const s = asObject(res.data);
    const bp = s.byPlatform;
    const byPlatform =
      bp && typeof bp === "object" && !Array.isArray(bp)
        ? Object.entries(bp as Record<string, any>).map(([platform, v]) => ({
            platform,
            count: v?.total ?? v?.count ?? 0,
            published: v?.published ?? 0,
            failed: v?.failed ?? 0,
          }))
        : asArray(bp);
    const daily = asArray(s.byDay).length ? asArray(s.byDay) : asArray(s.daily);
    return {
      text: res.ok ? `Analytics for ${start} → ${end}.` : formatResponse(res),
      data: {
        from: start,
        to: end,
        summary: {
          totalPosts: s.totalPosts ?? s.total,
          published: s.published,
          scheduled: s.scheduled,
          failed: s.failed,
          partial: s.partial,
          byPlatform,
          daily,
        },
      },
    };
  },
});

// --- view_posts → posts ---
registerWidget({
  tool: "view_posts",
  widget: "posts",
  widgetDescription: "A list of the user's posts with status, schedule and channels, with buttons to publish now, retry, schedule or delete a post, depending on its status.",
  invoking: "Loading posts",
  invoked: "Posts ready",
  title: "Posts",
  description:
    "Open an interactive list of posts with their status, schedule, and channels. " +
    "Optionally filter by status.",
  openai: { entrypoints: [{ type: "global" }, { type: "thread" }], displayMode: "inline" },
  inputSchema: {
    status: z
      .enum([
        "draft",
        "scheduled",
        "publishing",
        "published",
        "failed",
        "partial",
      ])
      .optional()
      .describe("Filter by post status."),
    limit: z.number().optional().describe("Max posts to show (default 20)."),
  },
  outputSchema: {
    posts: z
      .array(
        oItem({
          id: oNum().describe("The post's ID, used by get_post, update_post, publish_post and delete_post."),
          content: oStr().describe("The post's main text."),
          status: oStr().describe("draft, scheduled, publishing, processing, published, partial or failed."),
          scheduledAt: oStr().describe("ISO 8601 time the post is scheduled for."),
          publishedAt: oStr().describe("ISO 8601 time the post was published."),
          createdAt: oStr().describe("ISO 8601 time the post was created."),
          platforms: z.array(z.string()).nullish().describe("The networks the post goes to."),
        })
      )
      .nullish()
      .describe("The posts shown, each with its status, times and platforms."),
    total: oNum().describe("Posts matching the filter."),
  },
  load: async ({ status, limit }) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    params.set("limit", String(limit ?? 20));
    const res = await api("GET", `/api/posts?${params}`);
    // Normalize: platforms live in postPlatforms[]; flatten to a platform list.
    const posts = asArray(res.data, "posts", "data", "items").map((p) => {
      const o = p as Record<string, any>;
      const platforms = Array.isArray(o.postPlatforms)
        ? o.postPlatforms.map((pp: any) => pp.platform).filter(Boolean)
        : Array.isArray(o.platforms)
          ? o.platforms
          : [];
      return {
        id: o.id,
        content: o.content,
        status: o.status,
        scheduledAt: o.scheduledAt,
        publishedAt: o.publishedAt,
        createdAt: o.createdAt,
        platforms,
      };
    });
    return {
      text: res.ok ? `Showing ${posts.length} post(s).` : formatResponse(res),
      data: { posts, total: asObject(res.data).total ?? posts.length },
    };
  },
});

// --- view_channels → channels ---
registerWidget({
  tool: "view_channels",
  widget: "channels",
  openai: { globalWhenEnabled: true },
  widgetDescription: "The user's connected social accounts with platform, account name and connection status.",
  invoking: "Loading channels",
  invoked: "Channels ready",
  title: "Channels",
  description:
    "Open an interactive view of connected social channels with platform, account, " +
    "and connection/token status. Returns the same list: channelId, platform, accountName, active and status.",
  inputSchema: {},
  outputSchema: {
    channels: z
      .array(
        oItem({
          ...W_CHANNEL,
          active: z.boolean().nullish().describe("false when the channel has been disconnected."),
          status: oStr().describe("Set only when the connection needs attention, e.g. needs reconnect."),
        })
      )
      .nullish()
      .describe("The connected accounts shown, each with its connection status."),
  },
  load: async () => {
    const res = await api("GET", "/api/channels");
    const channels = asArray(res.data, "channels", "data").map((c) => {
      const o = c as Record<string, any>;
      const tokenStatus = o.tokenStatus as string | undefined;
      return {
        channelId: o.channelId ?? o.id,
        platform: o.platform,
        accountName: o.accountName ?? o.name ?? o.username,
        active: o.isActive ?? o.active,
        status: o.needsReconnect
          ? "needs reconnect"
          : tokenStatus && tokenStatus !== "valid"
            ? tokenStatus.replace(/_/g, " ")
            : undefined,
      };
    });
    return {
      text: res.ok
        ? `${channels.length} connected channel(s).`
        : formatResponse(res),
      data: { channels },
    };
  },
});

// --- view_media → media ---
registerWidget({
  tool: "view_media",
  widget: "media",
  openai: { globalWhenEnabled: true },
  widgetDescription: "A gallery of the user's uploaded media files with thumbnails, file names and types.",
  invoking: "Loading media",
  invoked: "Media ready",
  title: "Media library",
  description:
    "Open an interactive gallery of uploaded media files with thumbnails and metadata.",
  inputSchema: {
    limit: z.number().optional().describe("Max items to show (default 30)."),
  },
  outputSchema: {
    media: z
      .array(
        oItem({
          ...W_MEDIA,
          width: oNum().describe("Width in pixels."),
          height: oNum().describe("Height in pixels."),
        })
      )
      .nullish()
      .describe("The media files shown."),
  },
  load: async ({ limit }) => {
    const res = await api("GET", `/api/media?limit=${limit ?? 30}`);
    // Normalize: array key is `files`; URLs are preview/thumbnail/original.
    const media = asArray(res.data, "files", "media", "data", "items").map(
      (m) => {
        const o = m as Record<string, any>;
        return {
          id: o.id,
          url: o.previewUrl ?? o.thumbnailUrl ?? o.originalUrl ?? o.url,
          filename: o.fileName ?? o.filename ?? o.name,
          mimeType: o.mimeType ?? o.type,
          width: o.width,
          height: o.height,
        };
      }
    );
    return {
      text: res.ok
        ? `Showing ${media.length} media file(s).`
        : formatResponse(res),
      data: { media },
    };
  },
});

// --- view_quota → quota ---
// Same HIDE_BILLING_TOOLS gate as get_quota_usage — this widget is the most
// explicit "you're on a paid SaaS" surface in the app (renders the plan name
// and progress bars against paid-tier limits), so it's the first to drop.
if (!HIDE_BILLING_TOOLS) {
  registerWidget({
    tool: "view_quota",
    widget: "quota",
    widgetDescription: "The account's current usage against its limits: posts, channels and media storage.",
    invoking: "Loading usage",
    invoked: "Usage ready",
    title: "Account usage",
    description:
      "Open an interactive view of current account usage — daily/monthly post " +
      "counts, channel counts, and media storage.",
    inputSchema: {},
    outputSchema: {
      // usage maps a label → { used, limit }, plus an optional "plan" string.
      usage: z
        .record(
          z.string(),
          z.union([z.string(), oItem({ used: oNum().describe("How much is in use."), limit: oNum().describe("The most allowed; null when there is no limit.") })])
        )
        .nullish()
        .describe("Usage against each limit, keyed by a readable name such as Channels or Posts / month."),
    },
    load: async () => {
      const res = await api("GET", "/api/quotas/usage");
      // Normalize: API returns parallel limits{} + usage{} maps with different
      // key names; pair them into { label: { used, limit } } for the View.
      const root = asObject(res.data);
      const limits = asObject(root.limits);
      const used = asObject(root.usage);
      const MB = 1048576;
      const rows: Array<[string, unknown, unknown]> = [
        ["Channels", used.channels, limits.channels],
        ["Posts / day", used.postsToday, limits.postsPerDay],
        ["Posts / month", used.postsThisMonth, limits.postsPerMonth],
        ["Pending scheduled", used.pendingScheduled, limits.maxPendingScheduled],
        ["Recurring schedules", used.recurringSchedules, limits.recurringSchedules],
        ["Media storage", Number(used.mediaStorageMB) * MB, Number(limits.mediaStorageMB) * MB],
        ["API keys", used.apiKeys, limits.apiKeys],
        ["Labels", used.labels, limits.maxLabels],
        ["Org members", used.orgMembers, limits.maxOrgMembers],
      ];
      const usage: Record<string, unknown> = {};
      if (root.plan) usage.plan = root.plan;
      for (const [label, u, l] of rows) {
        if (u === undefined && l === undefined) continue;
        usage[label] = { used: u ?? 0, limit: l ?? null };
      }
      return {
        text: res.ok
          ? `${used.channels ?? 0} channels, ${used.postsThisMonth ?? 0} posts this month.`
          : formatResponse(res),
        data: { usage },
      };
    },
  });
}

  // ---------------------------------------------------------------------------
  // Tools: media upload (presigned direct-to-R2). Paired helpers the composer
  // uses to upload a file the user picks — reserve a presigned URL, the browser
  // PUTs the bytes straight to R2, then finalize records the media file. This is
  // how the sandboxed composer uploads without holding credentials. For scripted
  // uploads, prefer upload_media (URL or local path).
  // ---------------------------------------------------------------------------

  server.registerTool(
    "create_media_upload",
    {
      description: "Reserve a one-time upload link for a direct browser upload (used by the composer UI). For scripted uploads use upload_media instead.",
      inputSchema: {
        contentType: z
          .string()
          .describe("File MIME type, e.g. image/png or video/mp4."),
        sizeBytes: z.number().describe("File size in bytes."),
      },
    },
    async ({ contentType, sizeBytes }) => {
      const res = await api("POST", "/api/media/presign", {
        contentType,
        sizeBytes,
      });
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "finalize_media_upload",
    {
      description: "Record an uploaded file as a media file after the browser PUT (pairs with create_media_upload; used by the composer UI). Returns the new media file, including the id to pass in mediaFileIds.",
      inputSchema: {
        r2Key: z.string().describe("The r2Key returned by create_media_upload."),
        fileName: z.string().describe("Original file name."),
        mimeType: z.string().describe("File MIME type."),
        sizeBytes: z.number().describe("File size in bytes."),
        width: z.number().optional().describe("Pixel width (images/video)."),
        height: z.number().optional().describe("Pixel height (images/video)."),
        duration: z.number().optional().describe("Duration in seconds (video)."),
      },
    },
    async ({ r2Key, fileName, mimeType, sizeBytes, width, height, duration }) => {
      const body: Record<string, unknown> = {
        r2Key,
        fileName,
        mimeType,
        sizeBytes,
      };
      if (width !== undefined) body.width = width;
      if (height !== undefined) body.height = height;
      if (duration !== undefined) body.duration = duration;
      const res = await api("POST", "/api/media/finalize", body);
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  // ---------------------------------------------------------------------------
  // Tools: Inbox and comments (the `inbox` and `full` profiles)
  // ---------------------------------------------------------------------------
  // Plan and rollout refusals come back from the API as a coded 403; the text
  // the caller sees is the API's message plus its hint (formatResponse).
  const INBOX_AVAILABILITY =
    " The Inbox is part of the Pro, Business and Agency plans; on other plans, or before it is available to the account, the call is refused with a message saying so.";
  const COMMENTS_AVAILABILITY =
    " Comment replies are on every plan except Free; on Free, or before they are available to the account, the call is refused with a message saying so.";
  // moderate_comment is gated by the same plan entitlement as replies
  // (commentsAccess → PLAN_LIMITS.commentReplies), but "Comment replies are…"
  // on a moderation tool reads as a claim about a different feature.
  const MODERATION_AVAILABILITY =
    " Replying to and moderating comments is on every plan except Free; on Free, or before it is available to the account, the call is refused with a message saying so.";
  const RECONNECT =
    " If the channel's connection has stopped working, the call is refused and the channel needs reconnecting from the Channels page.";

  server.registerTool(
    "list_conversations",
    {
      description: "List Inbox conversations: direct messages, reviews, comment threads and mentions across the connected channels, newest activity first. Each conversation has its platform, kind (dm, review, comment or mention), the other person, its labels, unread count, a preview of the last message, and canReply with replyNotice saying why a reply cannot be sent now. Mentions appear only from networks that deliver them on the workspace's plan. Search also matches the team's internal notes. Results are paged: pass nextCursor back as cursor for the next page." +
        INBOX_AVAILABILITY,
      inputSchema: {
        status: z.enum(["open", "archived", "snoozed"]).optional().describe("open (default), archived or snoozed."),
        kind: z.enum(["dm", "review", "comment", "mention"]).optional().describe("Only direct messages, reviews, comment threads, or mentions (posts by others that mention the account). Omit for all."),
        platforms: z.array(z.string()).optional().describe("Only these platforms, e.g. [\"instagram\", \"facebook\"]."),
        channelId: z.number().optional().describe("Only conversations on this connected account. Channel IDs come from list_channels."),
        assigned: z.string().optional().describe("me, unassigned, or a teammate's user id."),
        labelId: z.number().optional().describe("Only conversations carrying this Inbox label (list_labels with type inbox). Combined with labelIds, both must match."),
        labelIds: z.array(z.number()).optional().describe("Only conversations carrying ANY of these Inbox labels."),
        q: z.string().optional().describe("Search the person's name and handle, the message text and the team's internal notes (2 to 100 characters)."),
        cursor: z.string().optional().describe("nextCursor from the previous page."),
        limit: z.number().optional().describe("Page size, 1 to 100 (default 50)."),
      },
    },
    async ({ status, kind, platforms, channelId, assigned, labelId, labelIds, q, cursor, limit }) => {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      if (kind) params.set("kind", kind);
      if (platforms?.length) params.set("platforms", platforms.join(","));
      if (channelId !== undefined) params.set("channelId", String(channelId));
      if (assigned) params.set("assigned", assigned);
      if (labelId !== undefined) params.set("labelId", String(labelId));
      if (labelIds?.length) params.set("labelIds", labelIds.join(","));
      if (q) params.set("q", q);
      if (cursor) params.set("cursor", cursor);
      if (limit !== undefined) params.set("limit", String(limit));
      const qs = params.toString();
      const res = await api("GET", `/api/inbox/conversations${qs ? `?${qs}` : ""}`);
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "get_conversation",
    {
      description: "Get the messages of one Inbox conversation: the newest 500, oldest first, each with its direction (in from the other person, out sent by the workspace, note an internal note for the team that was never sent), text, attachments, time and author. Reading does not mark the conversation read." +
        INBOX_AVAILABILITY,
      inputSchema: {
        conversationId: z.number().describe("The conversation id from list_conversations."),
      },
    },
    async ({ conversationId }) => {
      const res = await api("GET", `/api/inbox/conversations/${conversationId}/messages`);
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "reply_to_conversation",
    {
      description: "Send a reply in an Inbox conversation. The message goes to the person on the platform right away, from the channel the conversation belongs to, and it cannot be unsent. In a mention, the reply answers the post that mentioned the account. Send text (up to 4,000 characters), up to 4 media library files, or both; reviews, comment threads and mentions take text only. A platform with a shorter limit of its own refuses a longer reply before sending, with a message naming the limit (Facebook Messenger 2,000 characters, Instagram messages 1,000, Instagram comments 2,200, Threads 500, Bluesky replies 300 and messages 1,000, TikTok 150, LinkedIn 1,250, Discord 2,000). To leave a note for the team instead, use add_conversation_note. Facebook Messenger and Instagram accept a reply only within 24 hours of the person's last message; after that the call is refused." +
        RECONNECT +
        INBOX_AVAILABILITY,
      inputSchema: {
        conversationId: z.number().describe("The conversation id from list_conversations."),
        text: z.string().max(4000).optional().describe("The reply text."),
        mediaIds: z.array(z.number()).max(4).optional().describe("Media library file ids to attach (direct messages only)."),
        replyToMessageId: z.number().optional().describe("Comment threads only: the id of the incoming message to answer. Defaults to the newest one from the other person."),
      },
    },
    async ({ conversationId, text, mediaIds, replyToMessageId }) => {
      if (!text && !mediaIds?.length) {
        return { content: [{ type: "text" as const, text: "Error: Provide text, mediaIds, or both." }] };
      }
      const body: Record<string, unknown> = {};
      if (text) body.text = text;
      if (mediaIds?.length) body.mediaIds = mediaIds;
      if (replyToMessageId !== undefined) body.replyToMessageId = replyToMessageId;
      const res = await api("POST", `/api/inbox/conversations/${conversationId}/messages`, body);
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "update_conversation",
    {
      description: "Change how the workspace handles one Inbox conversation: mark it read or unread, archive or reopen it, snooze it until a time (at most 90 days out), or assign it to a teammate, who is notified. Nothing is sent to the other person and nothing changes on the platform. Send at least one field." +
        INBOX_AVAILABILITY,
      inputSchema: {
        conversationId: z.number().describe("The conversation id from list_conversations."),
        read: z.boolean().optional().describe("true marks it read, false unread."),
        status: z.enum(["open", "archived"]).optional().describe("archived archives it, open reopens it. Either clears a snooze."),
        snoozedUntil: z.string().nullable().optional().describe("ISO timestamp in the future to snooze until; null unsnoozes."),
        assignedUserId: z.string().nullable().optional().describe("A workspace member's user id; null unassigns."),
      },
    },
    async ({ conversationId, read, status, snoozedUntil, assignedUserId }) => {
      const body: Record<string, unknown> = {};
      if (read !== undefined) body.read = read;
      if (status !== undefined) body.status = status;
      if (snoozedUntil !== undefined) body.snoozedUntil = snoozedUntil;
      if (assignedUserId !== undefined) body.assignedUserId = assignedUserId;
      if (Object.keys(body).length === 0) {
        return { content: [{ type: "text" as const, text: "Error: Provide at least one of read, status, snoozedUntil or assignedUserId." }] };
      }
      const res = await api("PATCH", `/api/inbox/conversations/${conversationId}`, body);
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "add_conversation_note",
    {
      description: "Leave an internal note on an Inbox conversation for the team. It is never sent to the other person and nothing changes on the platform; it shows up in get_conversation as a note. The note is written as the person the connection belongs to. To mention a teammate, write @[Display Name](user:USER_ID): they are notified (at most 10 per note), and the teammate the conversation is assigned to is told about every note." +
        INBOX_AVAILABILITY,
      inputSchema: {
        conversationId: z.number().describe("The conversation id from list_conversations."),
        text: z.string().min(1).max(4000).describe("The note, 1 to 4,000 characters."),
      },
    },
    async ({ conversationId, text }) => {
      const res = await api("POST", `/api/inbox/conversations/${conversationId}/notes`, { text });
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "set_conversation_labels",
    {
      description: "Replace an Inbox conversation's labels with exactly the ids given; an empty list removes them all (at most 20). Every id must be an Inbox label (list_labels with type inbox, or create_label with type inbox); if any is not, nothing changes and the call is refused. Nothing is sent to the other person." +
        INBOX_AVAILABILITY,
      inputSchema: {
        conversationId: z.number().describe("The conversation id from list_conversations."),
        labelIds: z.array(z.number()).max(20).describe("The complete set of Inbox label ids the conversation should carry."),
      },
    },
    async ({ conversationId, labelIds }) => {
      const res = await api("PUT", `/api/inbox/conversations/${conversationId}/labels`, { labelIds });
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "list_saved_replies",
    {
      description: "List the workspace's saved replies (reusable answers for the Inbox), sorted by name, and the placeholders they may contain, such as {{first_name}}. Placeholders are returned as written: fill them in from the conversation before sending the text with reply_to_conversation." +
        INBOX_AVAILABILITY,
      inputSchema: {},
    },
    async () => {
      const res = await api("GET", "/api/inbox/saved-replies");
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "create_saved_reply",
    {
      description: "Save a reply for the whole team to reuse in the Inbox. Names are unique in the workspace, and a workspace holds at most 200. The text may contain the placeholders list_saved_replies lists, e.g. Hi {{first_name}}. Nothing is sent to anyone." +
        INBOX_AVAILABILITY,
      inputSchema: {
        name: z.string().min(1).max(100).describe("1 to 100 characters, unique in the workspace."),
        body: z.string().min(1).max(4000).describe("The reply text, 1 to 4,000 characters."),
      },
    },
    async ({ name, body }) => {
      const res = await api("POST", "/api/inbox/saved-replies", { name, body });
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "update_saved_reply",
    {
      description: "Replace a saved reply's name and text for the whole team; send both. Replies already sent are unaffected." +
        INBOX_AVAILABILITY,
      inputSchema: {
        savedReplyId: z.number().describe("The saved reply id from list_saved_replies."),
        name: z.string().min(1).max(100).describe("1 to 100 characters, unique in the workspace."),
        body: z.string().min(1).max(4000).describe("The reply text, 1 to 4,000 characters."),
      },
    },
    async ({ savedReplyId, name, body }) => {
      const res = await api("PUT", `/api/inbox/saved-replies/${savedReplyId}`, { name, body });
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "delete_saved_reply",
    {
      description: "Delete a saved reply for the whole team. It cannot be restored; replies already sent are unaffected." +
        INBOX_AVAILABILITY,
      inputSchema: {
        savedReplyId: z.number().describe("The saved reply id from list_saved_replies."),
      },
    },
    async ({ savedReplyId }) => {
      const res = await api("DELETE", `/api/inbox/saved-replies/${savedReplyId}`);
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "list_post_comments",
    {
      description: "List the comments and reactions on one published post, per channel, read from each platform. Each channel's entry has its postPlatformId and each comment its id, which reply_to_comment and moderate_comment take, plus commentActions listing the actions that channel supports. TikTok comments can be read, answered and moderated (like, unlike, hide, unhide, delete) once comments and insights are enabled for that TikTok account on the Channels page; until then its entry says so in a notice. Pinterest, Google Business, Telegram, Snapchat, Shopify Blog, Webflow CMS, Dribbble, WordPress, WordPress.com, Ghost, DEV, Blogger, Lemmy and Website have no comment access and say so in a notice.",
      inputSchema: {
        postId: z.number().describe("The post id."),
        commentsLimit: z.number().optional().describe("Max comments per channel (default 25, max 100)."),
        reactionsLimit: z.number().optional().describe("Max reactors (people who liked or reacted) per channel (default 25, max 100)."),
      },
    },
    async ({ postId, commentsLimit, reactionsLimit }) => {
      const params = new URLSearchParams();
      if (commentsLimit !== undefined) params.set("commentsLimit", String(commentsLimit));
      if (reactionsLimit !== undefined) params.set("reactionsLimit", String(reactionsLimit));
      const qs = params.toString() ? `?${params}` : "";
      const res = await api("GET", `/api/posts/${postId}/engagement${qs}`);
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "reply_to_comment",
    {
      description: "Reply to a comment on one of the workspace's published posts. The reply is posted publicly on the platform right away, as the channel the post was published to, and it cannot be taken back from here. Up to 2,000 characters. A platform with a shorter limit of its own refuses a longer reply before sending, with a message naming the limit (Facebook Messenger 2,000 characters, Instagram messages 1,000, Instagram comments 2,200, Threads 500, Bluesky replies 300 and messages 1,000, TikTok 150, LinkedIn 1,250, Discord 2,000)." +
        RECONNECT +
        COMMENTS_AVAILABILITY,
      inputSchema: {
        postId: z.number().describe("The post id."),
        postPlatformId: z.number().describe("The channel's postPlatformId from list_post_comments."),
        commentId: z.string().describe("The comment's id from list_post_comments."),
        text: z.string().max(2000).describe("The reply text."),
        rootCommentId: z.string().optional().describe("When replying to a reply: the thread's top-level comment id (Instagram and YouTube). Leave it out when replying to a top-level comment."),
      },
    },
    async ({ postId, postPlatformId, commentId, text, rootCommentId }) => {
      const body: Record<string, unknown> = { postPlatformId, commentId, text };
      if (rootCommentId) body.rootCommentId = rootCommentId;
      const res = await api("POST", `/api/posts/${postId}/comments/reply`, body);
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  server.registerTool(
    "moderate_comment",
    {
      description: "Like, unlike, hide, unhide or delete a comment on one of the workspace's published posts, on the platform, as the channel the post was published to. Likes and hides can be undone; delete is permanent and needs a role that can publish. Hiding or deleting also removes the comment from the Inbox. Which actions a channel supports is in its commentActions from list_post_comments (Threads supports hide and unhide; Facebook supports hide, unhide and delete; TikTok supports like, unlike, hide, unhide and delete once comments and insights are enabled for the account). A comment hidden on Threads or Facebook comes back with hidden: true." +
        RECONNECT +
        MODERATION_AVAILABILITY,
      inputSchema: {
        postId: z.number().describe("The post id."),
        postPlatformId: z.number().describe("The channel's postPlatformId from list_post_comments."),
        commentId: z.string().describe("The comment's id from list_post_comments."),
        action: z.enum(["like", "unlike", "hide", "unhide", "delete"]).describe("What to do with the comment."),
      },
    },
    async ({ postId, postPlatformId, commentId, action }) => {
      const res = await api("POST", `/api/posts/${postId}/comments/moderate`, { postPlatformId, commentId, action });
      return { content: [{ type: "text" as const, text: formatResponse(res) }] };
    }
  );

  // Prompts: each is listed only when every tool it needs is served here. A
  // single-network endpoint lists none: the briefs are written for posting
  // across networks, and a brief that names other networks would contradict a
  // connection that refuses them.
  if (!forNetworks) registerPrompts(server, { has: (t) => servedTools.has(t), hosted });

  // A trimmed profile must not point the model at a tool it does not serve:
  // the ChatGPT directory scan flags that as claiming a capability the server
  // lacks (create_post, 2026-10-24). The schemas are shared by every profile,
  // so the listing is rewritten here instead, phrase by phrase; the full
  // profile keeps every pointer. check:annotations fails on any reference
  // left over, so a new one cannot ship unnoticed.
  // The shared registry of the single-network endpoints is listed per network
  // instead (networkListing), from the definitions as registered.
  if (profile !== "full" && !forNetworks) {
    const low = server.server as unknown as { _requestHandlers?: Map<string, (...a: unknown[]) => Promise<unknown>> };
    const list = low._requestHandlers?.get("tools/list");
    if (typeof list !== "function") {
      throw new Error("tools/list handler not found — update the reference rewrite for this SDK version.");
    }
    const served = new Set(Object.keys(TOOL_ANNOTATIONS).filter(serves));
    low._requestHandlers!.set("tools/list", async (...a: unknown[]) => {
      const result = (await list(...a)) as { tools: unknown[] };
      return { ...result, tools: result.tools.map((t) => withoutUnservedRefs(t, served)) };
    });
  }

  // Tasks (protocol 2026-07-28 only): the serving entry passes a store only to
  // instances it builds for that era, so a 2025-era client's server is
  // unchanged. See src/tasks.ts.
  if (opts.tasks) installTasks(server, { store: opts.tasks, caller: activeApiKey });

  return server;
}

/**
 * createServer for a host that needs a server per request (src/http.ts).
 *
 * Building one from scratch registers every tool, which constructs a few
 * hundred zod schemas: about 40 ms of CPU and 20 MB of garbage, most of what
 * the hosted server spent on a request. Nothing in those definitions depends
 * on the caller (the key comes from requestContext when a tool runs), so they
 * are built once here and every request reads the same ones.
 *
 * The McpServer itself is still NEW for each request, on purpose. The SDK
 * keeps the client's protocol version, capabilities and log level on it, and
 * they survive close(); a task (src/tasks.ts) goes on using its server after
 * the request has been answered. Reusing instances, in a pool or otherwise,
 * would let one caller's state reach the next.
 */
export function createServerFactory(
  opts: { profile?: ToolProfile; hosted?: boolean; network?: Network } = {}
): (perServer?: { tasks?: TaskStore }) => McpServer {
  if (opts.network) return networkServerFactory(opts.profile ?? "full", opts.hosted ?? false, opts.network);
  return factoryOver(buildServer(opts), SERVER_INFO, SERVER_INSTRUCTIONS);
}

/**
 * The servers of one single-network endpoint (/mcp/instagram, …).
 *
 * Every network of a profile shares ONE registry (buildServer with
 * forNetworks), built the first time any of them is asked for: twenty-four
 * registries of their own cost about 130 MB and three seconds of start-up. What
 * differs per network is applied per server instead: the name, title and
 * instructions it introduces itself with, its listing (networkListing), and the
 * network every tools/call runs under (networkScope), which the shared tool
 * wrappers read.
 */
function networkServerFactory(
  profile: ToolProfile,
  hosted: boolean,
  network: Network
): (perServer?: { tasks?: TaskStore }) => McpServer {
  const key = `${profile}:${hosted}`;
  let shared = networkRegistries.get(key);
  if (!shared) {
    shared = buildServer({ profile, hosted, forNetworks: true });
    networkRegistries.set(key, shared);
  }
  return factoryOver(shared, serverInfoFor(network), instructionsFor(network), network);
}
const networkRegistries = new Map<string, McpServer>();

/**
 * A tool definition as a network's endpoint lists it: only the tools served
 * there, each description opening with what this connection limits (and, for
 * create_post, the network's own post types and options), no pointer to a tool
 * that is not served, and platform enums and option objects narrowed to the
 * network (scopeListing).
 */
function networkListing(tools: readonly Tool[], network: Network): Tool[] {
  const served = new Set(tools.map((t) => t.name).filter((n) => servesOnNetwork(n, network)));
  return tools
    .filter((t) => served.has(t.name))
    .map((t) => {
      const note = [networkToolNote(t.name, network), t.name === "create_post" ? networkOptionsSummary(network) : ""]
        .filter(Boolean)
        .join(" ");
      const described = note && typeof t.description === "string" ? { ...t, description: `${note} ${t.description}` } : t;
      return scopeListing(withoutUnservedRefs(described, served), network);
    });
}

function factoryOver(
  template: McpServer,
  info: ConstructorParameters<typeof McpServer>[0],
  instructions: string,
  network?: Network
): (perServer?: { tasks?: TaskStore }) => McpServer {
  const source = template as unknown as Record<string, unknown>;
  for (const field of SHARED_REGISTRIES) {
    if (!source[field] || typeof source[field] !== "object") {
      throw new Error(`McpServer.${field} is missing — update createServerFactory for this SDK version.`);
    }
    // Shared by every caller from here on: a late registration must fail
    // rather than change what other people are served.
    Object.freeze(source[field]);
  }
  if (source._completionHandlerInitialized !== false) {
    throw new Error("A prompt or resource now offers completions — install that handler in createServerFactory too.");
  }
  const capabilities = template.server.getCapabilities();

  // The listing is the same for everyone, and converting the schemas to JSON
  // costs as much as building them. Taken from the template's own handler, so
  // the reference rewrite for trimmed profiles is already in it.
  let listed: Promise<Tool[]> | undefined;
  const listTools = (): Promise<Tool[]> =>
    (listed ??= (async () => {
      const low = template.server as unknown as {
        _requestHandlers?: Map<string, (request: object, ctx: unknown) => Promise<{ tools: Tool[] }>>;
      };
      const list = low._requestHandlers?.get("tools/list");
      if (typeof list !== "function") {
        throw new Error("tools/list handler not found — update createServerFactory for this SDK version.");
      }
      const tools = (await list({ method: "tools/list" }, undefined)).tools;
      return deepFreeze(network ? networkListing(tools, network) : tools);
    })().catch((err) => {
      listed = undefined; // a failure must not be what everyone gets from now on
      throw err;
    }));

  return ({ tasks } = {}) => {
    // Declaring the capabilities makes the constructor install the tools,
    // resources and prompts handlers, which look things up in these fields.
    const server = new McpServer(info, { instructions, capabilities });
    const target = server as unknown as Record<string, unknown>;
    for (const field of SHARED_REGISTRIES) target[field] = source[field];
    server.server.setRequestHandler("tools/list", async () => ({ tools: await listTools() }));
    if (network) runCallsOnNetwork(server, network, listTools);
    // Tasks wrap this instance's own handlers, so they cannot be shared.
    if (tasks) installTasks(server, { store: tasks, caller: activeApiKey });
    if (network) checkOncePerCall(server);
    return server;
  };
}

/**
 * Every tools/call on a network's server runs under that network, and a tool
 * the shared registry holds but this network does not serve (update_channel
 * anywhere but X and Blogger) is answered as unavailable. Installed before tasks, which
 * wrap this handler, so a call run as a task keeps its network too.
 */
function runCallsOnNetwork(server: McpServer, network: Network, listTools: () => Promise<Tool[]>): void {
  const low = server.server as unknown as {
    _requestHandlers?: Map<string, (request: { params?: { name?: unknown } }, ctx: unknown) => Promise<unknown>>;
  };
  const call = low._requestHandlers?.get("tools/call");
  if (typeof call !== "function") {
    throw new Error("tools/call handler not found — update runCallsOnNetwork for this SDK version.");
  }
  low._requestHandlers!.set("tools/call", async (request, ctx) => {
    const name = request?.params?.name;
    if (typeof name === "string" && !(await listTools()).some((t) => t.name === name)) {
      return {
        content: [{ type: "text", text: `Error: ${name} is not available on this ${NETWORK_NAMES[network]} connection.` }],
        isError: true,
      };
    }
    return networkScope.run(network, () => call(request, ctx));
  });
}

/**
 * Gives every client tools/call on a network's server, and the task it may
 * start, one record of the posts its checks have read (checkedPostsScope).
 * Installed after tasks, outermost, so the record reaches the task's detached
 * run: a publish run as a task reads the post back every few seconds through
 * get_post, and the post's network was settled by the check publish_post
 * passed at the start, so those polls do not read it again for the check. A
 * check that changes a post (retry_post's second attempt in a task) still
 * reads afresh; see NetworkDeps.checkedPosts.
 */
function checkOncePerCall(server: McpServer): void {
  const low = server.server as unknown as {
    _requestHandlers?: Map<string, (request: unknown, ctx: unknown) => Promise<unknown>>;
  };
  const call = low._requestHandlers?.get("tools/call");
  if (typeof call !== "function") {
    throw new Error("tools/call handler not found — update checkOncePerCall for this SDK version.");
  }
  low._requestHandlers!.set("tools/call", (request, ctx) => checkedPostsScope.run(new Map(), () => call(request, ctx)));
}

/** Where McpServer keeps what was registered on it; its handlers read these. */
const SHARED_REGISTRIES = [
  "_registeredTools",
  "_registeredResources",
  "_registeredResourceTemplates",
  "_registeredPrompts",
] as const;

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

// Phrases that point at a helper tool, each with what to say when that tool is
// not served. Exact matches only: anything else is left for the check to catch.
const UNSERVED_REF_REWRITES: Array<{ tool: string; from: string; to: string }> = [
  { tool: "get_channel_options", from: " List postable channels via get_channel_options.", to: "" },
  { tool: "get_channel_options", from: "; IDs come from get_channel_options.", to: "." },
  { tool: "get_channel_options", from: " (list via get_channel_options)", to: "" },
  { tool: "get_channel_options", from: " (list with get_channel_options and boardId)", to: "" },
  { tool: "get_channel_options", from: "Numeric place ID from get_channel_options with a `q` search on a Threads channel.", to: "Numeric Threads place ID." },
  { tool: "reply_to_comment", from: "Each channel's entry has its postPlatformId and each comment its id, which reply_to_comment and moderate_comment take, plus commentActions listing the actions that channel supports.", to: "Each channel's entry has its postPlatformId and each comment its id." },
  { tool: "search_mentions", from: " search_mentions on a LinkedIn channel returns ready-made Page tokens.", to: "" },
  { tool: "search_mentions", from: " search_mentions on a Facebook channel returns ready-made tokens.", to: "" },
];

/** A tool definition with every reference to an unserved helper rewritten. */
export function withoutUnservedRefs<T>(def: T, served: ReadonlySet<string>): T {
  const rules = UNSERVED_REF_REWRITES.filter((r) => !served.has(r.tool));
  if (rules.length === 0) return def;
  const fix = (v: unknown): unknown => {
    if (typeof v === "string") return rules.reduce((s, r) => s.split(r.from).join(r.to), v);
    if (Array.isArray(v)) return v.map(fix);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]));
    return v;
  };
  return fix(def) as T;
}

// ---------------------------------------------------------------------------
// Smithery sandbox export (for tool scanning without real credentials)
// ---------------------------------------------------------------------------

export function createSandboxServer(): McpServer {
  return createServer({ profile: resolveToolProfile("full") });
}

// ---------------------------------------------------------------------------
// Start server (only when run directly, not when imported by Smithery)
// ---------------------------------------------------------------------------

// Started as a program (node dist/index.js, or the `bulkpublish-mcp` bin that
// npx runs) rather than imported (http.ts, Smithery). Compare real paths: npx
// launches through node_modules/.bin/bulkpublish-mcp, a symlink whose name
// does not end in index.js, so a name check never started the server there.
function launchedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}
const isDirectRun = !process.env.SMITHERY_SCAN && launchedDirectly();

if (isDirectRun) {
  if (!API_KEY) {
    // Don't exit — starting without a key lets registries/hosts (e.g. Smithery)
    // connect and enumerate tools during their scan. Tool *calls* will fail
    // until a key is provided, with a clear error.
    console.error(
      "Warning: BULKPUBLISH_API_KEY is not set — tool calls will fail until it is provided.\n" +
        "Get your API key at https://app.bulkpublish.com/developer"
    );
  }

  // serveStdio answers both protocol eras on one pipe: a client that opens
  // with initialize gets the same server as before, one that opens with
  // server/discover gets 2026-07-28. One server per connection either way.
  const profile = resolveToolProfile("full");
  // One process serves one user over stdio, so tasks can live in memory.
  const tasks = new MemoryTaskStore();
  serveStdio((ctx) => createServer({ profile, tasks: ctx.era === "modern" ? tasks : undefined }), {
    onerror: (err) => console.error("MCP server error:", err),
  });
}
