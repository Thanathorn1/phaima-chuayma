// Road route on the maps of /track/ (reporter) and /mission/ (crew): a line along the roads like Google Maps,
// instead of a straight line. Longdo RouteService (same provider the backend uses for the ETA) through our own
// /api/route (Longdo checks the Referer of the key; phones and our no-referrer pages send none).
// Pure helpers are exported for test/route.test.js; api/route.js reuses parseRoute.

export const ROUTE_URL = '/api/route';
/** Ask again only when the unit moved more than ~150 m (3 decimals ≈ 110 m) or the answer is older than 2 minutes. */
const GRID = 1000;
const TTL_MS = 2 * 60 * 1000;

/** Same key for nearby starts, so a unit creeping along does not call Longdo every 15 s. */
export function routeKey(from, to) {
  const r = (n) => Math.round(n * GRID) / GRID;
  return `${r(from.lat)},${r(from.lng)}>${to.lat.toFixed(5)},${to.lng.toFixed(5)}`;
}

/** Longdo GeoJSON → [[lat, lng], …] in order, plus total metres and seconds; null if unusable. */
export function parseRoute(geo) {
  const feats = Array.isArray(geo?.features) ? geo.features : [];
  const pts = [];
  let meters = 0;
  let secs = 0;
  for (const f of feats) {
    const c = f?.geometry?.type === 'LineString' ? f.geometry.coordinates : null;
    if (!Array.isArray(c)) continue;
    for (const p of c) {
      if (!Array.isArray(p) || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
      const ll = [p[1], p[0]];
      const last = pts[pts.length - 1];
      if (!last || last[0] !== ll[0] || last[1] !== ll[1]) pts.push(ll);
    }
    meters += Number(f?.properties?.distance) || 0;
    secs += Number(f?.properties?.interval) || 0;
  }
  if (pts.length < 2) return null;
  const total = Number(geo?.data?.distance);
  return { latlngs: pts, meters: Number.isFinite(total) && total > 0 ? total : meters, seconds: Number(geo?.data?.interval) || secs };
}

const cache = new Map();

/**
 * The road route from → to, or null (no map key configured, Longdo down, no route). Never throws.
 * `key` is only a switch: the server holds the real key.
 * `onReady` is called once when a new route arrives, so the page can redraw.
 */
export function roadRoute(key, from, to, onReady, now = Date.now(), fetchImpl = globalThis.fetch) {
  if (!key || !from || !to) return null;
  const k = routeKey(from, to);
  const hit = cache.get(k);
  if (hit && (hit.pending || now - hit.at < TTL_MS)) return hit.route;
  const entry = { at: now, route: hit?.route ?? null, pending: true };
  cache.set(k, entry);
  const qs = new URLSearchParams({ flat: String(from.lat), flon: String(from.lng), tlat: String(to.lat), tlon: String(to.lng) });
  Promise.resolve()
    .then(() => fetchImpl(`${ROUTE_URL}?${qs}`, { signal: AbortSignal.timeout(10000) }))
    .then((r) => (r.ok ? r.json() : null))
    .then((body) => {
      const ok = body && Array.isArray(body.latlngs) && body.latlngs.length > 1 ? body : null;
      entry.route = ok ?? entry.route;
      entry.pending = false;
      entry.at = Date.now();
      if (entry.route && onReady) onReady();
    })
    .catch(() => { entry.pending = false; });
  return entry.route;
}

export const _clearRouteCache = () => cache.clear();

/** "2.7 กม. ตามถนน" for the label on the route line. */
export function routeLabel(meters, tr = (s, p) => s.replace(/\{(\w+)\}/g, (m, k) => p[k])) {
  if (!Number.isFinite(meters) || meters <= 0) return '';
  const dist = meters < 1000 ? tr('{dist} ม.', { dist: Math.round(meters) }) : tr('{dist} กม.', { dist: (meters / 1000).toFixed(1) });
  return tr('{dist} ตามถนน', { dist });
}
