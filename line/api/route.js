// GET /api/route?flat=&flon=&tlat=&tlon= — road route for the maps on /track/ and /mission/ (Film 21 Nov: a line along
// the roads like Google Maps, not a straight line). Longdo RouteService checks the Referer of the map key and phones
// often send none (our pages use no-referrer so their link tokens never leak), so the server asks Longdo instead.
// Shared cache: everyone looking at the same case uses one Longdo call. Answer: {latlngs:[[lat,lng]…], meters, seconds}.
import { parseRoute } from '../public/track/route.js';

const env = (k) => process.env[k] ?? '';
const json = (status, body, maxAge = 0) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': maxAge ? `public, max-age=${maxAge}` : 'no-store' } });

const TTL_MS = 2 * 60 * 1000;
const cache = new Map(); // key -> { at, body }
const num = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
// Thailand and around: anything else is not ours to route (and keeps the key from being used as a free proxy)
const inArea = (lat, lng) => lat >= 4 && lat <= 22 && lng >= 96 && lng <= 107;

export async function GET(request) {
  const q = new URL(request.url).searchParams;
  const [flat, flon, tlat, tlon] = ['flat', 'flon', 'tlat', 'tlon'].map((k) => num(q.get(k)));
  if ([flat, flon, tlat, tlon].some((v) => v === null) || !inArea(flat, flon) || !inArea(tlat, tlon)) return json(400, { error: 'bad points' });
  if (!env('LONGDO_API_KEY')) return json(503, { error: 'no map key' });
  // ~110 m cells for the start, so a unit creeping along shares one answer
  const key = `${flat.toFixed(3)},${flon.toFixed(3)}>${tlat.toFixed(5)},${tlon.toFixed(5)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return json(200, hit.body, 60);
  const u = new URL('https://api.longdo.com/RouteService/geojson/route');
  for (const [k, v] of [['flat', flat], ['flon', flon], ['tlat', tlat], ['tlon', tlon], ['mode', 't'], ['locale', 'th'], ['key', env('LONGDO_API_KEY')]]) u.searchParams.set(k, String(v));
  try {
    const r = await fetch(u, { headers: { Referer: (env('PUBLIC_URL') || 'https://phaima-line.vercel.app') + '/' }, signal: AbortSignal.timeout(8000) });
    const text = await r.text();
    const route = text.startsWith('{') ? parseRoute(JSON.parse(text)) : null; // errors come back as 200 + "throw '…'"
    if (!route) return json(502, { error: 'no route' });
    if (cache.size > 2000) cache.clear();
    cache.set(key, { at: Date.now(), body: route });
    return json(200, route, 60);
  } catch (err) {
    console.warn('route', err.name);
    return json(502, { error: 'route unavailable' });
  }
}
