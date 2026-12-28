// ---------------------------------------------------------------------------
// Single-network endpoints: /mcp/instagram, /mcp/linkedin, …
// ---------------------------------------------------------------------------
// A connector directory lists one entry per purpose, so "Instagram scheduler"
// is its own listing beside the general one. Each network gets an endpoint that
// serves the hosted tool set narrowed to that network, as a filter over the
// one tool registry in index.ts rather than a second set of tools:
//
//   - which tools are served at all (NETWORK_TOOLS: a tool without an entry is
//     left out, so a tool added later stays off these endpoints until someone
//     decides how it is limited to one network);
//   - a refusal before a call runs, for a channel, post or destination of
//     another network (networkRefusal);
//   - the API reads narrowed while a call runs: channel and post lists hold
//     only the network's items and analytics cover only the network
//     (scopePath / scopeData, applied by api() in index.ts);
//   - the published listing narrowed: platform enums name only the network and
//     per-platform option objects keep only its key (scopeListing).
//
// Nothing here runs for /mcp or /mcp/full: every entry point takes a network,
// and index.ts only calls them when it was given one.
//
// Kept free of imports from index.ts (which imports this file); the API call
// and error formatting are passed in.

/**
 * Every network with an endpoint, and the name it is shown with. The keys must
 * be exactly the published platform list (PLATFORM_ENUM in index.ts, which
 * refuses to load if the two differ), so a network that is not in the published
 * contract never gets an endpoint, and a published one cannot be forgotten.
 */
export const NETWORK_NAMES = {
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
  tiktok: "TikTok",
  youtube: "YouTube",
  threads: "Threads",
  bluesky: "Bluesky",
  pinterest: "Pinterest",
  gmb: "Google Business Profile",
  linkedin: "LinkedIn",
  mastodon: "Mastodon",
  discord: "Discord",
  telegram: "Telegram",
  tumblr: "Tumblr",
  snapchat: "Snapchat",
  shopify: "Shopify Blog",
  webflow: "Webflow CMS",
  dribbble: "Dribbble",
  wordpress: "WordPress",
  wpcom: "WordPress.com",
  ghost: "Ghost",
  devto: "DEV",
  blogger: "Blogger",
  lemmy: "Lemmy",
  website: "Website",
} as const;

export type Network = keyof typeof NETWORK_NAMES;
export const NETWORKS = Object.keys(NETWORK_NAMES) as Network[];

export function isNetwork(v: unknown): v is Network {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(NETWORK_NAMES, v);
}

/** The endpoint path of a network, e.g. /mcp/instagram. */
export function networkPath(network: Network): string {
  return `/mcp/${network}`;
}

/** The network a resource identifier (an endpoint URL) names, if any. */
export function networkFromResource(resource: string | undefined, publicBase: string): Network | undefined {
  if (!resource) return undefined;
  const base = publicBase.replace(/\/+$/, "");
  const prefix = `${base}/mcp/`;
  if (!resource.startsWith(prefix)) return undefined;
  const rest = resource.slice(prefix.length).replace(/\/+$/, "");
  return isNetwork(rest) ? rest : undefined;
}

// ---------------------------------------------------------------------------
// Which tools, and how each is limited
// ---------------------------------------------------------------------------

type Args = Record<string, unknown>;

type ToolRule = {
  /** Served only on these networks (where the tool does anything at all). */
  only?: readonly Network[];
  /** Served everywhere except these networks. */
  except?: readonly Network[];
  /** The channel ids the call names; each must be one of the network's. */
  channels?: (a: Args) => unknown[];
  /** Platform keys the call names; each must be the network. */
  platforms?: (a: Args) => unknown[];
  /**
   * The postId the call acts on. "read": the post must go to the network.
   * "write": it must go to the network and nowhere else, since publishing,
   * deleting or approving a post acts on every destination it has.
   */
  post?: "read" | "write";
  /** reply_to_comment / moderate_comment: postPlatformId must be a destination on the network. */
  destination?: boolean;
  /** The sentence put in front of the tool's description, {N} = network name, {p} = key. */
  note?: string;
};

