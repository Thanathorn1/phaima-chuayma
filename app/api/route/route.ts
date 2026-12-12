import { parseLongdoRoute, type RoadRoute } from "@/lib/road-route";

/**
 * GET /api/route?flat=&flon=&tlat=&tlon= — road route for the กอ.ปภ. map (signed-in users only: proxy.ts).
 * Longdo checks the Referer of the map key, so the server asks it. Points must be in Thailand; shared 2-minute cache.
 */
const TTL_MS = 2 * 60 * 1000;
const cache = new Map<string, { at: number; body: RoadRoute }>();
const num = (v: string | null) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);
const inArea = (lat: number, lng: number) => lat >= 4 && lat <= 22 && lng >= 96 && lng <= 107;
const json = (status: number, body: unknown, maxAge = 0) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": maxAge ? `private, max-age=${maxAge}` : "no-store" },
  });

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const [flat, flon, tlat, tlon] = ["flat", "flon", "tlat", "tlon"].map((k) => num(q.get(k)));
  if (flat === null || flon === null || tlat === null || tlon === null || !inArea(flat, flon) || !inArea(tlat, tlon)) {
    return json(400, { error: "bad points" });
  }
  const key = process.env.NEXT_PUBLIC_LONGDO_KEY;
  if (!key) return json(503, { error: "no map key" });
  const ck = `${flat.toFixed(3)},${flon.toFixed(3)}>${tlat.toFixed(5)},${tlon.toFixed(5)}`;
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL_MS) return json(200, hit.body, 60);
  const u = new URL("https://api.longdo.com/RouteService/geojson/route");
  for (const [k, v] of [["flat", flat], ["flon", flon], ["tlat", tlat], ["tlon", tlon], ["mode", "t"], ["locale", "th"], ["key", key]] as const) {
    u.searchParams.set(k, String(v));
  }
  try {
    const r = await fetch(u, { headers: { Referer: `${new URL(request.url).origin}/` }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    const text = await r.text();
    const route = text.startsWith("{") ? parseLongdoRoute(JSON.parse(text)) : null; // errors come back as 200 + "throw '…'"
    if (!route) return json(502, { error: "no route" });
    if (cache.size > 2000) cache.clear();
    cache.set(ck, { at: Date.now(), body: route });
    return json(200, route, 60);
  } catch {
    return json(502, { error: "route unavailable" });
  }
}
