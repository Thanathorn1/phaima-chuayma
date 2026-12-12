/**
 * Road route (like Google Maps) for the กอ.ปภ. map, instead of straight lines (Film 21 Nov).
 * Longdo RouteService, the same provider as the backend ETA, asked by our own /api/route because Longdo checks the
 * Referer of the map key. Same logic as line/public/track/route.js on the LINE pages.
 */

export type Pt = { lat: number; lng: number };
export type RoadRoute = { latlngs: [number, number][]; meters: number; seconds: number };

/** Longdo GeoJSON -> [lat, lng] path in order (joints not doubled) + totals; null if unusable. */
export function parseLongdoRoute(geo: unknown): RoadRoute | null {
  const g = geo as { features?: unknown[]; data?: { distance?: unknown; interval?: unknown } } | null;
  const feats = Array.isArray(g?.features) ? g!.features : [];
  const pts: [number, number][] = [];
  let meters = 0;
  let secs = 0;
  for (const f of feats as { geometry?: { type?: string; coordinates?: unknown }; properties?: { distance?: unknown; interval?: unknown } }[]) {
    const c = f?.geometry?.type === "LineString" && Array.isArray(f.geometry.coordinates) ? (f.geometry.coordinates as unknown[]) : null;
    if (!c) continue;
    for (const p of c) {
      if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      const ll: [number, number] = [p[1] as number, p[0] as number];
      const last = pts[pts.length - 1];
      if (!last || last[0] !== ll[0] || last[1] !== ll[1]) pts.push(ll);
    }
    meters += Number(f?.properties?.distance) || 0;
    secs += Number(f?.properties?.interval) || 0;
  }
  if (pts.length < 2) return null;
  const total = Number(g?.data?.distance);
  return { latlngs: pts, meters: Number.isFinite(total) && total > 0 ? total : meters, seconds: Number(g?.data?.interval) || secs };
}

/** ~110 m cells for the start: a unit creeping along shares one answer. */
export const routeKey = (from: Pt, to: Pt) =>
  `${from.lat.toFixed(3)},${from.lng.toFixed(3)}>${to.lat.toFixed(5)},${to.lng.toFixed(5)}`;

const TTL_MS = 2 * 60 * 1000;
/** a failed or empty answer is asked again this soon (Longdo sometimes times out once, then answers) */
const RETRY_MS = 10 * 1000;
const cache = new Map<string, { at: number; route: RoadRoute | null; pending: boolean }>();

/** Cached road route or null; asks /api/route in the background and calls onReady when a new one arrives. Never throws. */
export function roadRoute(from: Pt | null, to: Pt | null, onReady: () => void, now = Date.now()): RoadRoute | null {
  if (!from || !to) return null;
  const k = routeKey(from, to);
  const hit = cache.get(k);
  if (hit && (hit.pending || now - hit.at < TTL_MS)) return hit.route;
  const entry = { at: now, route: hit?.route ?? null, pending: true };
  cache.set(k, entry);
  const qs = new URLSearchParams({ flat: String(from.lat), flon: String(from.lng), tlat: String(to.lat), tlon: String(to.lng) });
  fetch(`/api/route?${qs}`, { signal: AbortSignal.timeout(10_000) })
    .then((r) => (r.ok ? r.json() : null))
    .then((body: RoadRoute | null) => {
      if (body && Array.isArray(body.latlngs) && body.latlngs.length > 1) entry.route = body;
      entry.pending = false;
      entry.at = entry.route ? Date.now() : Date.now() - TTL_MS + RETRY_MS;
      if (entry.route) onReady();
      else setTimeout(onReady, RETRY_MS); // redraw then, which asks again
    })
    .catch(() => {
      entry.pending = false;
      entry.at = Date.now() - TTL_MS + RETRY_MS;
      setTimeout(onReady, RETRY_MS);
    });
  return entry.route;
}

export function routeLabel(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return "";
  return meters < 1000 ? `${Math.round(meters)} ม. ตามถนน` : `${(meters / 1000).toFixed(1)} กม. ตามถนน`;
}