// Networks with no comment access (list_post_comments says so per network).
const NO_COMMENTS: readonly Network[] = [
  "pinterest", "gmb", "telegram", "snapchat", "shopify", "webflow", "dribbble",
  "wordpress", "wpcom", "ghost", "devto", "blogger", "lemmy", "website",
];

const csv = (v: unknown): unknown[] =>
  typeof v === "string" ? v.split(",").map((s) => s.trim()).filter((s) => s !== "") : [];
const one = (v: unknown): unknown[] => (v === undefined || v === null ? [] : [v]);
const channelList = (a: Args): unknown[] =>
  Array.isArray(a.channels) ? a.channels.map((c) => (c as { channelId?: unknown })?.channelId) : [];
const channelPlatforms = (a: Args): unknown[] =>
  Array.isArray(a.channels) ? a.channels.map((c) => (c as { platform?: unknown })?.platform) : [];

const LIMITED = "This connection is limited to {N}.";
const ANALYTICS: ToolRule = {
  channels: (a) => csv(a.channelIds),
  platforms: (a) => csv(a.platforms),
  note: `${LIMITED} Figures cover {N} only, and channelIds must be your {N} accounts.`,
};
const POST_READ: ToolRule = { post: "read", note: `${LIMITED} postId must be a post that goes to {N}.` };
const POST_WRITE: ToolRule = {
  post: "write",
  note: `${LIMITED} Only posts that go to {N} alone are accepted; a post that also goes to another network is refused.`,
};
const CHANNEL_ARG: ToolRule = { channels: (a) => one(a.channelId), note: `${LIMITED} channelId must be one of your {N} accounts.` };
const NEUTRAL: ToolRule = {};

/**
 * The tools a single-network endpoint serves, on top of the hosted profile
 * (a tool must be in both). Left out on purpose: the Inbox conversation tools
 * and saved replies (no read the API publishes tells which network a
 * conversation id belongs to, so a refusal could not be made), repeat-post
 * schedules and bulk_posts (they span posts and channels we could only check
 * one request at a time), the platform list, plan usage, and the library
 * editing tools that have nothing to do with one network. delete_media is left
 * out too: the media library is the workspace's, and deleting a file breaks
 * every unpublished post that uses it, on any network.
 */
