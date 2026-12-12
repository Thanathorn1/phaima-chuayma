/**
 * Road events near a case (leader-tools R4). Pure helpers, no Nest imports. Provider replies are untrusted.
 * Road cameras were removed 21 Nov (iTIC images need a login): the team sends its own photos/videos instead
 * (`backend/src/media`).
 */

export const MAX_EVENTS = 10;

export interface RoadEvent {
  id: string;
  title: string;
  description: string | null;
  type: string | null;
  lat: number;
  lng: number;
  distance_km: number;
  start: string | null;
  stop: string | null;
  source: string;
  contributor: string | null;
  link: string;
}

/** Straight-line distance in km (haversine), same formula as distance_m() in SQL. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

function str(v: unknown, max = 300): string | null {
  if (typeof v === 'number') return String(v);
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s ? s.slice(0, max) : null;
}

function num(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

function validPoint(lat: number | null, lng: number | null): boolean {
  return lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
}

/** A list may come as the root array or under data / cameras / result / items. */
export function listOf(raw: unknown): Record<string, unknown>[] {
  const arr = Array.isArray(raw)
    ? raw
    : typeof raw === 'object' && raw !== null
      ? (['data', 'cameras', 'result', 'items'].map((k) => (raw as Record<string, unknown>)[k]).find(Array.isArray) ?? [])
      : [];
  return (arr as unknown[]).filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x));
}

/** Longdo event page for an event id (the feed's own link is `https://traffic.longdo.com/e/A00992132`). */
export function longdoEventLink(eid: string): string {
  return `https://traffic.longdo.com/e/A${eid.padStart(8, '0')}`;
}

/**
 * Road events from the public feed https://event.longdo.com/feed/json near the pin: within radius, not ended,
 * newest first, at most 10, with source and time.
 */
export function nearbyRoadEvents(raw: unknown, lat: number, lng: number, radiusKm: number, nowMs = Date.now()): RoadEvent[] {
  const out: (RoadEvent & { _start: number })[] = [];
  for (const r of listOf(raw)) {
    const elat = num(r.latitude);
    const elng = num(r.longitude);
    const eid = str(r.eid, 20);
    if (!validPoint(elat, elng) || !eid || !/^\d+$/.test(eid)) continue;
    const stop = str(r.stop, 30);
    if (stop && Date.parse(`${stop.replace(' ', 'T')}+07:00`) < nowMs) continue; // feed times are Thai local time
    const km = round1(distanceKm(lat, lng, elat!, elng!));
    if (km > radiusKm) continue;
    const start = str(r.start, 30);
    out.push({
      id: eid,
      title: str(r.title, 200) ?? str(r.title_en, 200) ?? 'เหตุการณ์จราจร',
      description: str(r.description, 600),
      type: str(r.icon, 40) ?? str(r.type, 10),
      lat: elat!,
      lng: elng!,
      distance_km: km,
      start,
      stop,
      source: 'Longdo Traffic',
      contributor: str(r.contributor, 100),
      link: longdoEventLink(eid),
      _start: start ? Date.parse(`${start.replace(' ', 'T')}+07:00`) || 0 : 0,
    });
  }
  return out
    .sort((a, b) => b._start - a._start)
    .slice(0, MAX_EVENTS)
    .map(({ _start, ...e }) => e);
}
