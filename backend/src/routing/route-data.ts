/**
 * Road distance and travel time (team decision: Longdo Map). Pure helpers, no Nest imports.
 * Longdo RouteService answers HTTP 200 even on errors, with JavaScript like `throw 'Route Service API Key Error';`,
 * so a reply only counts if it parses as JSON and has a positive distance (metres) and interval (seconds).
 */

export const ROUTE_URL = 'https://api.longdo.com/RouteService/json/route/guide';

export interface Point {
  lat: number;
  lng: number;
}

export interface Leg {
  distance_km: number;
  /** minutes, rounded up */
  duration_min: number | null;
  /** 'road' = Longdo route (fastest, with traffic) · 'straight' = fallback, routing was not available */
  distance_source: 'road' | 'straight';
}

/** Straight-line distance in km (haversine), same as distance_m() in SQL. */
export function straightKm(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const round1 = (n: number) => Math.round(n * 10) / 10;

export function straightLeg(a: Point, b: Point): Leg {
  return { distance_km: round1(straightKm(a, b)), duration_min: null, distance_source: 'straight' };
}

/** mode=t: fastest route using live traffic. */
export function routeUrl(from: Point, to: Point, key: string): string {
  const u = new URL(ROUTE_URL);
  u.searchParams.set('flat', String(from.lat));
  u.searchParams.set('flon', String(from.lng));
  u.searchParams.set('tlat', String(to.lat));
  u.searchParams.set('tlon', String(to.lng));
  u.searchParams.set('mode', 't');
  u.searchParams.set('locale', 'th');
  u.searchParams.set('key', key);
  return u.toString();
}

function num(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
}

/** The route object may be the root, `data[0]` or `data`. */
function routeObject(raw: unknown): Record<string, unknown> | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const d = r.data;
  if (Array.isArray(d) && typeof d[0] === 'object' && d[0] !== null) return d[0] as Record<string, unknown>;
  if (typeof d === 'object' && d !== null && !Array.isArray(d)) return d as Record<string, unknown>;
  return r;
}

/** Longdo reply → Leg, or null if it is an error / has no usable distance. */
export function parseRoute(body: string): Leg | null {
  let raw: unknown;
  try {
    raw = JSON.parse(body);
  } catch {
    return null;
  }
  const r = routeObject(raw);
  if (!r) return null;
  const metres = num(r.distance);
  const seconds = num(r.interval) ?? num(r.duration);
  if (metres === null || metres <= 0 || metres > 3_000_000) return null;
  return {
    distance_km: round1(metres / 1000),
    duration_min: seconds !== null && seconds > 0 ? Math.ceil(seconds / 60) : null,
    distance_source: 'road',
  };
}

/** Fastest first; teams without a travel time go after, by distance. */
export function byFastest<T extends Leg>(a: T, b: T): number {
  if (a.duration_min !== null && b.duration_min !== null) return a.duration_min - b.duration_min;
  if (a.duration_min !== null) return -1;
  if (b.duration_min !== null) return 1;
  return a.distance_km - b.distance_km;
}

/** ~100 m grid so nearby requests share one Longdo call. */
export function cacheKey(from: Point, to: Point): string {
  const f = (n: number) => n.toFixed(3);
  return `${f(from.lat)},${f(from.lng)}>${f(to.lat)},${f(to.lng)}`;
}
