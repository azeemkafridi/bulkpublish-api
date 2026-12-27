// The general endpoints (/mcp and /mcp/full, and the stdio server) must list
// exactly what the directories approved, whatever the single-network endpoints
// add beside them. The committed surface snapshots (scripts/fixtures, also
// checked by `npm run check:parity` against the built server) are the record;
// this runs the same comparison from source in the test suite, together with
// the hosted servers the HTTP host builds per request.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { Client } from "@modelcontextprotocol/client";

for (const k of ["BULKPUBLISH_HIDE_BILLING", "EXTRA_GLOBAL_ENTRYPOINTS", "R2_UPLOAD_ORIGIN", "BULKPUBLISH_TOOL_PROFILE"]) delete process.env[k];
const { createServer, createServerFactory } = await import("../src/index.ts");

function stripOpenAi(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripOpenAi);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).filter(([k]) => !k.startsWith("openai/")).map(([k, v]) => [k, stripOpenAi(v)]));
  }
  return value;
}

async function surface(server: ReturnType<typeof createServer>) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "surface", version: "1" });
  await Promise.all([client.connect(a), server.connect(b)]);
  const out = {
    name: client.getServerVersion()?.name,
    instructions: client.getInstructions() ?? null,
    tools: (await client.listTools()).tools,
    prompts: (await client.listPrompts()).prompts.map((p) => p.name),
  };
  await client.close();
  return out;
}

for (const profile of ["core", "inbox", "full"] as const) {
  test(`${profile}: the general server lists exactly the committed surface`, async () => {
    const fixture = JSON.parse(readFileSync(new URL(`../scripts/fixtures/claude-surface.${profile}.json`, import.meta.url), "utf8"));
    const s = await surface(createServer({ profile }));
    assert.equal(s.name, "bulkpublish");
    assert.equal(s.instructions, fixture.instructions);
    assert.deepEqual(s.tools.map((t) => t.name), fixture.tools.map((t: { name: string }) => t.name));
    assert.equal(JSON.stringify(stripOpenAi(s.tools)), JSON.stringify(fixture.tools));
    assert.deepEqual(s.prompts, fixture.prompts.map((p: { name: string }) => p.name));
  });

  test(`${profile}: a hosted server is unaffected by network endpoints built beside it`, async () => {
    const before = await surface(createServerFactory({ profile, hosted: true })());
    createServerFactory({ profile, hosted: true, network: "instagram" })();
    createServerFactory({ profile, hosted: true, network: "x" })();
    const after = await surface(createServerFactory({ profile, hosted: true })());
    assert.deepEqual(after, before);
    assert.equal(after.name, "bulkpublish");
  });
}
