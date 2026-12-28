// Single-network endpoints (/mcp/instagram, …): what they serve, what they
// refuse, and that none of it reaches the general server. Tool calls run against
// a stand-in API that records every request, so a refusal is proven by the
// write that never arrived.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";

const requests: string[] = [];
const CHANNELS = [
  { id: 1, platform: "instagram", accountName: "Acme IG" },
  { id: 2, platform: "linkedin", accountName: "Acme LI" },
  { id: 3, platform: "instagram", accountName: "Acme IG 2" },
];
const POSTS: Record<number, { id: number; status?: string; postPlatforms: Array<{ id: number; platform: string; channelId: number }> }> = {
  10: { id: 10, status: "published", postPlatforms: [{ id: 100, platform: "instagram", channelId: 1 }] },
  11: { id: 11, postPlatforms: [{ id: 110, platform: "instagram", channelId: 1 }, { id: 111, platform: "linkedin", channelId: 2 }] },
  12: { id: 12, postPlatforms: [{ id: 120, platform: "linkedin", channelId: 2 }] },
};

const api = http.createServer((req, res) => {
  const url = req.url ?? "";
  requests.push(`${req.method} ${url}`);
  const send = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(body));
  };
  const path = url.split("?")[0];
  let m: RegExpMatchArray | null;
  if (req.method === "GET" && path === "/api/channels") return send(200, { channels: CHANNELS });
  if (req.method === "GET" && (m = path.match(/^\/api\/channels\/(\d+)$/))) {
    return m[1] === "99" ? send(200, { channel: { id: 99, platform: "x" } }) : send(404, { error: "Channel not found" });
  }
  if (req.method === "GET" && path === "/api/posts") {
    return send(200, { posts: Object.values(POSTS), total: 3, page: 1, limit: 20, totalPages: 1 });
  }
  if (req.method === "GET" && (m = path.match(/^\/api\/posts\/(\d+)$/))) {
    const p = POSTS[Number(m[1])];
    return p ? send(200, p) : send(404, { error: { message: "Post not found", code: "NOT_FOUND" } });
  }
  if (req.method === "GET" && (m = path.match(/^\/api\/posts\/(\d+)\/metrics$/))) {
    return send(200, {
      postId: Number(m[1]),
      platforms: [
        { platform: "instagram", linkClicks: 2, latest: { impressions: 10, likes: 1, comments: 0, shares: 0, clicks: 0, videoViews: 0 } },
        { platform: "linkedin", linkClicks: 5, latest: { impressions: 90, likes: 9, comments: 3, shares: 1, clicks: 4, videoViews: 0 } },
      ],
      totals: { impressions: 100, likes: 10, comments: 3, shares: 1, clicks: 4, videoViews: 0, linkClicks: 7 },
    });
  }
  if (req.method === "GET" && path.startsWith("/api/analytics/")) return send(200, { echoed: url });
  if (req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => send(200, { id: 77, status: "draft", received: body ? JSON.parse(body) : null, postPlatforms: [] }));
    return;
  }
  send(200, {});
});
await new Promise<void>((r) => api.listen(0, "127.0.0.1", () => r()));
process.env.BULKPUBLISH_BASE_URL = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
process.env.BULKPUBLISH_API_KEY = "bp_test";

const { InMemoryTransport } = await import("@modelcontextprotocol/server");
const { Client } = await import("@modelcontextprotocol/client");
const { createServer, createServerFactory, CORE_TOOLS, INBOX_TOOLS, TOOL_ANNOTATIONS } = await import("../src/index.ts");
const net = await import("../src/network.ts");
const { NETWORKS, NETWORK_NAMES, scopeData, scopePath, scopeListing, servesOnNetwork, networkFromResource, isNetwork } = net;

after(() => {
  api.close();
  api.closeAllConnections();
});

type Opts = Parameters<typeof createServer>[0];
async function connect(opts: Opts) {
  const server = createServer(opts);
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "1" });
  await Promise.all([client.connect(a), server.connect(b)]);
  return client;
}
const text = (r: any): string => r.content?.[0]?.text ?? "";
const json = (r: any): any => JSON.parse(text(r));

