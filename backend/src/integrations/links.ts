import { createHash, randomBytes } from 'node:crypto';

/**
 * Public page links (command-center R10 tracking page, R3.8 mission link). The pages are Film's (LINE/LIFF);
 * their base URLs come from env so the backend does not guess them:
 *   TRACK_BASE_URL   e.g. https://phaima-line.vercel.app/track/   → + track_token
 *   MISSION_BASE_URL e.g. https://phaima-line.vercel.app/mission/ → + mission token
 * Not set = no url, only the token is returned.
 */
export function pageUrl(base: string | undefined, token: string | null | undefined): string | null {
  if (!base || !token) return null;
  return base.endsWith('/') || base.endsWith('=') ? `${base}${token}` : `${base}/${token}`;
}

/** 64 hex chars; only the SHA-256 is stored, so a leaked database does not leak working links */
export function newMissionToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('hex');
  return { token, hash: hashMissionToken(token) };
}

export function hashMissionToken(token: string): string {
  return createHash('sha256').update(`phaima-mission:${token}`).digest('hex');
}

export const TOKEN_RE = /^[0-9a-f]{64}$/;