export const NETWORK_TOOLS: Readonly<Record<string, ToolRule>> = {
  // Channels
  list_channels: { note: `${LIMITED} Only {N} accounts are listed.` },
  view_channels: { note: `${LIMITED} Only {N} accounts are shown.` },
  get_channel_options: CHANNEL_ARG,
  get_channel_health: CHANNEL_ARG,
  update_channel: { ...CHANNEL_ARG, only: ["x", "blogger"] },
  search_mentions: { ...CHANNEL_ARG, only: ["x", "bluesky", "mastodon", "linkedin", "facebook", "instagram"] },
  // Writing posts
  compose_post: { note: `${LIMITED} Only {N} accounts are offered.` },
  create_post: {
    channels: channelList,
    platforms: channelPlatforms,
    note: `${LIMITED} Every channel must be one of your {N} accounts, with platform "{p}".`,
  },
  update_post: {
    ...POST_WRITE,
    channels: channelList,
    platforms: channelPlatforms,
    note: `${LIMITED} Only posts that go to {N} alone are accepted, and channels must be your {N} accounts.`,
  },
  publish_post: POST_WRITE,
  retry_post: POST_WRITE,
  delete_post: POST_WRITE,
  approve_post: POST_WRITE,
  reject_post: POST_WRITE,
  share_post: POST_WRITE,
  unshare_post: POST_WRITE,
  publish_story: { ...POST_WRITE, platforms: (a) => one(a.platform), only: ["facebook", "instagram"] },
  // Reading posts
  list_posts: {
    channels: (a) => one(a.channelId),
    note: `${LIMITED} Only posts that include {N} are listed, and channelId must be one of your {N} accounts.`,
  },
  view_posts: { note: `${LIMITED} Only posts that include {N} are shown.` },
  get_post: POST_READ,
  get_post_metrics: { ...POST_READ, note: `${LIMITED} postId must be a post that goes to {N}, and only its {N} figures are returned.` },
  get_post_metrics_history: { ...POST_READ, note: `${LIMITED} postId must be a post that goes to {N}, and only its {N} figures are returned.` },
  // Comments on published posts
  list_post_comments: {
    ...POST_READ,
    except: NO_COMMENTS,
    note: `${LIMITED} postId must be a post that goes to {N}, and only its {N} comments are returned.`,
  },
  reply_to_comment: {
    post: "read",
    destination: true,
    except: NO_COMMENTS,
    note: `${LIMITED} The post must go to {N}, and postPlatformId must be its {N} destination.`,
  },
  moderate_comment: {
    post: "read",
    destination: true,
    except: NO_COMMENTS,
    note: `${LIMITED} The post must go to {N}, and postPlatformId must be its {N} destination.`,
  },
  // Analytics
  get_analytics: ANALYTICS,
  get_account_analytics: ANALYTICS,
  get_engagement_analytics: ANALYTICS,
  get_best_times: ANALYTICS,
  get_link_analytics: ANALYTICS,
  view_analytics: { note: `${LIMITED} Figures cover {N} only.` },
  // Not tied to a network: media, labels, the queue, reusable texts
  upload_media: NEUTRAL,
  list_media: NEUTRAL,
  get_media: NEUTRAL,
  update_media: NEUTRAL,
  view_media: NEUTRAL,
  create_media_upload: NEUTRAL,
  finalize_media_upload: NEUTRAL,
  create_multipart_upload: NEUTRAL,
  complete_multipart_upload: NEUTRAL,
  abort_multipart_upload: NEUTRAL,
  list_labels: NEUTRAL,
  create_label: NEUTRAL,
  list_hashtag_groups: NEUTRAL,
  list_templates: NEUTRAL,
  get_queue_slot: NEUTRAL,
};

/** Whether a network's endpoint serves this tool (the profile is checked separately). */
export function servesOnNetwork(tool: string, network: Network): boolean {
  const rule = NETWORK_TOOLS[tool];
  if (!rule) return false;
  if (rule.only && !rule.only.includes(network)) return false;
  if (rule.except && rule.except.includes(network)) return false;
  return true;
}

/** The sentence put in front of a served tool's description, or "" for none. */
export function networkToolNote(tool: string, network: Network): string {
  const note = NETWORK_TOOLS[tool]?.note;
  return note ? note.split("{N}").join(NETWORK_NAMES[network]).split("{p}").join(network) : "";
}

// ---------------------------------------------------------------------------
// Refusals, checked before the call runs
// ---------------------------------------------------------------------------

export type ApiCall = (method: string, path: string, body?: unknown) => Promise<{ ok: boolean; status: number; data: unknown }>;
/** A post's destinations as a check read them: each one's id and platform. */
export type PostDestinations = Array<{ id: number | null; platform: unknown }>;

export type NetworkDeps = {
  api: ApiCall;
  /** Turns a failed API answer into the "Error: …" text the tools return. */
  formatError: (res: { ok: boolean; status: number; data: unknown }) => string;
  /**
   * The posts already read for a check during this one tools/call, keyed by
   * id. A read-only check (get_post and the like) of a post found here uses
   * the destinations read then instead of reading the post again, which is
   * what a publish run as a task does on every poll. A check that changes a
   * post always reads it afresh. Absent: every check reads.
   */
  checkedPosts?: Map<number, PostDestinations>;
};