let ig: Awaited<ReturnType<typeof connect>>;
let general: Awaited<ReturnType<typeof connect>>;
before(async () => {
  ig = await connect({ profile: "inbox", hosted: true, network: "instagram" });
  general = await connect({ profile: "inbox", hosted: true });
});

async function call(client: typeof ig, name: string, args: Record<string, unknown> = {}) {
  requests.length = 0;
  return client.callTool({ name, arguments: args });
}

// --- What each endpoint is -------------------------------------------------

test("there is one endpoint per published platform, and none for a dark one", () => {
  assert.equal(NETWORKS.length, 25);
  assert.ok(NETWORKS.includes("gmb") && NETWORKS.includes("shopify") && NETWORKS.includes("webflow") && NETWORKS.includes("dribbble"));
  for (const n of ["wordpress", "wpcom", "ghost", "devto", "blogger", "lemmy", "website"]) assert.equal(isNetwork(n), true, n);
  for (const dark of ["whatsapp", "hashnode", "wix", "reddit", "full", "server-card"]) assert.equal(isNetwork(dark), false, dark);
});

test("a network endpoint introduces itself as that network's", async () => {
  const info = ig.getServerVersion()!;
  assert.equal(info.name, "bulkpublish-instagram");
  assert.equal(info.title, "BulkPublish for Instagram");
  assert.match(info.description ?? "", /Instagram/);
  assert.match(ig.getInstructions() ?? "", /^BulkPublish for Instagram /);
  assert.match(ig.getInstructions() ?? "", /only works with Instagram/);
  // The general server is untouched.
  assert.equal(general.getServerVersion()!.name, "bulkpublish");
  assert.doesNotMatch(general.getInstructions() ?? "", /only works with/);
});

for (const profile of ["core", "inbox"] as const) {
  test(`${profile}: every network serves a subset of the profile, annotated, pointing at nothing it lacks`, async () => {
    const inProfile = new Set(profile === "core" ? CORE_TOOLS : [...CORE_TOOLS, ...INBOX_TOOLS]);
    const known = Object.keys(TOOL_ANNOTATIONS);
    for (const network of NETWORKS) {
      const client = await connect({ profile, hosted: true, network });
      const { tools } = await client.listTools();
      const names = new Set(tools.map((t) => t.name));
      assert.ok(names.has("list_channels") && names.has("create_post") && names.has("get_analytics"), network);
      for (const t of tools) {
        assert.ok(inProfile.has(t.name), `${network}: ${t.name} is not in ${profile}`);
        assert.ok(servesOnNetwork(t.name, network), `${network}: ${t.name} listed but not served there`);
        assert.equal(typeof t.annotations?.readOnlyHint, "boolean", `${network}/${t.name}`);
        const json = JSON.stringify(t);
        for (const other of known) {
          if (other !== t.name && !names.has(other)) {
            assert.doesNotMatch(json, new RegExp(`\\b${other}\\b`), `${network}/${t.name} refers to ${other}`);
          }
        }
      }
      // The Inbox conversations, schedules and bulk actions stay on the general endpoint.
      for (const hidden of ["list_conversations", "reply_to_conversation", "bulk_posts", "create_schedule", "list_platforms"]) {
        assert.ok(!names.has(hidden), `${network} lists ${hidden}`);
      }
      await client.close();
    }
  });
}

test("tools that only do something on some networks are listed only there", async () => {
  const x = await connect({ profile: "inbox", hosted: true, network: "x" });
  const xNames = new Set((await x.listTools()).tools.map((t) => t.name));
  const igNames = new Set((await ig.listTools()).tools.map((t) => t.name));
  assert.ok(xNames.has("update_channel"));
  assert.ok(!igNames.has("update_channel"));
  const blogger = await connect({ profile: "core", hosted: true, network: "blogger" });
  const update = (await blogger.listTools()).tools.find((t) => t.name === "update_channel");
  assert.ok(update, "Blogger sets its default blog with update_channel");
  assert.ok((update!.inputSchema as any).properties.defaultBlogId);
  const pin = await connect({ profile: "inbox", hosted: true, network: "pinterest" });
  const pinNames = new Set((await pin.listTools()).tools.map((t) => t.name));
  assert.ok(!pinNames.has("list_post_comments") && !pinNames.has("reply_to_comment"), "Pinterest has no comment access");
  // And calling one anyway is answered, not run.
  const res = await call(ig, "update_channel", { channelId: 1, metricsSyncEnabled: true });
  assert.equal(res.isError, true);
  assert.match(text(res), /not available on this Instagram connection/);
  assert.deepEqual(requests, []);
});

