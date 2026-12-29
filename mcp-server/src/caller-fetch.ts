/**
 * Download of a link a caller gave the hosted server.
 *
 * Three rules, all enforced where the socket connects, so the address that
 * passed the check is the address that is dialled (a name that answers
 * differently a moment later gains nothing):
 *
 *  1. Every address a name resolves to must be public.
 *  2. Ports other than 80 and 443 are refused, unless SERVER_PUBLIC_IPS lists
 *     this server's own public addresses; then other ports are allowed
 *     everywhere except on those addresses. A server's own public address is
 *     not private, yet from inside it reaches ports its firewall closes to the
 *     internet.
 *  3. Redirects are followed by hand and every hop is checked the same way.
 */
import http from "node:http";
import https from "node:https";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { BlockList, isIP } from "node:net";
import { Readable } from "node:stream";
import zlib from "node:zlib";
import { embeddedIPv4, isBlockedAddress } from "./cimd.js";

const IDLE_TIMEOUT_MS = 30_000;
const MAX_REDIRECTS = 20;

/** Returns why an address may not be fetched on a port, or null if it may. */
export type AddressPolicy = (address: string, port: number) => string | null;

type Lookup = (
  hostname: string,
  options: object,
  callback: (err: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void
) => void;

const NOT_REACHABLE = "that address is not reachable from here";
const WEB_PORTS_ONLY = "only links on the standard web ports (80 and 443) can be downloaded";

function ownAddresses(list: string): BlockList {
  const own = new BlockList();
  for (const entry of list.split(",").map((s) => s.trim()).filter(Boolean)) {
    if (isIP(entry) === 4) own.addAddress(entry, "ipv4");
    // A server is given a whole IPv6 /64, so any address in it is ours.
    else if (isIP(entry) === 6) own.addSubnet(entry, 64, "ipv6");
  }
  return own;
}

/** The policy for the hosted server. `ownList` is SERVER_PUBLIC_IPS. */
export function hostedPolicy(ownList: string | undefined = process.env.SERVER_PUBLIC_IPS): AddressPolicy {
  const known = Boolean(ownList && ownList.trim());
  const own = ownAddresses(ownList ?? "");
  return (address, port) => {
    const ip = address.toLowerCase().replace(/^\[|\]$/g, "").replace(/%.*$/, "");
    if (isBlockedAddress(ip)) return NOT_REACHABLE;
    if (port === 80 || port === 443) return null;
    if (!known) return WEB_PORTS_ONLY;
    const v4 = isIP(ip) === 4 ? ip : embeddedIPv4(ip);
    const ours = v4 ? own.check(v4, "ipv4") : isIP(ip) === 6 && own.check(ip, "ipv6");
    return ours ? NOT_REACHABLE : null;
  };
}

function decoded(res: http.IncomingMessage): Readable {
  switch (String(res.headers["content-encoding"] ?? "").toLowerCase()) {
    case "gzip":
    case "x-gzip":
      return res.pipe(zlib.createGunzip());
    case "deflate":
      return res.pipe(zlib.createInflate());
    case "br":
      return res.pipe(zlib.createBrotliDecompress());
    default:
      return res;
  }
}

function requestOnce(url: URL, policy: AddressPolicy, lookup: Lookup): Promise<Response> {
  return new Promise((resolve, reject) => {
    const port = Number(url.port) || (url.protocol === "https:" ? 443 : 80);
    const host = url.hostname.replace(/^\[|\]$/g, "");
    // Node never calls `lookup` for an IP literal, so it is judged here.
    if (isIP(host)) {
      const why = policy(host, port);
      if (why) return reject(new Error(why));
    }
    const guarded = (
      hostname: string,
      options: object,
      callback: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void
    ): void => {
      lookup(hostname, { all: true }, (err, addresses) => {
        if (err) return callback(err, "", 0);
        const why = addresses.length === 0 ? NOT_REACHABLE : addresses.map((a) => policy(a.address, port)).find(Boolean);
        if (why) return callback(Object.assign(new Error(why), { code: "EBLOCKED" }), "", 0);
        if ((options as { all?: boolean }).all) return callback(null, addresses);
        callback(null, addresses[0].address, addresses[0].family);
      });
    };
    const req = (url.protocol === "https:" ? https : http).get(
      url,
      {
        lookup: guarded as never,
        agent: false, // one socket per hop: a kept-alive socket would skip the check
        timeout: IDLE_TIMEOUT_MS,
        headers: { Accept: "*/*", "Accept-Encoding": "identity", "User-Agent": "BulkPublish/1.0 MediaImport" },
      },
      (res) => {
        const status = res.statusCode ?? 502;
        const headers = new Headers();
        for (const [name, value] of Object.entries(res.headers)) {
          try {
            if (Array.isArray(value)) value.forEach((v) => headers.append(name, v));
            else if (value != null) headers.set(name, value);
          } catch {
            // a header the platform refuses to carry is not one we read
          }
        }
        if (status < 200 || status === 204 || status === 205 || (status >= 300 && status < 400)) {
          res.resume();
          return resolve(new Response(null, { status: status < 200 ? 502 : status, headers }));
        }
        headers.delete("content-encoding");
        headers.delete("content-length");
        resolve(new Response(Readable.toWeb(decoded(res)) as ReadableStream<Uint8Array>, { status, headers }));
      }
    );
    req.on("timeout", () => req.destroy(new Error("the download timed out")));
    req.on("error", (err) => reject(err));
  });
}

/** fetch() for a caller's link on the hosted server. Throws when a hop is refused. */
export async function fetchPublicUrl(
  link: string,
  opts: { policy?: AddressPolicy; lookup?: Lookup } = {}
): Promise<Response> {
  const policy = opts.policy ?? hostedPolicy();
  const lookup = opts.lookup ?? (dnsLookup as unknown as Lookup);
  let current = new URL(link);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (current.protocol !== "https:" && current.protocol !== "http:") {
      throw new Error("only http and https links can be downloaded");
    }
    const res = await requestOnce(current, policy, lookup);
    const next = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && next) {
      current = new URL(next, current);
      continue;
    }
    return res;
  }
  throw new Error("too many redirects");
}