const toId = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : NaN;
  // Safe integers only: a larger number is written into a request path in
  // exponent form (1e+21), which the API would read as a different id.
  return Number.isSafeInteger(n) && n > 0 ? n : null;
};

function nameOf(platform: unknown): string {
  return isNetwork(platform) ? NETWORK_NAMES[platform] : String(platform);
}

/**
 * The refusal for a call that reaches outside the network, as the tool's own
 * "Error: …" text, or null when the call may run. Costs one channel list read
 * when the call names channels (plus one read per channel that list does not
 * hold), and one post read when it names a post.
 *
 * Fails closed: an id the check acts on that is not a whole number above zero
 * is refused before anything is read. The schemas accept any number, and the
 * API reads ids as integers, so post 12.5 would otherwise skip the check here
 * and then act on post 12.
 */
export async function networkRefusal(
  tool: string,
  network: Network,
  args: unknown,
  deps: NetworkDeps
): Promise<string | null> {
  const rule = NETWORK_TOOLS[tool];
  if (!rule) return null;
  const a = (args && typeof args === "object" ? args : {}) as Args;
  const N = NETWORK_NAMES[network];

  // Every id first, so a malformed one is refused before any read.
  const postId = rule.post ? toId(a.postId) : null;
  if (rule.post && postId === null) return badId("postId", a.postId);
  const dest = rule.destination ? toId(a.postPlatformId) : null;
  if (rule.destination && dest === null) return badId("postPlatformId", a.postPlatformId);
  const channelIds = rule.channels?.(a) ?? [];
  for (const v of channelIds) {
    if (toId(v) === null) {
      return `Error: Channel ID ${shown(v)} is not a valid ID. Channel IDs are whole numbers above zero; list_channels gives your ${N} accounts' IDs.`;
    }
  }

  for (const p of rule.platforms?.(a) ?? []) {
    if (p !== network) {
      return `Error: This connection only works with ${N}, so platform "${String(p)}" cannot be used here. Use "${network}".`;
    }
  }

  if (channelIds.length > 0) {
    const refused = await channelRefusal(channelIds.map((v) => toId(v)!), network, deps);
    if (refused) return refused;
  }

  if (rule.post && postId !== null) {
    let rows = rule.post === "read" ? deps.checkedPosts?.get(postId) : undefined;
    if (!rows) {
      const res = await deps.api("GET", `/api/posts/${postId}`);
      if (!res.ok) return deps.formatError(res);
      rows = destinations(res.data);
      deps.checkedPosts?.set(postId, rows);
    }
    const here = rows.filter((r) => r.platform === network);
    if (here.length === 0) {
      return `Error: Post ${postId} does not go to ${N}. This connection only works with ${N} posts.`;
    }
    if (rule.post === "write") {
      const others = [...new Set(rows.filter((r) => r.platform !== network).map((r) => nameOf(r.platform)))];
      if (others.length > 0) {
        return `Error: Post ${postId} also goes to ${others.join(", ")}. This connection can only change posts that go to ${N} alone; use your main BulkPublish connection for a post on several networks.`;
      }
    }
    if (rule.destination) {
      if (!here.some((r) => r.id === dest)) {
        return `Error: postPlatformId ${dest} is not one of post ${postId}'s ${N} destinations. list_post_comments gives the right one.`;
      }
    }
  }
  return null;
}

function shown(v: unknown): string {
  return JSON.stringify(v) ?? String(v);
}

function badId(field: string, v: unknown): string {
  return `Error: ${field} must be a whole number above zero, such as 123${v === undefined ? "" : ` (got ${shown(v)})`}.`;
}

