#!/usr/bin/env node

/**
 * BulkPublish MCP Server — hosted Streamable HTTP transport + OAuth 2.1.
 *
 * Serves the stdio server's tools (src/index.ts) over HTTP — the `core` profile
 * by default, see CORE_TOOLS — so web
 * hosts that can't spawn a local process (claude.ai, Smithery, ChatGPT Apps) can
 * connect and render the MCP Apps widgets.
 *
 * Auth is dual-mode, resolved per request to a BulkPublish key (bp_…):
 *   - OAuth 2.1 (for directory listings): Authorization: Bearer <access token>,
 *     issued by our own auth server (see src/oauth.ts) after the user pastes
 *     their bp_ key on the consent screen. Required by Anthropic's / ChatGPT's
 *     MCP directories. Endpoints (/.well-known/oauth-*, /authorize, /token,
 *     /register, /revoke) are mounted via the SDK's mcpAuthRouter.
 *   - Key-in-URL/header (for manual custom connectors + Smithery's gateway):
 *     ?key= / ?bulkpublishApiKey= / ?config= / X-BulkPublish-Key / Bearer bp_…
 *
 * initialize and tools/call without a resolvable key → 401 + WWW-Authenticate
 * advertising the protected-resource metadata, which is what actually triggers
 * the OAuth flow in Cursor-runtime clients (Grok Bot), claude.ai and ChatGPT.
 * tools/list / resources / ping stay anonymous for scanners.
 *
 * Other endpoints: GET /health, GET /.well-known/mcp/server-card.json (the
 * older, home-made card), GET /mcp/server-card and /mcp/full/server-card (MCP
 * Server Cards, SEP-2127), GET /.well-known/ai-catalog.json (points at both),
 * and a setup page for a browser that opens /mcp or /mcp/full.
 *
 * Single-network endpoints: /mcp/<network> for every published platform
 * (/mcp/instagram, /mcp/linkedin, …; the list is NETWORKS in src/network.ts).
 * Each serves this server's profile narrowed to that network and has its own
 * protected-resource document, server card and setup page. Same OAuth server,
 * same tokens and the same ?key= forms as /mcp.
 * Env: PORT (default 8080), PUBLIC_BASE_URL (the external https URL of THIS
 * server, default https://mcp.bulkpublish.com), OAUTH_SIGNING_SECRET,
 * BULKPUBLISH_BASE_URL (the API, inherited by src/index.ts), MCP_TASKS_REDIS_URL
 * (where task state lives, e.g. redis://redis:6379/5; unset = no tasks, every
 * call answered synchronously — see src/tasks.ts).
 */

import express, { type Request, type Response, type NextFunction } from "express";
import compression from "compression";
import { NodeStreamableHTTPServerTransport, toNodeHandler, toWebRequest } from "@modelcontextprotocol/node";
import { InMemoryTransport, SUPPORTED_PROTOCOL_VERSIONS, createMcpHandler, isLegacyRequest, type McpHttpHandler } from "@modelcontextprotocol/server";
import { Client } from "@modelcontextprotocol/client";
// The 2.x SDK ships the resource-server side of OAuth only (bearer checks and
// the protected-resource document), not an authorization server. /authorize,
// /token, /register and /revoke stay on the 1.x package's router until we
// either port them or move sign-in to a separate authorization server.
import { mcpAuthRouter } from "@modelcontextprotocol/sdk/server/auth/router.js";
import { createServer, createServerFactory, requestContext, resolveToolProfile, type ToolProfile } from "./index.js";
import { NETWORKS, NETWORK_NAMES, networkPath, networkTitle, type Network } from "./network.js";

// The hosted server is the one the directories review, so it defaults to the
// trimmed `core` profile (see CORE_TOOLS in index.ts). BULKPUBLISH_TOOL_PROFILE=inbox
// adds the seven Inbox and comment tools on top of core, leaving core's own
// tools byte-identical; =full restores every tool. The default stays `core`
// on purpose: moving the hosted server to `inbox` is a one-variable change in
// the deployment (and one variable to roll back), made when the directory
// listings are ready for the new tools, not as a side effect of a release.
const TOOL_PROFILE: ToolProfile = resolveToolProfile("core");
import { oauthProvider, handleConsent } from "./oauth.js";
import { managedAuthMetadata, managedAuthTokenHandler } from "./managed-auth.js";
import { hostedTaskStore } from "./tasks.js";

const PORT = Number(process.env.PORT) || 8080;
const MCP_PATH = "/mcp";
// Every tool, for the Claude Code plugin. The plugin used to start the npm
// package with npx, which gave its users the full set; the plugin directory
// holds a plugin that runs a downloaded package, so the plugin now connects
// here instead. Same OAuth server and tokens as /mcp (an access token is not
// bound to a resource), but its own protected-resource document, because a
// client checks that the document's `resource` names the URL it connected to.
const MCP_FULL_PATH = "/mcp/full";
const PUBLIC_BASE = (
  process.env.PUBLIC_BASE_URL || "https://mcp.bulkpublish.com"
).replace(/\/+$/, "");
// RFC 9728 path-suffixes the resource path onto the well-known metadata URL.
const RESOURCE_METADATA_URL = `${PUBLIC_BASE}/.well-known/oauth-protected-resource${MCP_PATH}`;
const FULL_RESOURCE_METADATA_URL = `${PUBLIC_BASE}/.well-known/oauth-protected-resource${MCP_FULL_PATH}`;
const networkResourceMetadataUrl = (network: Network) =>
  `${PUBLIC_BASE}/.well-known/oauth-protected-resource${networkPath(network)}`;

// ---------------------------------------------------------------------------
// Per-request key resolution: OAuth Bearer → bp_ key, else key-in-URL/header
// ---------------------------------------------------------------------------

