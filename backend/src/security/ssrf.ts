import { BlockList, isIP } from 'node:net';

/**
 * SSRF guard for URLs a user gives us (camera addresses). The server will fetch these, so without a guard a user could
 * make it call the cloud metadata service (169.254.169.254), localhost, or other machines inside the hosting network.
 *
 * Rules: https only, an allowlist of ports, no credentials in the URL, no raw private / reserved IPs, and the IP that
 * the name resolves to is checked again at connect time (safe-fetch.ts) so a DNS answer can not change after the check.
 */

export const ALLOWED_PORTS: ReadonlySet<number> = new Set([443, 8443, 9443]);

const blocked = new BlockList();
const v4: [string, number][] = [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8], // private
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12], // private
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // 6to4 relay
  ['192.168.0.0', 16], // private
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // reserved + broadcast
];
for (const [net, prefix] of v4) blocked.addSubnet(net, prefix, 'ipv4');
const v6: [string, number][] = [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['64:ff9b::', 96], // NAT64 (can reach IPv4 internals)
  ['100::', 64], // discard
  ['2001:db8::', 32], // documentation
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['ff00::', 8], // multicast
];
for (const [net, prefix] of v6) blocked.addSubnet(net, prefix, 'ipv6');

/** Expands the IPv4 inside an IPv4-mapped IPv6 address (::ffff:a.b.c.d or ::ffff:aabb:ccdd), else null. */
function mappedV4(ip: string): string | null {
  const m = /^(?:0{0,4}:){0,5}ffff:(.+)$/i.exec(ip.replace(/^\[|\]$/g, ''));
  if (!m) return null;
  const tail = m[1];
  if (isIP(tail) === 4) return tail;
  const h = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(tail);
  if (!h) return null;
  const hi = parseInt(h[1], 16);
  const lo = parseInt(h[2], 16);
  return `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
}

/** True when the address must never be contacted. Unparseable input counts as blocked (fail closed). */
export function isBlockedIp(ip: string): boolean {
  const bare = ip.replace(/^\[|\]$/g, '').split('%')[0];
  const family = isIP(bare);
  if (family === 0) return true;
  if (family === 4) return blocked.check(bare, 'ipv4');
  const inner = mappedV4(bare);
  if (inner) return blocked.check(inner, 'ipv4');
  return blocked.check(bare, 'ipv6');
}

export interface ParsedCameraUrl {
  url: URL;
  /** host[:port] only: safe to show to the centre, carries no path, query, user or password */
  display: string;
}

/** Validates a user-supplied camera URL. Throws Error('reason') with a short, non-sensitive reason. */
export function parseCameraUrl(input: string): ParsedCameraUrl {
  if (typeof input !== 'string' || input.length < 8 || input.length > 2048) throw new Error('bad length');
  if (/[\u0000-\u0020\u007f]/.test(input)) throw new Error('bad characters');
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error('not a url');
  }
  if (url.protocol !== 'https:') throw new Error('https only');
  if (url.username || url.password) throw new Error('no credentials in the address');
  const port = url.port ? Number(url.port) : 443;
  if (!ALLOWED_PORTS.has(port)) throw new Error('port not allowed');
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new Error('host not allowed');
  }
  if (isIP(host) !== 0) {
    if (isBlockedIp(host)) throw new Error('host not allowed');
  } else if (/^[0-9.]+$/.test(host) || /^0x/i.test(host)) {
    // decimal / octal / hex spellings of an IPv4 (2130706433, 0177.0.0.1): WHATWG URL normally rewrites these, refuse any leftover
    throw new Error('host not allowed');
  } else if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)) {
    throw new Error('host not allowed');
  }
  return { url, display: url.port ? `${host}:${url.port}` : host };
}
