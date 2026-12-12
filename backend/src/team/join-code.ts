import { createHash, createHmac, randomInt } from 'node:crypto';

/** 6-digit one-time join code (leader-tools R2). Only its hash is stored; the code is shown to the leader once. */
export function newJoinCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/**
 * Join codes have only 10^6 values, so a plain SHA-256 of one can be reversed in a blink by anyone who reads the table.
 * With JOIN_CODE_PEPPER set (a secret kept only in the API's env) the stored value is HMAC-SHA256(pepper, code):
 * a database leak alone no longer reveals the codes. Without the pepper we fall back to the old hash so nothing breaks.
 */
export function hashJoinCode(
  code: string,
  pepper: string | undefined = process.env.JOIN_CODE_PEPPER,
  production: boolean = process.env.NODE_ENV === 'production',
): string {
  const secret = pepper?.trim();
  // Fail closed in production (security review 2 Dec, finding 19): no pepper = no new codes, never the weak hash.
  if (!secret && production) throw new Error('JOIN_CODE_PEPPER is not set');
  if (!secret) return legacyJoinCodeHash(code);
  return createHmac('sha256', secret).update(`phaima-join:${code}`).digest('hex');
}

/** Hash used before the pepper existed. `TeamService.join` still accepts it for codes issued earlier (they expire anyway). */
export function legacyJoinCodeHash(code: string): string {
  return createHash('sha256').update(`phaima-join:${code}`).digest('hex');
}

/**
 * Client IP for the rate limit, hashed so no raw IP is stored (PDPA). Takes the RIGHT-most x-forwarded-for entry: the
 * left-most is written by the client and would let one attacker look like many (security review 2 Dec, finding 9).
 */
export function hashIp(forwardedFor: string | string[] | undefined, fallback: string | undefined): string {
  const raw = Array.isArray(forwardedFor) ? forwardedFor[forwardedFor.length - 1] : forwardedFor;
  const parts = raw?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  const ip = parts[parts.length - 1] || fallback || 'unknown';
  return createHash('sha256').update(`phaima-ip:${ip}`).digest('hex');
}
