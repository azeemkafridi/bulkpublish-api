import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn, type ChildProcess } from "node:child_process";
import type { AddressInfo } from "node:net";

// The real HTTP host in its own process, against a stand-in API that answers
// every post with the key it was asked with. A reply carrying another caller's
// key is the one failure that must never happen now that requests share the
// tool definitions.
let api: http.Server;
let host: ChildProcess;
let base: string;

const listen = (s: http.Server) =>
  new Promise<number>((r) => s.listen(0, "127.0.0.1", () => r((s.address() as AddressInfo).port)));

before(async () => {
  api = http.createServer((req, res) => {
    const key = String(req.headers.authorization ?? "").slice("Bearer ".length);
    const id = Number(req.url?.match(/\/posts\/(\d+)/)?.[1] ?? 0);
    setTimeout(() => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ id, content: `KEY=${key};`, status: "draft" }));
    }, 5 + Math.random() * 40);
  });
  const apiPort = await listen(api);
  const probe = http.createServer();
  const port = await listen(probe);
  await new Promise((r) => probe.close(r));
  base = `http://127.0.0.1:${port}`;
  host = spawn(process.execPath, ["--import", "tsx", "src/http.ts"], {
    env: {
      ...process.env,
      PORT: String(port),
      PUBLIC_BASE_URL: base,
      BULKPUBLISH_BASE_URL: `http://127.0.0.1:${apiPort}`,
      OAUTH_SIGNING_SECRET: "test-only-signing-secret-0123456789abcdef",
      BULKPUBLISH_API_KEY: "",
      MCP_TASKS_REDIS_URL: "",
    },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; ; i++) {
    if (await fetch(`${base}/health`).then((r) => r.ok, () => false)) break;
    if (i > 150 || host.exitCode !== null) throw new Error("the HTTP host did not start");
    await new Promise((r) => setTimeout(r, 100));
  }
});

after(() => {
  host?.kill("SIGKILL");
  api?.close();
  api?.closeAllConnections();
});

const MODERN = "2026-07-28";

function post(era: "2025" | "2026", key: string, method: string, params: Record<string, unknown>, signal?: AbortSignal) {
  const modern = era === "2026";
  return fetch(`${base}/mcp`, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "X-BulkPublish-Key": key,
      "MCP-Protocol-Version": modern ? MODERN : "2025-06-18",
      ...(modern && { "Mcp-Method": method }),
      ...(modern && typeof params.name === "string" && { "Mcp-Name": params.name }),
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1, // the same id for everyone: replies must not be matched by it
      method,
      params: modern
        ? {
            ...params,
            _meta: {
              "io.modelcontextprotocol/protocolVersion": MODERN,
              "io.modelcontextprotocol/clientInfo": { name: key, version: "1" },
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          }
        : params,
    }),
  });
}

for (const era of ["2025", "2026"] as const) {
  test(`${era} protocol: concurrent callers only ever get their own data`, async () => {
    let next = 0;
    let answered = 0;
    const worker = async () => {
      while (next < 300) {
        const i = next++;
        const key = `bp_caller${i}`;
        const dropped = i % 5 === 0;
        const ac = new AbortController();
        if (dropped) setTimeout(() => ac.abort(), Math.random() * 30);
        try {
          const res = await post(era, key, "tools/call", { name: "get_post", arguments: { postId: 1000 + i } }, ac.signal);
          const text = await res.text();
          assert.equal(res.status, 200, text.slice(0, 300));
          assert.deepEqual([...new Set(text.match(/KEY=[^;]*;/g))], [`KEY=${key};`]);
          answered++;
        } catch (err) {
          if (!dropped || (err as Error).name !== "AbortError") throw err;
        }
      }
    };
    await Promise.all(Array.from({ length: 40 }, worker));
    assert.ok(answered >= 240, `${answered} answered`);
  });

  test(`${era} protocol: lists its tools`, async () => {
    const res = await post(era, "bp_lister", "tools/list", {});
    const text = await res.text();
    assert.equal(res.status, 200, text.slice(0, 300));
    assert.ok(JSON.parse(text).result.tools.length > 20);
  });
}

test("a call without a key is still refused", async () => {
  const res = await post("2025", "", "tools/call", { name: "get_post", arguments: { postId: 1 } });
  assert.equal(res.status, 401);
  assert.match(res.headers.get("www-authenticate") ?? "", /resource_metadata=/);
});
