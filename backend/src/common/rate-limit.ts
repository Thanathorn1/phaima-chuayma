import type { Request } from 'express';
import { ApiError } from './api-error.js';

/** Per Vercel instance, enough to stop a script hammering a public link: 60 calls / minute / IP. */
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const hits = new Map<string, { start: number; n: number }>();

/**
 * The caller's IP as the platform saw it. The LEFT-most x-forwarded-for entry is written by the client and can be anything
 * (security review 2 Dec, finding 9), so: Vercel's own header first, then the RIGHT-most x-forwarded-for entry (the one
 * the last proxy we trust appended: AWS ALB / API Gateway / CloudFront), then the socket.
 */
export function clientIp(req: Pick<Request, 'headers' | 'socket'>): string {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[v.length - 1] : v);
  const vercel = one(req.headers['x-vercel-forwarded-for'])?.split(',')[0]?.trim();
  if (vercel) return vercel;
  const xff = one(req.headers['x-forwarded-for'])?.split(',').map((s) => s.trim()).filter(Boolean);
  if (xff?.length) return xff[xff.length - 1];
  return req.socket?.remoteAddress || 'unknown';
}

export function limitPublic(req: Request): void {
  const ip = clientIp(req);
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.start > WINDOW_MS) {
    if (hits.size > 5000) hits.clear();
    hits.set(ip, { start: now, n: 1 });
    return;
  }
  if (++h.n > MAX_PER_WINDOW) throw new ApiError('RATE_LIMITED', 'too many requests, wait a minute');
}

const keyed = new Map<string, { start: number; n: number }>();

/** Per-key limiter (e.g. per member for camera snapshots). Per Vercel instance, like limitPublic. */
export function limitKey(key: string, max: number, windowMs = 60_000): void {
  const now = Date.now();
  const h = keyed.get(key);
  if (!h || now - h.start > windowMs) {
    if (keyed.size > 5000) keyed.clear();
    keyed.set(key, { start: now, n: 1 });
    return;
  }
  if (++h.n > max) throw new ApiError('RATE_LIMITED', 'too many requests, wait a minute');
}