test("create_post is listed for the network: its platform enum, options and post types", async () => {
  const { tools } = await ig.listTools();
  const cp = tools.find((t) => t.name === "create_post")!;
  assert.match(cp.description ?? "", /^This connection is limited to Instagram\./);
  assert.match(cp.description ?? "", /Instagram post types \(postTypeOverrides\.instagram\): feed_photo, feed_video, reel, story, carousel\./);
  assert.match(cp.description ?? "", /Instagram options \(platformSpecific\.instagram\): [a-zA-Z, ]*collaborators/);
  const props = (cp.inputSchema as any).properties;
  assert.deepEqual(props.channels.items.properties.platform.enum, ["instagram"]);
  assert.deepEqual(Object.keys(props.platformSpecific.properties).sort(), ["_firstComment", "instagram"]);
  assert.deepEqual(Object.keys(props.postTypeOverrides.properties), ["instagram"]);
  assert.deepEqual(Object.keys(props.platformContent.properties), ["instagram"]);
  // Channel-keyed networks read their keys from the flat form.
  const discord = await connect({ profile: "core", hosted: true, network: "discord" });
  const dcp = (await discord.listTools()).tools.find((t) => t.name === "create_post")!;
  assert.match(dcp.description ?? "", /Discord options \(platformSpecific\.discord\): channelId, silent/);
});

test("the general endpoint's create_post still lists every platform", async () => {
  const cp = (await general.listTools()).tools.find((t) => t.name === "create_post")!;
  assert.equal((cp.inputSchema as any).properties.channels.items.properties.platform.enum.length, 25);
  assert.doesNotMatch(cp.description ?? "", /This connection is limited/);
});

test("a network endpoint lists no prompts", async () => {
  const prompts = await ig.listPrompts().then((r) => r.prompts, () => []);
  assert.equal(prompts.length, 0);
  assert.ok((await general.listPrompts()).prompts.length > 0);
});

// --- Channels --------------------------------------------------------------

test("list_channels returns only the network's channels; the general one returns all", async () => {
  assert.deepEqual(json(await call(ig, "list_channels")).channels.map((c: any) => c.id), [1, 3]);
  assert.deepEqual(json(await call(general, "list_channels")).channels.map((c: any) => c.id), [1, 2, 3]);
});

test("create_post refuses another network's channel and never sends the post", async () => {
  let res = await call(ig, "create_post", { content: "hi", channels: [{ channelId: 2, platform: "linkedin" }] });
  assert.equal(res.isError, true);
  assert.match(text(res), /only works with Instagram, so platform "linkedin" cannot be used/);
  assert.ok(!requests.some((r) => r.startsWith("POST")));

  res = await call(ig, "create_post", { content: "hi", channels: [{ channelId: 1, platform: "instagram" }, { channelId: 2, platform: "instagram" }] });
  assert.equal(res.isError, true);
  assert.match(text(res), /Channel 2 is on LinkedIn\. This connection only works with your Instagram accounts/);
  assert.ok(!requests.some((r) => r.startsWith("POST")));

  res = await call(ig, "create_post", { content: "hi", channels: [{ channelId: 404, platform: "instagram" }] });
  assert.match(text(res), /Channel 404 is not one of your connected Instagram accounts/);

  // A channel outside the list (an older disconnected one) is looked up on its own.
  res = await call(ig, "create_post", { content: "hi", channels: [{ channelId: 99, platform: "instagram" }] });
  assert.match(text(res), /Channel 99 is on X/);
  assert.ok(requests.includes("GET /api/channels/99"));

  res = await call(ig, "create_post", { content: "hi", channels: [{ channelId: 1, platform: "instagram" }] });
  assert.notEqual(res.isError, true, text(res));
  assert.ok(requests.includes("POST /api/posts"));
});

