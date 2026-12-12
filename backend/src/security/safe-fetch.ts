import { lookup as dnsLookup } from 'node:dns';
import { request } from 'node:https';
import { isBlockedIp } from './ssrf.js';

export interface SafeFetchResult {
  status: number;
  contentType: string;
  body: Buffer;
}

export class SafeFetchError extends Error {
  constructor(readonly reason: 'blocked' | 'timeout' | 'too_large' | 'network' | 'bad_status') {
    super(reason);
    this.name = 'SafeFetchError';
  }
}

/**
 * GET over https to an address a user supplied (already checked by parseCameraUrl).
 *  - The IP is validated INSIDE the connect-time DNS lookup, so the address we check is the address we connect to
 *    (a second DNS answer after the check, "DNS rebinding", can not point us at an internal host).
 *  - No redirects (a redirect could hop to an internal address), 5 s overall timeout, response capped at maxBytes.
 *  - TLS certificates are verified (default). Self-signed cameras must be fronted by a valid certificate.
 */
export function safeGet(url: URL, opts: { timeoutMs?: number; maxBytes?: number } = {}): Promise<SafeFetchResult> {
  const timeoutMs = opts.timeoutMs ?? 5000;
  const maxBytes = opts.maxBytes ?? 2 * 1024 * 1024;
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      fn();
    };
    const req = request(
      url,
      {
        method: 'GET',
        headers: { Accept: 'image/jpeg,image/png,*/*;q=0.1', 'User-Agent': 'phaima-camera-proxy' },
        lookup: (hostname, options, cb) => {
          dnsLookup(hostname, { ...options, all: true }, (err, addrs) => {
            if (err) return cb(err, '', 4);
            const list = Array.isArray(addrs) ? addrs : [];
            const ok = list.filter((a) => !isBlockedIp(a.address));
            if (list.length === 0 || ok.length !== list.length) return cb(new Error('blocked'), '', 4);
            if (options.all) return (cb as unknown as (e: null, a: typeof list) => void)(null, list);
            return cb(null, list[0].address, list[0].family);
          });
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (c: Buffer) => {
          size += c.length;
          if (size > maxBytes) {
            finish(() => reject(new SafeFetchError('too_large')));
            res.destroy();
            return;
          }
          chunks.push(c);
        });
        res.on('end', () =>
          finish(() =>
            resolve({ status: res.statusCode ?? 0, contentType: String(res.headers['content-type'] ?? ''), body: Buffer.concat(chunks) }),
          ),
        );
        res.on('error', () => finish(() => reject(new SafeFetchError('network'))));
      },
    );
    const timer = setTimeout(() => {
      finish(() => reject(new SafeFetchError('timeout')));
      req.destroy();
    }, timeoutMs);
    req.on('error', (e) => finish(() => reject(new SafeFetchError(e.message === 'blocked' ? 'blocked' : 'network'))));
    req.end();
  });
}
