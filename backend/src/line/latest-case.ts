/**
 * "ติดตามความช่วยเหลือ" on the LINE rich menu: the reporter's latest case and its tracking link (Film asked 20 Nov;
 * written by Donnie for Aum). Pure functions, no imports, so `node --test` runs them directly.
 * Only what the bot needs to answer: no message text, phone, address, coordinates or LINE id. The tracking token is
 * only inside track_url (it is the key to the public page).
 */

/** The tracking page of a closed case works for 7 days (spec command-center R10, FRONTEND_GUIDE 8c). */
export const LINK_DAYS = 7;

export interface LatestCaseRow {
  code: string | null;
  status: string;
  hazard_type: string;
  created_at: string;
  closed_at: string | null;
  track_token: string | null;
}

export interface LatestCase {
  code: string | null;
  status: string;
  hazard_type: string;
  created_at: string;
  closed_at: string | null;
  closed: boolean;
  track_url: string | null;
}

const time = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
};

/** The newest row by created_at (rows with an unreadable date count as oldest). */
export function pickLatest<T extends { created_at: string }>(rows: T[]): T | null {
  if (!rows.length) return null;
  return [...rows].sort((a, b) => time(b.created_at) - time(a.created_at))[0];
}

/** Same joining rule as integrations/links.ts pageUrl (kept here so this file has no imports). */
function joinUrl(base: string | undefined, token: string | null): string | null {
  if (!base || !token) return null;
  return base.endsWith('/') || base.endsWith('=') ? `${base}${token}` : `${base}/${token}`;
}

/** null = nothing to show (no case, or the link of a closed case has expired). */
export function shapeLatest(row: LatestCaseRow | null, nowMs: number, trackBase: string | undefined): LatestCase | null {
  if (!row) return null;
  const closed = row.status === 'done' || row.closed_at !== null;
  if (closed && row.closed_at && nowMs - time(row.closed_at) > LINK_DAYS * 86_400_000) return null;
  return {
    code: row.code,
    status: row.status,
    hazard_type: row.hazard_type,
    created_at: row.created_at,
    closed_at: row.closed_at,
    closed,
    track_url: joinUrl(trackBase, row.track_token),
  };
}
