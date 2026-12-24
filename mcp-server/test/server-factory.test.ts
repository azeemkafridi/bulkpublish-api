import { test } from "node:test";
import assert from "node:assert/strict";
import { InMemoryTransport, type McpServer } from "@modelcontextprotocol/server";
import { createServer, createServerFactory, type ToolProfile } from "../src/index.ts";
import { MemoryTaskStore } from "../src/tasks.ts";

type Rpc = { id?: number; result?: any; error?: any };

/** Sends raw requests, so what is compared is what goes on the wire. */
async function wire(server: McpServer) {
  const [client, transport] = InMemoryTransport.createLinkedPair();
  const waiting = new Map<number, (m: Rpc) => void>();
  client.onmessage = (m) => waiting.get((m as Rpc).id!)?.(m as Rpc);
  await client.start();
  await server.connect(transport);
  let id = 0;
  return (method: string, params: object = {}) =>
    new Promise<Rpc>((resolve) => {
      waiting.set(++id, resolve);
      void client.send({ jsonrpc: "2.0", id, method, params } as never);
    });
}

const hello = (protocolVersion: string, name = "test", capabilities: object = {}) => ({
  protocolVersion,
  capabilities,
  clientInfo: { name, version: "1" },
});

async function everything(server: McpServer): Promise<string> {
  const send = await wire(server);
  const out = [
    await send("initialize", hello("2025-06-18")),
    await send("tools/list"),
    await send("prompts/list"),
    await send("resources/list"),
    await send("resources/templates/list"),
    await send("tools/call", { name: "get_post", arguments: {} }),
    await send("tools/call", { name: "no_such_tool", arguments: {} }),
    await send("completion/complete", { ref: { type: "ref/prompt", name: "x" }, argument: { name: "a", value: "" } }),
  ];
  const uri = out[3].result.resources[0]?.uri;
  if (uri) out.push(await send("resources/read", { uri }));
  await server.close();
  return JSON.stringify(out);
}

for (const profile of ["core", "inbox", "full"] as ToolProfile[]) {
  test(`${profile}: a factory server answers exactly as one built from scratch`, async () => {
    const build = createServerFactory({ profile, hosted: true });
    const expected = await everything(createServer({ profile, hosted: true }));
    assert.ok(expected.length > 50_000, "the comparison covers a real tool listing");
    assert.equal(await everything(build()), expected);
    // The second server is the one that would show anything the first left behind.
    assert.equal(await everything(build()), expected);
  });
}

test("nothing one client declares reaches the next server", async () => {
  const build = createServerFactory({ profile: "core", hosted: true });
  const first = build();
  const send = await wire(first);
  await send("initialize", hello("2024-11-05", "first", { elicitation: {}, sampling: {} }));
  assert.equal(first.server.getClientVersion()?.name, "first");
  await first.close();

  const second = build();
  assert.notEqual(second, first);
  assert.equal(second.server.getClientVersion(), undefined);
  assert.equal(second.server.getClientCapabilities(), undefined);
  assert.equal(second.server.getNegotiatedProtocolVersion(), undefined);
});

test("servers from one factory can be connected at the same time", async () => {
  const build = createServerFactory({ profile: "core", hosted: true });
  const sends = await Promise.all(Array.from({ length: 20 }, () => wire(build())));
  const lists = await Promise.all(sends.map((send) => send("tools/list")));
  assert.equal(new Set(lists.map((l) => JSON.stringify(l.result))).size, 1);
});

test("tasks are offered only on the servers that asked for them", () => {
  const build = createServerFactory({ profile: "core", hosted: true });
  const extensions = (s: McpServer) => (s.server.getCapabilities() as { extensions?: object }).extensions;
  assert.equal(extensions(build()), undefined);
  assert.ok(extensions(build({ tasks: new MemoryTaskStore() })));
  assert.equal(extensions(build()), undefined);
});

test("the shared definitions cannot be changed through one server", () => {
  const build = createServerFactory({ profile: "core", hosted: true });
  assert.throws(() => build().registerTool("late", { description: "x" }, async () => ({ content: [] })), TypeError);
});