test("the general endpoint creates the same post without any check", async () => {
  const res = await call(general, "create_post", { content: "hi", channels: [{ channelId: 2, platform: "linkedin" }] });
  assert.notEqual(res.isError, true, text(res));
  assert.deepEqual(requests, ["POST /api/posts"]);
});

test("a channel-id tool refuses another network's channel", async () => {
  const res = await call(ig, "get_channel_options", { channelId: 2 });
  assert.equal(res.isError, true);
  assert.match(text(res), /Channel 2 is on LinkedIn/);
  assert.ok(!requests.some((r) => r.includes("/options")));
});

// --- Posts -----------------------------------------------------------------

test("publish_post: only a post that goes to the network alone", async () => {
  let res = await call(ig, "publish_post", { postId: 11 });
  assert.equal(res.isError, true);
  assert.match(text(res), /Post 11 also goes to LinkedIn/);
  res = await call(ig, "publish_post", { postId: 12 });
  assert.match(text(res), /Post 12 does not go to Instagram/);
  assert.ok(!requests.some((r) => r.startsWith("POST")));
  res = await call(ig, "publish_post", { postId: 10 });
  assert.notEqual(res.isError, true, text(res));
  assert.ok(requests.includes("POST /api/posts/10/publish"));
});

test("a missing post is answered with the API's own error", async () => {
  const res = await call(ig, "delete_post", { postId: 5 });
  assert.equal(res.isError, true);
  assert.match(text(res), /^Error: Post not found/);
  assert.ok(!requests.some((r) => r.startsWith("DELETE")));
});

test("an id that is not a whole number above zero is refused before anything is read", async () => {
  // The API reads ids as integers, so post 12.5 would act on post 12 (LinkedIn
  // only) if the check let it through. Every such id fails closed.
  const cases: Array<[string, Record<string, unknown>, RegExp]> = [
    ["publish_post", { postId: 12.5 }, /postId must be a whole number/],
    ["publish_post", { postId: 0 }, /postId must be a whole number/],
    ["publish_post", { postId: -12 }, /postId must be a whole number/],
    ["publish_post", { postId: 1e21 }, /postId must be a whole number/],
    ["delete_post", { postId: 12.5 }, /postId must be a whole number/],
    ["approve_post", { postId: 12.5 }, /postId must be a whole number/],
    ["retry_post", { postId: 12.5 }, /postId must be a whole number/],
    ["update_post", { postId: 12.5, content: "x" }, /postId must be a whole number/],
    ["get_post", { postId: 12.5 }, /postId must be a whole number/],
    ["reply_to_comment", { postId: 11, postPlatformId: 111.5, commentId: "c1", text: "hi" }, /postPlatformId must be a whole number/],
    ["list_posts", { channelId: 2.5 }, /channel ID .*2\.5.* is not a valid ID/i],
    ["create_post", { content: "hi", channels: [{ channelId: 2.5, platform: "instagram" }] }, /channel ID .*2\.5.* is not a valid ID/i],
    ["get_analytics", { from: "2026-12-01", to: "2026-12-10", channelIds: "1,2.5" }, /channel ID .*2\.5.* is not a valid ID/i],
    ["get_analytics", { from: "2026-12-01", to: "2026-12-10", channelIds: "2x" }, /channel ID .*2x.* is not a valid ID/i],
  ];
  for (const [tool, args, message] of cases) {
    const res = await call(ig, tool, args);
    assert.equal(res.isError, true, `${tool} ${JSON.stringify(args)}: ${text(res)}`);
    assert.match(text(res), message, tool);
    assert.deepEqual(requests, [], `${tool} ${JSON.stringify(args)}`);
  }
});

test("delete_media is not served on a network endpoint, and the instructions say the library is shared", async () => {
  // Deleting a file breaks every unpublished post that uses it, on any network.
  assert.ok(!(await ig.listTools()).tools.some((t) => t.name === "delete_media"));
  const res = await call(ig, "delete_media", { mediaId: 1 });
  assert.equal(res.isError, true);
  assert.match(text(res), /not available on this Instagram connection/);
  assert.deepEqual(requests, []);
  assert.ok((await general.listTools()).tools.some((t) => t.name === "delete_media"));
  assert.match(ig.getInstructions() ?? "", /media library.* shared with every network/i);
});