async function resolveApiKey(req: Request): Promise<string | undefined> {
  const auth = req.headers["authorization"];
  if (typeof auth === "string" && auth.toLowerCase().startsWith("bearer ")) {
    const tok = auth.slice(7).trim();
    if (tok.startsWith("bp_")) return tok; // raw key passed as a bearer
    try {
      const info = await oauthProvider.verifyAccessToken(tok); // OAuth access token
      const bpKey = info.extra?.bpKey;
      if (typeof bpKey === "string") return bpKey;
    } catch {
      /* not a valid OAuth token — fall through to key-in-URL */
    }
  }
  const q = req.query as Record<string, string | undefined>;
  const direct = q.key || q.api_key || q.apiKey || q.bulkpublishApiKey;
  if (direct) return direct;
  if (typeof q.config === "string") {
    try {
      const parsed = JSON.parse(Buffer.from(q.config, "base64").toString("utf8"));
      if (typeof parsed?.bulkpublishApiKey === "string") return parsed.bulkpublishApiKey;
    } catch {
      /* not base64 JSON */
    }
  }
  const headerKey = req.headers["x-bulkpublish-key"];
  if (typeof headerKey === "string" && headerKey) return headerKey;
  return undefined;
}

// Methods that demand credentials. `tools/call` touches user data. `initialize`
// is challenged too (2026-08-29): OAuth-capable clients (Cursor runtime — which
// Grok Bot ships — claude.ai, ChatGPT) only start the OAuth flow when a request
// returns 401 + WWW-Authenticate. Our fully-anonymous handshake meant such
// clients connected, listed 51 tools, and then had no idea where to sign in
// ("didn't provide a sign-in link"). Keyed/keyless is decided per request, so
// ?key= / header / Bearer clients are unaffected. `tools/list` and resources
// stay anonymous for bare scanners that skip initialize.
// server/discover is the 2026-07-28 counterpart of initialize: the first thing
// such a client sends, so it gets the same challenge. subscriptions/listen
// opens a stream on the modern handler's event bus, which is shared by every
// caller of a profile: nothing is published on it today, but anything added
// later would reach every open stream, so only signed-in callers may open one.
// tasks/* read and steer work started under a caller's key; the task itself
// also checks that the key matches (src/tasks.ts), this just asks for one.
const KEYED_METHODS = new Set([
  "initialize", "server/discover", "subscriptions/listen", "tools/call",
  "tasks/get", "tasks/update", "tasks/cancel",
]);

function requiresKey(body: unknown): boolean {
  const msgs = Array.isArray(body) ? body : [body];
  return msgs.some(
    (m) =>
      m != null &&
      typeof m === "object" &&
      typeof (m as { method?: unknown }).method === "string" &&
      KEYED_METHODS.has((m as { method: string }).method)
  );
}

function firstId(body: unknown): string | number | null {
  const m = Array.isArray(body) ? body[0] : body;
  const id = (m as { id?: unknown } | undefined)?.id;
  return typeof id === "string" || typeof id === "number" ? id : null;
}

// ---------------------------------------------------------------------------
// Static server card — built once from the live server so it never drifts
// ---------------------------------------------------------------------------

// Top-level name/description/version/serverUrl are required by agents that
// preview the card before opening a transport connection; serverInfo mirrors
// the MCP initialize payload for clients that read that shape instead.
let serverCardJson = JSON.stringify({
  name: "bulkpublish",
  description: "Model Context Protocol server for BulkPublish — lets AI assistants manage social media posts, channels, media, and analytics.",
  version: "1.0.0",
  serverUrl: `${PUBLIC_BASE}${MCP_PATH}`,
  serverInfo: { name: "bulkpublish", version: "1.0.0" },
  authentication: { required: true, type: "oauth2" },
  tools: [],
  resources: [],
  prompts: [],
});

// ---------------------------------------------------------------------------
// MCP Server Cards (SEP-2127) + AI Catalog — discovery before connecting
// ---------------------------------------------------------------------------
// A card says who the server is and where to connect, and nothing else: the
// format leaves tools, resources and prompts out on purpose, since those are
// only true for a signed-in caller. One card per endpoint, served at the
// location the extension reserves (<endpoint>/server-card), and an AI Catalog
// at the well-known path that points at both. All of it is new, read-only and
// public; no MCP request goes through any of these routes.
const SERVER_CARD_SCHEMA = "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json";
const SERVER_CARD_TYPE = "application/mcp-server-card+json";
// The name the MCP Registry knows this server by (package.json `mcpName`).
const CARD_NAME = "io.github.azeemkafridi/bulkpublish";
// The card schema caps description at 100 characters, which the handshake's
// own description exceeds, so the cards carry these shorter ones.
const CARD_DESCRIPTION =
  "Schedule and publish social media posts, manage media, and read analytics and comments.";

function remote(path: string) {
  return {
    type: "streamable-http" as const,
    url: `${PUBLIC_BASE}${path}`,
    // The SDK's list stops at the last 2025 version; 2026-07-28 is served by
    // the separate handler below (isLegacyRequest), so the card names it too.
    supportedProtocolVersions: ["2026-07-28", ...SUPPORTED_PROTOCOL_VERSIONS],
  };
}

type CardIdentity = { version: string; title?: string; description?: string; websiteUrl?: string; icons?: unknown };

function officialCard(path: string, info: CardIdentity, variant?: { name: string; title: string; description: string }): string {
  return JSON.stringify(
    {
      $schema: SERVER_CARD_SCHEMA,
      name: variant ? `${CARD_NAME}-${variant.name}` : CARD_NAME,
      version: info.version,
      description: variant ? variant.description : CARD_DESCRIPTION,
      title: variant ? variant.title : info.title ?? "BulkPublish",
      websiteUrl: info.websiteUrl ?? "https://www.bulkpublish.com",
      repository: {
        url: "https://github.com/azeemkafridi/bulkpublish-api",
        source: "github",
        subfolder: "mcp-server",
      },
      ...(info.icons ? { icons: info.icons } : {}),
      remotes: [remote(path)],
    },
    null,
    2
  );
}