/** ids: already checked to be whole numbers above zero. */
async function channelRefusal(ids: number[], network: Network, deps: NetworkDeps): Promise<string | null> {
  const N = NETWORK_NAMES[network];
  // One read covers every active channel and the most recently disconnected
  // ones; a channel outside that is looked up on its own.
  const list = await deps.api("GET", "/api/channels?active=false");
  if (!list.ok) return deps.formatError(list);
  const known = new Map<number, unknown>();
  const rows = (list.data as { channels?: unknown })?.channels;
  if (Array.isArray(rows)) {
    for (const c of rows) {
      const o = c as { id?: unknown; platform?: unknown };
      const id = toId(o?.id);
      if (id !== null) known.set(id, o.platform);
    }
  }
  for (const id of ids) {
    let platform = known.get(id);
    if (platform === undefined) {
      const one = await deps.api("GET", `/api/channels/${id}`);
      if (one.status === 404) {
        return `Error: Channel ${id} is not one of your connected ${N} accounts. list_channels gives their IDs.`;
      }
      if (!one.ok) return deps.formatError(one);
      platform = (one.data as { channel?: { platform?: unknown } })?.channel?.platform;
    }
    if (platform !== network) {
      return `Error: Channel ${id} is on ${nameOf(platform)}. This connection only works with your ${N} accounts; list_channels gives their IDs.`;
    }
  }
  return null;
}

function destinations(post: unknown): PostDestinations {
  const rows = (post as { postPlatforms?: unknown })?.postPlatforms;
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => {
    const o = r as { id?: unknown; platform?: unknown };
    return { id: toId(o?.id), platform: o?.platform };
  });
}

// ---------------------------------------------------------------------------
// API reads narrowed while a call runs
// ---------------------------------------------------------------------------

const ANALYTICS_READS = /^\/api\/analytics\/(summary|account|engagement|links)$/;

/** The request path a call on a network endpoint really sends. */
export function scopePath(network: Network, method: string, path: string): string {
  if (method !== "GET") return path;
  const [p, qs = ""] = path.split("?");
  if (!ANALYTICS_READS.test(p)) return path;
  // Every figure on a network endpoint is that network's, whatever the call
  // asked for (a different value was already refused before the call ran).
  const params = new URLSearchParams(qs);
  params.set("platforms", network);
  return `${p}?${params}`;
}

/** What a call on a network endpoint sees of an API answer. */
export function scopeData(network: Network, method: string, path: string, data: unknown): unknown {
  if (method !== "GET" || !data || typeof data !== "object" || Array.isArray(data)) return data;
  const [p, qs = ""] = path.split("?");
  const d = data as Record<string, unknown>;
  const onNetwork = (x: unknown) => (x as { platform?: unknown })?.platform === network;

  if (p === "/api/channels" && Array.isArray(d.channels)) {
    return { ...d, channels: d.channels.filter(onNetwork) };
  }
  if (p === "/api/posts" && Array.isArray(d.posts)) {
    const posts = d.posts.filter((post) => {
      const rows = (post as { postPlatforms?: unknown })?.postPlatforms;
      return Array.isArray(rows) && rows.some(onNetwork);
    });
    const N = NETWORK_NAMES[network];
    const byChannel = new URLSearchParams(qs).has("channelId");
    return {
      ...d,
      posts,
      ...(!byChannel && {
        note: `Only posts that include ${N} are listed. total, page and totalPages count every post in the workspace, so a page can hold fewer posts than the limit (${posts.length} of ${d.posts.length} on this page). Pass channelId to page through one ${N} account exactly.`,
      }),
    };
  }
  if (/^\/api\/posts\/\d+\/engagement$/.test(p) && Array.isArray(d.platforms)) {
    return { ...d, platforms: d.platforms.filter(onNetwork) };
  }
  if (/^\/api\/posts\/\d+\/metrics$/.test(p) && Array.isArray(d.platforms)) {
    const platforms = d.platforms.filter(onNetwork) as Array<Record<string, any>>;
    // The totals are recounted from what is left, the same way the API adds
    // them up (the latest reading of each destination, plus its link clicks).
    const sum = (k: string) => platforms.reduce((n, x) => n + (Number(x.latest?.[k]) || 0), 0);
    return {
      ...d,
      platforms,
      totals: {
        impressions: sum("impressions"),
        likes: sum("likes"),
        comments: sum("comments"),
        shares: sum("shares"),
        clicks: sum("clicks"),
        videoViews: sum("videoViews"),
        linkClicks: platforms.reduce((n, x) => n + (Number(x.linkClicks) || 0), 0),
      },
    };
  }
  if (p === "/api/analytics/post-history" && Array.isArray(d.series)) {
    return { ...d, series: d.series.filter(onNetwork) };
  }
  return data;
}