test("a publish run as a task reads the post for its check once, not again on every poll", async () => {
  const { MemoryTaskStore, TASKS_EXTENSION } = await import("../src/tasks.ts");
  const store = new MemoryTaskStore();
  const server = createServer({ profile: "inbox", hosted: true, network: "instagram", tasks: store });
  const handler = (server.server as any)._requestHandlers.get("tools/call");
  // The request context the SDK builds for a 2026-07-28 call that declares tasks.
  const ctx = {
    mcpReq: {
      _meta: { "io.modelcontextprotocol/clientCapabilities": { extensions: { [TASKS_EXTENSION]: {} } } },
      requestState: () => undefined,
      signal: new AbortController().signal,
    },
  };
  requests.length = 0;
  const handle = await handler({ method: "tools/call", params: { name: "publish_post", arguments: { postId: 10 } } }, ctx);
  assert.equal(handle.resultType, "task");
  let task: any;
  for (let i = 0; i < 150; i++) {
    task = await store.get(handle.taskId);
    if (task?.status === "completed") break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(task?.status, "completed", JSON.stringify(task));
  // One read for the check before publishing, one for the poll's get_post.
  assert.deepEqual(requests, ["GET /api/posts/10", "POST /api/posts/10/publish", "GET /api/posts/10"]);

  // A post that is not the network's alone is still refused when run as a task.
  requests.length = 0;
  const refused = await handler({ method: "tools/call", params: { name: "publish_post", arguments: { postId: 11 } } }, ctx);
  for (let i = 0; i < 100; i++) {
    task = await store.get(refused.taskId);
    if (task?.status === "completed") break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(task.result.isError, true);
  assert.match(task.result.content[0].text, /Post 11 also goes to LinkedIn/);
  assert.ok(!requests.some((r) => r.startsWith("POST")));
});

test("reading a post on several networks shows only this network's figures", async () => {
  const res = await call(ig, "get_post_metrics", { postId: 11 });
  const data = json(res);
  assert.deepEqual(data.platforms.map((p: any) => p.platform), ["instagram"]);
  assert.deepEqual(data.totals, { impressions: 10, likes: 1, comments: 0, shares: 0, clicks: 0, videoViews: 0, linkClicks: 2 });
  // The general endpoint sees the whole post.
  assert.equal(json(await call(general, "get_post_metrics", { postId: 11 })).totals.impressions, 100);
});

test("reply_to_comment refuses another network's destination of the same post", async () => {
  const res = await call(ig, "reply_to_comment", { postId: 11, postPlatformId: 111, commentId: "c1", text: "thanks" });
  assert.equal(res.isError, true);
  assert.match(text(res), /postPlatformId 111 is not one of post 11's Instagram destinations/);
  assert.ok(!requests.some((r) => r.startsWith("POST")));
});

test("list_posts keeps the posts that include the network, and says so", async () => {
  const data = json(await call(ig, "list_posts", {}));
  assert.deepEqual(data.posts.map((p: any) => p.id), [10, 11]);
  assert.match(data.note, /Only posts that include Instagram are listed/);
  const byChannel = json(await call(ig, "list_posts", { channelId: 1 }));
  assert.equal(byChannel.note, undefined);
  const refused = await call(ig, "list_posts", { channelId: 2 });
  assert.equal(refused.isError, true);
  assert.equal(json(await call(general, "list_posts", {})).posts.length, 3);
});

// --- Analytics -------------------------------------------------------------

test("analytics cover the network whatever the call asked for", async () => {
  const data = json(await call(ig, "get_analytics", { from: "2026-12-01", to: "2026-12-10" }));
  assert.match(data.echoed, /[?&]platforms=instagram(&|$)/);
  const refused = await call(ig, "get_analytics", { from: "2026-12-01", to: "2026-12-10", platforms: "instagram,linkedin" });
  assert.equal(refused.isError, true);
  assert.deepEqual(requests.filter((r) => r.includes("/api/analytics/")), []);
  const general_ = json(await call(general, "get_analytics", { from: "2026-12-01", to: "2026-12-10" }));
  assert.doesNotMatch(general_.echoed, /platforms=/);
});

// --- Isolation -------------------------------------------------------------

test("network and general calls running at the same time never borrow each other's scope", async () => {
  const factoryIg = createServerFactory({ profile: "inbox", hosted: true, network: "instagram" });
  const factoryLi = createServerFactory({ profile: "inbox", hosted: true, network: "linkedin" });
  const clients = await Promise.all(
    Array.from({ length: 30 }, async (_, i) => {
      const server = i % 3 === 0 ? factoryIg() : i % 3 === 1 ? factoryLi() : createServerFactory({ profile: "inbox", hosted: true })();
      const [a, b] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: `c${i}`, version: "1" });
      await Promise.all([client.connect(a), server.connect(b)]);
      return { i, client };
    })
  );
  const results = await Promise.all(
    clients.map(async ({ i, client }) => ({ i, ids: json(await client.callTool({ name: "list_channels", arguments: {} })).channels.map((c: any) => c.id) }))
  );
  for (const { i, ids } of results) assert.deepEqual(ids, i % 3 === 0 ? [1, 3] : i % 3 === 1 ? [2] : [1, 2, 3], `client ${i}`);
});

// --- The pure parts --------------------------------------------------------

test("scopePath forces the network onto the analytics reads only", () => {
  assert.equal(scopePath("x", "GET", "/api/analytics/summary?from=a&to=b&platforms=linkedin"), "/api/analytics/summary?from=a&to=b&platforms=x");
  assert.equal(scopePath("x", "GET", "/api/analytics/links?from=a"), "/api/analytics/links?from=a&platforms=x");
  assert.equal(scopePath("x", "GET", "/api/analytics/post-history?postId=1"), "/api/analytics/post-history?postId=1");
  assert.equal(scopePath("x", "GET", "/api/posts?status=draft"), "/api/posts?status=draft");
  assert.equal(scopePath("x", "POST", "/api/analytics/summary"), "/api/analytics/summary");
});

test("scopeData leaves other answers alone", () => {
  const d = { channels: [{ platform: "x" }] };
  assert.equal(scopeData("instagram", "POST", "/api/channels", d), d);
  assert.equal(scopeData("instagram", "GET", "/api/channels/1", d), d);
  assert.deepEqual(scopeData("instagram", "GET", "/api/analytics/post-history?postId=1", { series: [{ platform: "x" }, { platform: "instagram" }] }), { series: [{ platform: "instagram" }] });
});

test("scopeListing narrows only full platform enums and per-platform option objects", () => {
  const all = [...NETWORKS];
  const tool = {
    name: "t",
    inputSchema: {
      type: "object",
      properties: {
        platform: { enum: all },
        kind: { enum: ["a", "b"] },
        some: { enum: ["x", "instagram"] },
        postTypeOverrides: { type: "object", properties: { instagram: {}, x: {} } },
        other: { type: "object", properties: { instagram: {}, x: {} } },
      },
    },
  };
  const out = scopeListing(tool, "x") as any;
  assert.deepEqual(out.inputSchema.properties.platform.enum, ["x"]);
  assert.deepEqual(out.inputSchema.properties.kind.enum, ["a", "b"]);
  assert.deepEqual(out.inputSchema.properties.some.enum, ["x", "instagram"]);
  assert.deepEqual(Object.keys(out.inputSchema.properties.postTypeOverrides.properties), ["x"]);
  assert.deepEqual(Object.keys(out.inputSchema.properties.other.properties), ["instagram", "x"]);
  assert.deepEqual(tool.inputSchema.properties.platform.enum, all, "the input is not changed");
});

test("networkFromResource reads only our own network endpoints", () => {
  const base = "https://mcp.bulkpublish.com/";
  assert.equal(networkFromResource("https://mcp.bulkpublish.com/mcp/instagram", base), "instagram");
  assert.equal(networkFromResource("https://mcp.bulkpublish.com/mcp/gmb/", base), "gmb");
  for (const r of [undefined, "https://mcp.bulkpublish.com/mcp", "https://mcp.bulkpublish.com/mcp/full", "https://evil.example/mcp/instagram", "https://mcp.bulkpublish.com/mcp/whatsapp"]) {
    assert.equal(networkFromResource(r, base), undefined, String(r));
  }
});

test("every network has a display name", () => {
  for (const n of NETWORKS) assert.ok(NETWORK_NAMES[n].length > 0);
});