const FULL_VARIANT = {
  name: "full",
  title: "BulkPublish (all tools)",
  description:
    "Every BulkPublish tool: posts, media, schedules, templates, feeds, analytics and inbox.",
};

// One card per single-network endpoint. Not in the AI catalog below, which
// keeps naming the two general endpoints only.
function networkVariant(network: Network) {
  return {
    name: network,
    title: networkTitle(network),
    // The card schema caps description at 100 characters; the longest name
    // ("Google Business Profile") keeps this at 79.
    description: `Schedule and publish ${NETWORK_NAMES[network]} posts and read their analytics.`,
  };
}

// Fallbacks until the live handshake has been read (see the .then() at the
// bottom); same idea as serverCardJson above.
let officialCardJson = officialCard(MCP_PATH, { version: "1.0.0" });
let officialFullCardJson = officialCard(MCP_FULL_PATH, { version: "1.0.0" }, FULL_VARIANT);
const networkCardJson = new Map<Network, string>(
  NETWORKS.map((n) => [n, officialCard(networkPath(n), { version: "1.0.0" }, networkVariant(n))])
);

const AI_CATALOG_JSON = JSON.stringify(
  {
    specVersion: "1.0",
    entries: [
      {
        identifier: "urn:air:bulkpublish.com:mcp:bulkpublish",
        type: SERVER_CARD_TYPE,
        url: `${PUBLIC_BASE}${MCP_PATH}/server-card`,
      },
      {
        identifier: "urn:air:bulkpublish.com:mcp:bulkpublish-full",
        type: SERVER_CARD_TYPE,
        url: `${PUBLIC_BASE}${MCP_FULL_PATH}/server-card`,
      },
    ],
  },
  null,
  2
);

// ---------------------------------------------------------------------------
// Setup page — what a person sees on opening the MCP address in a browser
// ---------------------------------------------------------------------------
// Until this existed a browser got a JSON-RPC 406 (or an event stream that
// never ended), which is also what a directory's crawler recorded as "no setup
// instructions". Shown ONLY to a GET that asks for HTML and not for an event
// stream or JSON: every MCP client's GET asks for text/event-stream, so none
// of them can land here.
function wantsSetupPage(req: Request): boolean {
  if (req.method !== "GET") return false;
  const accept = String(req.headers.accept ?? "").toLowerCase();
  return (
    accept.includes("text/html") &&
    !accept.includes("text/event-stream") &&
    !accept.includes("application/json")
  );
}

