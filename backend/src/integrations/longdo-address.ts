/**
 * Turn a Longdo Map reverse-geocoding reply (GET https://api.longdo.com/map/services/address) into one Thai line.
 * Pure helpers, no Nest imports, so `npm test` can run them directly.
 *
 * Longdo answers HTTP 200 even on errors, with a JavaScript body such as `throw 'Geo Service API Key Error';`,
 * so the body must parse as a JSON object with at least one place field; anything else means "no address".
 */

/** Most specific first. Longdo already puts the Thai prefix in the value (แขวง/เขต, ต./อ./จ.). */
const FIELDS = ['aoi', 'road', 'subdistrict', 'district', 'province', 'postcode'] as const;

export const MAX_ADDRESS_LENGTH = 300;

export function formatLongdoAddress(raw: unknown): string | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const parts: string[] = [];
  for (const f of FIELDS) {
    const v = r[f];
    if (typeof v !== 'string') continue;
    const s = v.trim();
    if (s && !parts.includes(s)) parts.push(s);
  }
  // A postcode alone is not an address the team can use.
  if (parts.length === 0 || (parts.length === 1 && typeof r.postcode === 'string' && parts[0] === r.postcode.trim())) {
    return null;
  }
  return parts.join(' ').slice(0, MAX_ADDRESS_LENGTH);
}

export function parseLongdoBody(body: string): string | null {
  return parseLongdoPlace(body)?.address ?? null;
}

/** Pieces for the readable case code (จังหวัด · จุดสังเกต · อำเภอ · ตำบล · NNN). */
export interface PlaceParts {
  province: string | null;
  landmark: string | null;
  district: string | null;
  subdistrict: string | null;
}

export function longdoParts(raw: unknown): PlaceParts | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const s = (k: string) => (typeof r[k] === 'string' && (r[k] as string).trim() ? (r[k] as string).trim().slice(0, 60) : null);
  const parts = { province: s('province'), landmark: s('aoi'), district: s('district'), subdistrict: s('subdistrict') };
  return Object.values(parts).some(Boolean) ? parts : null;
}

export function parseLongdoPlace(body: string): { address: string | null; parts: PlaceParts | null } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return null; // e.g. `throw 'Geo Service API Key Error';`
  }
  const address = formatLongdoAddress(raw);
  const parts = longdoParts(raw);
  return address || parts ? { address, parts } : null;
}