// ---------------------------------------------------------------------------
// The published listing, narrowed
// ---------------------------------------------------------------------------

// Top-level inputs keyed by platform whose listing keeps only the network's key.
const PER_PLATFORM_INPUTS = new Set(["platformSpecific", "postTypeOverrides", "platformContent", "platformMediaFileIds"]);
const ALL = new Set<string>(NETWORKS);

/**
 * A tool definition as a network endpoint lists it: a platform enum names only
 * the network, and per-platform option objects keep only its key. Validation is
 * untouched (the refusals above do that work); this is what the model reads.
 */
export function scopeListing<T>(tool: T, network: Network): T {
  const narrow = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(narrow);
    if (!v || typeof v !== "object") return v;
    const o = v as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(o)) {
      if (k === "enum" && Array.isArray(x) && x.length === ALL.size && x.every((e) => ALL.has(e as string))) {
        out[k] = [network];
      } else {
        out[k] = narrow(x);
      }
    }
    return out;
  };
  const t = narrow(tool) as Record<string, any>;
  const props = t.inputSchema?.properties as Record<string, any> | undefined;
  if (props) {
    for (const name of Object.keys(props)) {
      const inner = props[name]?.properties;
      if (!PER_PLATFORM_INPUTS.has(name) || !inner || typeof inner !== "object") continue;
      props[name] = {
        ...props[name],
        properties: Object.fromEntries(Object.entries(inner).filter(([k]) => !ALL.has(k) || k === network)),
      };
      if (Array.isArray(props[name].required)) {
        props[name].required = props[name].required.filter((k: string) => !ALL.has(k) || k === network);
      }
    }
  }
  return t as T;
}

// ---------------------------------------------------------------------------
// What the endpoint says about itself
// ---------------------------------------------------------------------------

export function networkTitle(network: Network): string {
  return `BulkPublish for ${NETWORK_NAMES[network]}`;
}

export function networkDescription(network: Network): string {
  return `Schedule and publish posts to your connected ${NETWORK_NAMES[network]} accounts, manage media, and read their analytics.`;
}

/** Sent on every connection. Names only tools every network endpoint serves. */
export function networkInstructions(network: Network): string {
  const N = NETWORK_NAMES[network];
  const needs =
    network === "youtube" ? " YouTube needs a video." : network === "tiktok" ? " TikTok needs a video or images." : "";
  return (
    `BulkPublish for ${N} schedules and publishes posts to the user's connected ${N} accounts. ` +
    `This connection only works with ${N}: list_channels returns only ${N} channels, every tool refuses channels and posts of other networks, and analytics cover ${N} only. For other networks the user needs their main BulkPublish connection. ` +
    "The media library, labels, hashtag groups and templates are the workspace's, shared with every network: a file uploaded here can be used by posts on other networks too, and deleting files is left to the main connection. " +
    "Start with list_channels: it returns the channel IDs every post needs, plus a capabilities object saying whether the caller may create, publish or approve posts (all false for a read-only API key, which can only read). " +
    `To post: upload_media for any attachment, then create_post with those channel IDs and platform "${network}". A post is saved as a draft unless status is "scheduled" with a scheduledAt time.${needs} ` +
    `publish_post sends a post to ${N} immediately and cannot be undone, so confirm with the user before calling it. ` +
    `Use get_channel_options for per-channel choices, and create_post's platformSpecific.${network} for ${N}'s own options. ` +
    "For results, use get_post, get_post_metrics and get_analytics."
  );
}
