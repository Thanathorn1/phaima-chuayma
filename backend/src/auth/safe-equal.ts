import { timingSafeEqual } from 'node:crypto';

/** Constant-time compare of a header value with a configured key. An empty key never matches. */
export function safeEqual(sent: string | string[] | undefined, key: string): boolean {
  const a = Buffer.from(typeof sent === 'string' ? sent : '');
  const b = Buffer.from(key);
  return b.length > 0 && a.length === b.length && timingSafeEqual(a, b);
}