function setupPage(path: string, full: boolean): string {
  const url = `${PUBLIC_BASE}${path}`;
  const other = full
    ? `Looking for the shorter set of everyday tools? Use <code>${PUBLIC_BASE}${MCP_PATH}</code>.`
    : `Want every tool, including schedules, templates and feeds? Use <code>${PUBLIC_BASE}${MCP_FULL_PATH}</code>.`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connect BulkPublish to your AI assistant</title>
<meta name="description" content="How to add the BulkPublish MCP server to Claude, ChatGPT, Cursor, Grok and other assistants.">
<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="alternate" type="${SERVER_CARD_TYPE}" href="${url}/server-card">
<style>
  :root { color-scheme: light dark; --fg:#1a1a1a; --muted:#5c5c5c; --bg:#fff; --card:#f6f6f4; --line:#e3e3df; --accent:#ff5601; }
  @media (prefers-color-scheme: dark) { :root { --fg:#f2f2f0; --muted:#a8a8a3; --bg:#141413; --card:#1f1f1d; --line:#33332f; } }
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--fg); background: var(--bg); max-width: 44rem; margin: 3rem auto; padding: 0 1rem; line-height: 1.55; }
  h1 { font-size: 1.7rem; margin: 0 0 .4rem; } h2 { font-size: 1.1rem; margin: 2rem 0 .5rem; }
  p, li { color: var(--fg); } .muted { color: var(--muted); }
  code { background: var(--card); border: 1px solid var(--line); border-radius: 6px; padding: .1rem .35rem; font-size: .92em; word-break: break-all; }
  .url { display: block; padding: .7rem .9rem; margin: .6rem 0; font-size: 1rem; }
  a { color: var(--accent); } ol, ul { padding-left: 1.2rem; } li { margin: .3rem 0; }
</style>
</head>
<body>
<h1>Connect BulkPublish to your AI assistant</h1>
<p class="muted">BulkPublish schedules and publishes social media posts to your connected accounts. This address is its MCP server: add it to an assistant and you can draft, schedule and publish posts, manage media, and read analytics by asking.</p>

<h2>Server address</h2>
<code class="url">${url}</code>
<p class="muted">Remote MCP server (Streamable HTTP). ${other}</p>

<h2>Sign in</h2>
<p>Your assistant opens a BulkPublish sign-in page the first time it connects (OAuth). Paste an API key from <a href="https://app.bulkpublish.com/developer">your BulkPublish account</a> there and approve. You need a BulkPublish account with at least one social account connected.</p>

<h2>Add it to your assistant</h2>
<ul>
  <li><strong>Claude:</strong> install it from the <a href="https://claude.ai/directory/bulkpublish">Claude directory</a>, or add a custom connector with the address above.</li>
  <li><strong>ChatGPT:</strong> open <a href="https://chatgpt.com/plugins/plugin_asdk_app_6aa1e36d0a108191b38d12b95e3d5568">BulkPublish in ChatGPT</a> and connect.</li>
  <li><strong>Cursor:</strong> install it from the <a href="https://cursor.com/marketplace/bulkpublish">Cursor Marketplace</a>.</li>
  <li><strong>Grok:</strong> add it from <a href="https://x.ai/bot/plugin/74890828">Grok Bot plugins</a>, or create a custom connector with the address above.</li>
  <li><strong>Any other MCP client:</strong> add a remote server with the address above and sign in when asked.</li>
</ul>
<p>Step-by-step guides for each assistant are at <a href="https://www.bulkpublish.com/integrations/">bulkpublish.com/integrations</a>.</p>

<h2>Check that it works</h2>
<p>Ask your assistant: <em>&ldquo;List my connected BulkPublish channels.&rdquo;</em> It should answer with your social accounts. Then try <em>&ldquo;Draft a post for LinkedIn about our launch&rdquo;</em>. Posts are saved as drafts unless you ask for a time, and the assistant asks before publishing anything.</p>

<h2>Help</h2>
<p><a href="https://help.bulkpublish.com">Help center</a> &middot; <a href="https://www.bulkpublish.com/privacy/">Privacy</a> &middot; <a href="https://www.bulkpublish.com/terms/">Terms</a> &middot; <a href="https://www.bulkpublish.com">bulkpublish.com</a></p>
</body>
</html>`;
}

// The same page for a single-network endpoint, about that network. A separate
// function so the two general pages stay exactly as they were.
function networkSetupPage(network: Network): string {
  const N = NETWORK_NAMES[network];
  const url = `${PUBLIC_BASE}${networkPath(network)}`;
  const general = setupPage(MCP_PATH, false);
  const head = general.slice(0, general.indexOf("<body>"))
    .replace("<title>Connect BulkPublish to your AI assistant</title>", `<title>Connect BulkPublish for ${N} to your AI assistant</title>`)
    .replace(
      'content="How to add the BulkPublish MCP server to Claude, ChatGPT, Cursor, Grok and other assistants."',
      `content="How to add the BulkPublish MCP server for ${N} to Claude, ChatGPT, Cursor, Grok and other assistants."`
    )
    .replace(`href="${PUBLIC_BASE}${MCP_PATH}/server-card"`, `href="${url}/server-card"`);
  return `${head}<body>
<h1>Connect BulkPublish for ${N} to your AI assistant</h1>
<p class="muted">BulkPublish schedules and publishes posts to your connected ${N} accounts. This address is its MCP server for ${N}: add it to an assistant and you can draft, schedule and publish ${N} posts, manage media, and read ${N} analytics by asking. It only works with your ${N} accounts.</p>

<h2>Server address</h2>
<code class="url">${url}</code>
<p class="muted">Remote MCP server (Streamable HTTP). For every network in one place, use <code>${PUBLIC_BASE}${MCP_PATH}</code>.</p>

<h2>Sign in</h2>
<p>Your assistant opens a BulkPublish sign-in page the first time it connects (OAuth). Paste an API key from <a href="https://app.bulkpublish.com/developer">your BulkPublish account</a> there and approve. You need a BulkPublish account with at least one ${N} account connected.</p>

<h2>Add it to your assistant</h2>
<p>In Claude, ChatGPT, Cursor, Grok or any other MCP client, add a custom connector (a remote MCP server) with the address above and sign in when asked. Step-by-step guides for each assistant are at <a href="https://www.bulkpublish.com/integrations/">bulkpublish.com/integrations</a>.</p>

<h2>Check that it works</h2>
<p>Ask your assistant: <em>&ldquo;List my connected ${N} accounts in BulkPublish.&rdquo;</em> It should answer with your ${N} accounts only. Then try <em>&ldquo;Draft a ${N} post about our launch&rdquo;</em>. Posts are saved as drafts unless you ask for a time, and the assistant asks before publishing anything.</p>

<h2>Help</h2>
<p><a href="https://help.bulkpublish.com">Help center</a> &middot; <a href="https://www.bulkpublish.com/privacy/">Privacy</a> &middot; <a href="https://www.bulkpublish.com/terms/">Terms</a> &middot; <a href="https://www.bulkpublish.com">bulkpublish.com</a></p>
</body>
</html>`;
}

function setupPageHandler(path: string, full: boolean, network?: Network) {
  const html = network ? networkSetupPage(network) : setupPage(path, full);
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!wantsSetupPage(req)) return next();
    res
      .status(200)
      .set("Cache-Control", "public, max-age=300")
      .set("Vary", "Accept")
      .set("Link", `<${PUBLIC_BASE}${path}/server-card>; rel="alternate"; type="${SERVER_CARD_TYPE}"`)
      .type("html")
      .send(html);
  };
}

async function buildServerCard(): Promise<string> {
  const server = createServer({ profile: TOOL_PROFILE });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "card-builder", version: "1.0.0" });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
  try {
    const info = client.getServerVersion() ?? { name: "bulkpublish", version: "1.0.0" };
    const { tools } = await client.listTools();
    let resources: Array<{ uri: string; name?: string; mimeType?: string }> = [];
    try {
      const r = await client.listResources();
      resources = (r.resources ?? []).map((x) => ({ uri: x.uri, name: x.name, mimeType: x.mimeType }));
    } catch {
      /* host may not list resources */
    }
    const { prompts } = await client.listPrompts();
    // The card is the one thing readable before signing in, so it carries the
    // same title, description, website, icon and instructions the handshake
    // announces. Fields the server does not set are simply left out.
    const instructions = client.getInstructions();
    officialCardJson = officialCard(MCP_PATH, info as CardIdentity);
    officialFullCardJson = officialCard(MCP_FULL_PATH, info as CardIdentity, FULL_VARIANT);
    for (const n of NETWORKS) networkCardJson.set(n, officialCard(networkPath(n), info as CardIdentity, networkVariant(n)));
    return JSON.stringify(
      {
        name: info.name,
        ...(info.title && { title: info.title }),
        description: info.description ?? "Model Context Protocol server for BulkPublish — lets AI assistants manage social media posts, channels, media, and analytics.",
        version: info.version,
        ...(info.websiteUrl && { websiteUrl: info.websiteUrl }),
        ...(info.icons && { icons: info.icons }),
        serverUrl: `${PUBLIC_BASE}${MCP_PATH}`,
        // Same connection details as the official card below, for a reader of
        // this older document that looks for them under the standard key.
        remotes: [remote(MCP_PATH)],
        serverInfo: info,
        ...(instructions && { instructions }),
        authentication: { required: true, type: "oauth2" },
        tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })),
        resources,
        prompts: prompts.map((p) => ({ name: p.name, title: p.title, description: p.description, arguments: p.arguments })),
      },
      null,
      2
    );
  } finally {
    await client.close();
    await server.close();
  }
}

// ---------------------------------------------------------------------------
// MCP request handler (stateless: fresh server + transport per request; the
// tool definitions behind every server are built once, see createServerFactory)
// ---------------------------------------------------------------------------

// Built when the process starts, not on the first request: if an SDK upgrade
// ever breaks createServerFactory, the new container fails its health check and
// the old one keeps serving.
const serverFactories: Record<ToolProfile, ReturnType<typeof createServerFactory>> = {
  core: createServerFactory({ profile: "core", hosted: true }),
  inbox: createServerFactory({ profile: "inbox", hosted: true }),
  full: createServerFactory({ profile: "full", hosted: true }),
};

// What an MCP route serves: a profile, or a profile narrowed to one network
// (the /mcp/<network> endpoints, built on the same profile as /mcp).
type Endpoint = { key: string; build: ReturnType<typeof createServerFactory> };
const profileEndpoint = (profile: ToolProfile): Endpoint => ({ key: profile, build: serverFactories[profile] });
const networkEndpoints = new Map<Network, Endpoint>(
  NETWORKS.map((network) => [
    network,
    { key: `${TOOL_PROFILE}:${network}`, build: createServerFactory({ profile: TOOL_PROFILE, hosted: true, network }) },
  ])
);

// One strict 2026-07-28 handler per endpoint. `legacy: "reject"` because older
// requests never reach it (handleMcp routes them to the wiring below); a fresh
// server is still built per request by the factory, as on the legacy path.
const modernHandlers = new Map<string, ReturnType<typeof toNodeHandler>>();
function modernHandler(endpoint: Endpoint): ReturnType<typeof toNodeHandler> {
  let h = modernHandlers.get(endpoint.key);
  if (!h) {
    // Tasks need a store every request can reach (MCP_TASKS_REDIS_URL); with
    // none configured the server simply never answers with a task.
    const tasks = hostedTaskStore() ?? undefined;
    const mcp: McpHttpHandler = createMcpHandler(() => endpoint.build({ tasks }), {
      legacy: "reject",
      onerror: (err) => console.error("MCP 2026-07-28 handler error:", err),
    });
    h = toNodeHandler(mcp);
    modernHandlers.set(endpoint.key, h);
  }
  return h;
}

function mcpHandler(endpoint: Endpoint, resourceMetadataUrl: string) {
  return (req: Request, res: Response) => handleMcp(req, res, endpoint, resourceMetadataUrl);
}

async function handleMcp(
  req: Request,
  res: Response,
  endpoint: Endpoint,
  resourceMetadataUrl: string
): Promise<void> {
  const body = req.method === "POST" ? req.body : undefined;
  const apiKey = await resolveApiKey(req);

  if (req.method === "POST" && requiresKey(body) && !apiKey) {
    res
      .status(401)
      .set("WWW-Authenticate", `Bearer resource_metadata="${resourceMetadataUrl}"`)
      .json({
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message:
            "Authorization required. Connect via OAuth to sign in to BulkPublish.",
        },
        id: firstId(body),
      });
    return;
  }

  // Protocol 2026-07-28 requests carry their version in a per-request
  // envelope; everything else (every client released before it) is "legacy"
  // and keeps the exact wiring below that the directories approved. The SDK's
  // own classifier decides, so this split can never disagree with the modern
  // handler about which requests are its own.
  let legacy: boolean;
  try {
    legacy = await isLegacyRequest(await toWebRequest(req, body), body);
  } catch (err) {
    console.error("MCP request could not be classified:", err);
    if (!res.headersSent) res.status(400).end();
    return;
  }
  if (!legacy) {
    try {
      await requestContext.run({ apiKey }, () => modernHandler(endpoint)(req, res, body));
    } catch (err) {
      console.error("MCP request error (2026-07-28):", err);
      if (!res.headersSent) res.status(500).end();
    }
    return;
  }

  const server = endpoint.build();
  const transport = new NodeStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await requestContext.run({ apiKey }, () => transport.handleRequest(req, res, body));
  } catch (err) {
    console.error("MCP request error:", err);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error" },
        id: firstId(body),
      });
    }
  }
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------

const app = express();
app.disable("x-powered-by");
// One reverse proxy (Traefik) sits in front of this process and sets
// X-Forwarded-For to the caller's address. Without this, req.ip is the proxy's
// address, so the per-IP rate limits mcpAuthRouter puts on /authorize,
// /register, /token and /revoke put EVERY OAuth client into one shared bucket
// (e.g. /register allows 20 per hour for the whole world). Trust exactly one
// hop: the rightmost X-Forwarded-For entry is the one the proxy wrote, so a
// client cannot choose its own bucket by sending the header itself.
app.set("trust proxy", 1);
// While draining (see the SIGTERM handler at the bottom) every response asks the
// proxy to drop its pooled connection, so the next request reaches the new container.
let draining = false;
app.use((_req: Request, res: Response, next: NextFunction) => {
  if (draining) res.setHeader("Connection", "close");
  next();
});
// gzip every response — most importantly the widget HTML payloads from
// resources/read (~350 KB each, 5 widgets = ~1.75 MB uncompressed). Compresses
// to ~70 KB per widget, which stays well clear of any upstream/proxy payload
// caps. Threshold 1 KB skips small JSON-RPC error responses where compression
// would add overhead. SSE responses are left alone so streaming still works.
app.use(
  compression({
    threshold: 1024,
    filter: (req, res) => {
      const ct = String(res.getHeader("Content-Type") ?? "");
      if (ct.startsWith("text/event-stream")) return false;
      return compression.filter(req, res);
    },
  })
);
app.use(express.json({ limit: "8mb" }));
app.use(express.urlencoded({ extended: true }));

// CORS (browser-based MCP clients / playgrounds)
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader("Access-Control-Allow-Origin", (req.headers.origin as string) ?? "*");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-BulkPublish-Key, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID"
  );
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  // Note: no Mcp-Session-Id here — this server is stateless
  // (sessionIdGenerator: undefined) and never emits that header.
  res.setHeader("Access-Control-Expose-Headers", "WWW-Authenticate");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

// OpenAI Apps domain verification — serve the challenge token at the origin-root
// well-known URL so the Apps SDK can confirm we control this host. Placed before
// the OAuth router so it resolves directly. Not a secret: it only proves control
// of this domain (like a search-console verification file). Override via env if
// OpenAI re-issues a token.
//
// The token is re-issued per submission attempt, and a stale one fails with
// "Challenge endpoint did not return the expected token" while everything else
// looks healthy — the endpoint still answers 200. Re-read it from the dashboard
// (Domain verification → Token) whenever verification fails, and note that
// marketing/public/.well-known/openai-apps-challenge in the bulk-publish repo is
// a SECOND copy, serving www.bulkpublish.com; update both or they disagree.
// Current token issued 2026-09-10 for the v1.32.0 submission.
const OPENAI_APPS_CHALLENGE =
  process.env.OPENAI_APPS_CHALLENGE_TOKEN ||
  "h7dXFzJq_HTWHnVW8a4R1FP7WsMKqewvPQUugtLp09s";
app.get(
  "/.well-known/openai-apps-challenge",
  (_req: Request, res: Response) => {
    res.type("text/plain").send(OPENAI_APPS_CHALLENGE);
  }
);

// RFC 9207: advertise that our authorization responses carry `iss` (we always
// set it — see handleConsent). The SDK's router builds the metadata document
// itself and has no hook for extra fields, so augment its JSON on the way out.
// Registered BEFORE mcpAuthRouter because Express runs matching handlers in
// registration order. With MANAGED_AUTH on, managedAuthMetadata also lists the
// jwt-bearer grant and Client ID Metadata Document support (src/managed-auth.ts);
// with it off the document is exactly what it was. Always a copy: the router
// hands the same object to every request.
app.get(
  ["/.well-known/oauth-authorization-server", "/.well-known/oauth-authorization-server/*splat"],
  (_req: Request, res: Response, next: NextFunction) => {
    const json = res.json.bind(res);
    res.json = (body: unknown) => {
      if (body && typeof body === "object" && "issuer" in body) {
        return json(
          managedAuthMetadata({
            ...(body as Record<string, unknown>),
            authorization_response_iss_parameter_supported: true,
          })
        );
      }
      return json(body);
    };
    next();
  }
);

// RFC 9728 root fallback: mcpAuthRouter only registers the path-suffixed
// /.well-known/oauth-protected-resource/mcp (resource = PUBLIC_BASE + /mcp).
// Clients that never see our 401 challenge during connect (Grok Bot connects
// through anonymous initialize/tools-list, both 200) have no resource_metadata
// hint and fall back to the BARE root path, which 404'd — so they showed
// "didn't provide a sign-in link" instead of starting OAuth. Alias the root to
// the suffixed route by URL-rewrite so the two documents can never drift.
// Registered BEFORE mcpAuthRouter (Express matches in registration order).
app.get("/.well-known/oauth-protected-resource", (req: Request, _res: Response, next: NextFunction) => {
  req.url = `/.well-known/oauth-protected-resource${MCP_PATH}`;
  next();
});

// The /mcp/full document is the /mcp one with its own `resource`, rewritten on
// the way out (the same trick as the iss field above) so the two can never
// drift apart in anything else. Registered BEFORE mcpAuthRouter.
app.get(`/.well-known/oauth-protected-resource${MCP_FULL_PATH}`, (req: Request, res: Response, next: NextFunction) => {
  const json = res.json.bind(res);
  res.json = (body: unknown) => {
    // A copy, never an edit: the router builds this document once and hands
    // the same object to every request, so editing it would make /mcp's own
    // document name /mcp/full from then on.
    if (body && typeof body === "object" && "resource" in body) {
      return json({ ...(body as Record<string, unknown>), resource: `${PUBLIC_BASE}${MCP_FULL_PATH}` });
    }
    return json(body);
  };
  req.url = `/.well-known/oauth-protected-resource${MCP_PATH}`;
  next();
});

// Each single-network endpoint gets the same treatment: the /mcp document with
// its own `resource` (a client checks that it names the URL it connected to)
// and a resource_name naming the network. Registered BEFORE mcpAuthRouter.
for (const network of NETWORKS) {
  const path = networkPath(network);
  app.get(`/.well-known/oauth-protected-resource${path}`, (req: Request, res: Response, next: NextFunction) => {
    const json = res.json.bind(res);
    res.json = (body: unknown) => {
      // A copy, never an edit (see the /mcp/full route above).
      if (body && typeof body === "object" && "resource" in body) {
        return json({ ...(body as Record<string, unknown>), resource: `${PUBLIC_BASE}${path}`, resource_name: networkTitle(network) });
      }
      return json(body);
    };
    req.url = `/.well-known/oauth-protected-resource${MCP_PATH}`;
    next();
  });
}

// Enterprise-managed authorization: the jwt-bearer grant on /token. Every other
// grant falls through to the SDK's token handler below, and so does this one
// while MANAGED_AUTH is off. Registered BEFORE mcpAuthRouter.
app.post("/token", managedAuthTokenHandler(PUBLIC_BASE));

// OAuth 2.1 server: /.well-known/oauth-authorization-server, /.well-known/
// oauth-protected-resource, /authorize, /token, /register, /revoke.
app.use(
  mcpAuthRouter({
    provider: oauthProvider,
    issuerUrl: new URL(PUBLIC_BASE),
    baseUrl: new URL(PUBLIC_BASE),
    resourceServerUrl: new URL(`${PUBLIC_BASE}${MCP_PATH}`),
    scopesSupported: ["bulkpublish"],
    resourceName: "BulkPublish",
  })
);

// Consent form POST (renders/validates inside src/oauth.ts).
app.post("/oauth/consent", handleConsent);

app.get("/.well-known/mcp/server-card.json", (_req: Request, res: Response) => {
  res.set("Cache-Control", "public, max-age=300").type("application/json").send(serverCardJson);
});

// MCP Server Cards at the reserved <endpoint>/server-card location, plus the
// bare well-known spelling some crawlers try. Distinct paths from /mcp and
// /mcp/full themselves, so the MCP handlers never see these requests.
function sendCard(get: () => string) {
  return (_req: Request, res: Response) => {
    res.set("Cache-Control", "public, max-age=300").type(SERVER_CARD_TYPE).send(get());
  };
}
app.get([`${MCP_PATH}/server-card`, "/.well-known/mcp-server-card"], sendCard(() => officialCardJson));
app.get(`${MCP_FULL_PATH}/server-card`, sendCard(() => officialFullCardJson));
for (const network of NETWORKS) {
  app.get(`${networkPath(network)}/server-card`, sendCard(() => networkCardJson.get(network)!));
}

app.get("/.well-known/ai-catalog.json", (_req: Request, res: Response) => {
  res.set("Cache-Control", "public, max-age=300").type("application/ai-catalog+json").send(AI_CATALOG_JSON);
});

// Square brand icon (same mark as the webapp/marketing favicon.svg). Served so
// the connector directory's favicon fetch against mcp.bulkpublish.com — and
// tool-call icons — resolve to the BulkPublish logo instead of a blank globe.
const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 900" fill="none"><path transform="translate(67,213)" d="M69.009 125.779V0H0V258.784C0.116251 304.915 19.0112 348.279 54.3126 379.37C89.3259 410.208 136.018 425.268 186.756 425.268C250.52 425.268 305.156 385.755 335.582 359.846C340.104 355.995 344.417 352.158 348.495 348.4V473.568H417.504V348.4C421.583 352.158 425.896 355.995 430.418 359.846C460.844 385.755 515.48 425.268 579.244 425.268C629.982 425.268 676.674 410.208 711.687 379.37C747.098 348.182 766 304.644 766 258.352C766 212.061 747.098 168.523 711.687 137.335C676.674 106.497 629.982 91.4369 579.244 91.4369C515.48 91.4369 460.844 130.95 430.418 156.859C413.37 171.376 399.302 185.695 389.523 196.318C387.106 198.945 384.926 201.373 383 203.556C381.074 201.373 378.894 198.945 376.477 196.318C366.698 185.695 352.63 171.376 335.582 156.859C305.156 130.95 250.52 91.4369 186.756 91.4369C142.821 91.4369 101.921 102.729 69.009 125.779ZM69.009 258.784V258.352C69.009 204.28 112.199 160.446 186.756 160.446C260.159 160.446 336.599 255.344 338.949 258.283L338.896 258.352L338.949 258.421C336.608 261.35 260.164 356.259 186.756 356.259C121.519 356.259 80.2971 322.699 71.0105 278.084C69.7116 271.846 69.0377 265.392 69.009 258.784ZM427.049 258.283C429.392 255.352 505.838 160.446 579.244 160.446C653.801 160.446 696.991 204.28 696.991 258.352C696.991 312.425 653.801 356.259 579.244 356.259C505.833 356.259 429.384 261.341 427.049 258.421L427.104 258.352L427.049 258.283Z" fill="url(#bp_fav)"/><defs><linearGradient id="bp_fav" x1="0" y1="244" x2="766" y2="550" gradientUnits="userSpaceOnUse"><stop stop-color="#FF5601"/><stop offset="1" stop-color="#FF7834"/></linearGradient></defs></svg>`;

// 32x32 raster of the same mark. Google's faviconV2 — which the connector
// directory + tool-call icons use — needs a raster favicon; an SVG alone yields
// a blank globe. (Same bytes as webapp/marketing public/favicon.ico.)
const FAVICON_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAMAAABEpIrGAAAA/FBMVEUAAAAAAACHh4dFRUUSEhIjIyPi4uIAAADExMQAAAAAAAAAAADw8PA0NDS1tbUAAAClpaVmZmYAAADx8fEAAABmZmaWlpZWVlZ2dnYSEhK2trZ3d3empqYuDBdnZ2dBEUF1HT3HMnCUJV1qG0k9DxxdGUuJJXmXl5chCSIfCA3ROMnRM125Ll6gJ118IXRKEiAfCA6FIlN6IGh3HUfLNI4/EDBaFjNMFDMPBAnHM3QgCBNcGEYfCBMuCxy2MKr////kOpjmO6fkOpnmO6jnPLfnPLbpPcbjOpLrPtbuQOzfN3HiOYviOYneN2rjOpHlO6DnPK/oPL7qPc7gOHk0vSv5AAAAP3RSTlPlAPLr5uj8rPg511b+6ver9e5y/XPv9O3w5/fw9eru6/L89fDr7vPz6Oj8/vr38u3o9PLy/Ovv7ef86O7o6vhIdwIeAAABA0lEQVR42n3T124DIRAF0DvLFm+PHSd2eu+995Dee/7/XyIttrOsB84DQozQZUYCRGEQgRfERKAmLJqEGFYhAljp5dRRPPREKPOlUgNPyC4XrHHZ5YAzkkhpzRiS/wQYtaKUFesS+nlFZUC1MmhMqMMxZfidBoVKQlVanI8CnQyXH0IdwHCxG+MTPACCHUWrdJqo1xgSehlOZQhJ1m556pabinaW+HoPwkXFpIeqiWkoU+DNv8zMzp0tLF4+L4O18v77dnV9//C0CoO19Y2Pz6/vn00YbG1j5+b2bhcWe4/7B9BE0By+Hll/Bo5PTlGWI4Tu/AJlMagBiwaBKM7Bi/KQ6A82EjDunK7k5QAAAABJRU5ErkJggg==",
  "base64"
);

app.get("/favicon.svg", (_req: Request, res: Response) => {
  res.set("Cache-Control", "public, max-age=86400").type("image/svg+xml").send(FAVICON_SVG);
});
app.get(["/favicon.ico", "/favicon.png"], (_req: Request, res: Response) => {
  res.set("Cache-Control", "public, max-age=86400").type("image/png").send(FAVICON_PNG);
});

// Links get pasted with junk stuck to the end ("/mcp`" arrived as /mcp%60,
// also "/mcp)", "/mcp."). Anything glued straight onto /mcp, with no slash,
// goes to the real endpoint. /mcp/... is left alone: /mcp/full,
// /mcp/server-card and /mcp/<network> are real routes. 308 keeps a POST a POST.
app.use((req: Request, res: Response, next: NextFunction) => {
  if (!/^\/mcp[^/]+$/i.test(req.path)) return next();
  const qs = req.originalUrl.indexOf("?");
  const query = qs === -1 ? "" : req.originalUrl.slice(qs);
  res.redirect(req.method === "GET" || req.method === "HEAD" ? 301 : 308, MCP_PATH + query);
});

app.get("/health", (_req: Request, res: Response) => {
  res.json({ ok: true, service: "bulkpublish-mcp", transport: "streamable-http", mcp: MCP_PATH });
});

// Minimal landing page — carries <link rel="icon"> so favicon crawlers
// (incl. the one the connector directory uses) discover our brand mark.
app.get("/", (_req: Request, res: Response) => {
  res
    .type("html")
    .send(
      `<!doctype html><meta charset="utf-8"><title>BulkPublish MCP</title>` +
        `<link rel="icon" href="/favicon.ico" sizes="32x32">` +
        `<link rel="icon" type="image/svg+xml" href="/favicon.svg">` +
        `<body style="font-family:system-ui,sans-serif;max-width:40rem;margin:3rem auto;padding:0 1rem;color:#1a1a1a">` +
        `<h1>BulkPublish MCP</h1><p>Streamable HTTP MCP server at <code>/mcp</code> (OAuth 2.0). ` +
        `Learn more at <a href="https://www.bulkpublish.com">bulkpublish.com</a>.</p></body>`
    );
});

// The MCP SDK's StreamableHTTPServerTransport requires every request to advertise
// BOTH `application/json` AND `text/event-stream` in Accept, otherwise it returns
// 406 "Not Acceptable". OpenAI's app scanner (and a lot of curl-style probes)
// send only one of those, which surfaces in the OpenAI dashboard as
// "Tool scan failed: Internal service error". Normalize the header here so any
// reasonable Accept passes through to the SDK. We only touch /mcp and /; the
// well-known and health endpoints aren't affected.
function normalizeMcpAccept(req: Request, _res: Response, next: NextFunction): void {
  const accept = String(req.headers.accept ?? "").toLowerCase();
  const wantsJson = accept.includes("application/json") || accept.includes("*/*") || accept === "";
  const wantsSse = accept.includes("text/event-stream");
  if (wantsJson || wantsSse) {
    const normalized = "application/json, text/event-stream";
    req.headers.accept = normalized;
    // SDK ≥1.26 converts the Node request to a web-standard Request via
    // @hono/node-server's getRequestListener, which builds the Header map from
    // req.rawHeaders — NOT req.headers — so the mutation above alone no longer
    // reaches the transport's Accept check. Rewrite rawHeaders too (replace any
    // existing Accept entry, else append one).
    let replaced = false;
    for (let i = 0; i < req.rawHeaders.length; i += 2) {
      if (req.rawHeaders[i].toLowerCase() === "accept") {
        req.rawHeaders[i + 1] = normalized;
        replaced = true;
      }
    }
    if (!replaced) req.rawHeaders.push("Accept", normalized);
  }
  next();
}

app.all(MCP_PATH, setupPageHandler(MCP_PATH, false), normalizeMcpAccept, mcpHandler(profileEndpoint(TOOL_PROFILE), RESOURCE_METADATA_URL));
app.all(MCP_FULL_PATH, setupPageHandler(MCP_FULL_PATH, true), normalizeMcpAccept, mcpHandler(profileEndpoint("full"), FULL_RESOURCE_METADATA_URL));
for (const network of NETWORKS) {
  const path = networkPath(network);
  app.all(
    path,
    setupPageHandler(path, false, network),
    normalizeMcpAccept,
    mcpHandler(networkEndpoints.get(network)!, networkResourceMetadataUrl(network))
  );
}
app.post("/", normalizeMcpAccept, mcpHandler(profileEndpoint(TOOL_PROFILE), RESOURCE_METADATA_URL));

buildServerCard()
  .then((json) => {
    serverCardJson = json;
  })
  .catch((err) => console.error("Failed to build server card (serving fallback):", err))
  .finally(() => {
    const server = app.listen(PORT, () => {
      console.error(
        `BulkPublish MCP (Streamable HTTP + OAuth) on :${PORT}${MCP_PATH} — issuer ${PUBLIC_BASE}`
      );
    });

    // Zero-downtime shutdown. A deploy starts the new container, waits for its
    // health check, then sends this one SIGTERM while the swarm is still taking
    // it out of the load balancer. Exiting at once dropped the requests that
    // landed in that gap (measured 2026-11-23). Keep serving for
    // SHUTDOWN_DRAIN_MS, stop accepting, let in-flight requests finish (open
    // SSE streams are cut at the close timeout), then exit.
    const DRAIN_MS = Number(process.env.SHUTDOWN_DRAIN_MS ?? 5000);
    const CLOSE_TIMEOUT_MS = Number(process.env.SHUTDOWN_CLOSE_TIMEOUT_MS ?? 20000);
    process.on("SIGTERM", () => {
      if (draining) return;
      draining = true;
      console.error(`SIGTERM: serving ${DRAIN_MS}ms more, then closing`);
      setTimeout(() => {
        server.close(() => process.exit(0));
        server.closeIdleConnections();
        setTimeout(() => process.exit(0), CLOSE_TIMEOUT_MS).unref();
      }, DRAIN_MS);
    });
  });
