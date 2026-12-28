import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import zlib from "node:zlib";
import type { AddressInfo } from "node:net";
import { fetchPublicUrl, hostedPolicy, type AddressPolicy } from "../src/caller-fetch.js";

const OWN = "203.0.114.9,2a01:db9:1:2::1"; // stand-ins for a server's public addresses

test("private and reserved addresses are refused on every port", () => {
  const policy = hostedPolicy(OWN);
  for (const ip of ["127.0.0.1", "10.0.1.5", "172.18.0.1", "100.122.21.57", "169.254.169.254", "::1", "::ffff:10.0.0.1", "::ffff:7f00:1", "fd00::1"]) {
    assert.ok(policy(ip, 443), `${ip}:443`);
    assert.ok(policy(ip, 3000), `${ip}:3000`);
  }
});

test("with no own addresses configured, only ports 80 and 443 are allowed", () => {
  const policy = hostedPolicy("");
  assert.equal(policy("93.184.216.34", 80), null);
  assert.equal(policy("93.184.216.34", 443), null);
  assert.match(policy("93.184.216.34", 3000)!, /80 and 443/);
  assert.match(policy("93.184.216.34", 8080)!, /80 and 443/);
});

test("the server's own addresses answer only on the web ports", () => {
  const policy = hostedPolicy(OWN);
  assert.equal(policy("203.0.114.9", 443), null);
  assert.equal(policy("203.0.114.9", 80), null);
  assert.ok(policy("203.0.114.9", 3000));
  assert.ok(policy("::ffff:203.0.114.9", 3000), "IPv4-mapped spelling");
  assert.ok(policy("::ffff:cb00:7209", 3000), "hex-mapped spelling");
  assert.ok(policy("2a01:db9:1:2::1", 3000));
  assert.ok(policy("2a01:db9:1:2:abcd::7", 3000), "any address in the /64");
  assert.equal(policy("2a01:db9:1:3::1", 3000), null, "a neighbouring /64 is someone else");
  assert.equal(policy("93.184.216.34", 8080), null, "other hosts keep other ports");
});

test("an IP literal is refused before any socket opens", async () => {
  await assert.rejects(fetchPublicUrl("http://127.0.0.1:3000/"), /not reachable/);
  await assert.rejects(fetchPublicUrl("http://[::ffff:7f00:1]/"), /not reachable/);
  await assert.rejects(fetchPublicUrl("http://203.0.114.9:3000/x", { policy: hostedPolicy(OWN) }), /not reachable/);
  await assert.rejects(fetchPublicUrl("http://93.184.216.34:3000/"), /80 and 443/);
  await assert.rejects(fetchPublicUrl("file:///etc/passwd"), /http and https/);
});

test("the check runs on the address the socket is about to dial", async () => {
  // A name that passed an earlier look-up and now answers with an inside address.
  let calls = 0;
  const rebinding = (_h: string, _o: object, cb: (e: null, a: { address: string; family: number }[]) => void) => {
    calls++;
    cb(null, [{ address: "127.0.0.1", family: 4 }]);
  };
  await assert.rejects(fetchPublicUrl("http://rebind.example/", { lookup: rebinding as never }), /not reachable/);
  assert.equal(calls, 1);
  // One public record beside one private record is refused as a whole.
  const mixed = (_h: string, _o: object, cb: (e: null, a: { address: string; family: number }[]) => void) =>
    cb(null, [{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.5", family: 4 }]);
  await assert.rejects(fetchPublicUrl("http://mixed.example/", { lookup: mixed as never }), /not reachable/);
});

test("downloads, follows redirects hop by hop, and decodes a compressed body", async () => {
  const server = http.createServer((req, res) => {
    if (req.url === "/start") return void res.writeHead(302, { Location: "/file" }).end();
    if (req.url === "/gz") {
      return void res.writeHead(200, { "Content-Type": "image/png", "Content-Encoding": "gzip" }).end(zlib.gzipSync("PNGDATA"));
    }
    if (req.url === "/inside") return void res.writeHead(302, { Location: "http://10.0.0.5:3000/secret" }).end();
    if (req.url === "/missing") return void res.writeHead(404).end("no");
    res.writeHead(200, { "Content-Type": "image/jpeg" }).end("JPEGDATA");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  const real = hostedPolicy(OWN);
  // The test server is on loopback: allow it, and judge everything else for real.
  const policy: AddressPolicy = (address, p) => (address === "127.0.0.1" && p === port ? null : real(address, p));
  try {
    const res = await fetchPublicUrl(`http://127.0.0.1:${port}/start`, { policy });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("content-type"), "image/jpeg");
    assert.equal(await res.text(), "JPEGDATA");

    const gz = await fetchPublicUrl(`http://127.0.0.1:${port}/gz`, { policy });
    assert.equal(await gz.text(), "PNGDATA");

    const missing = await fetchPublicUrl(`http://127.0.0.1:${port}/missing`, { policy });
    assert.equal(missing.ok, false);
    assert.equal(missing.status, 404);

    await assert.rejects(fetchPublicUrl(`http://127.0.0.1:${port}/inside`, { policy }), /not reachable/);
  } finally {
    server.close();
  }
});
