// GET /api/geo?q=… — search for the victim's location in the report form.
// Accepts "18.79, 98.98", a Google Maps link (long or maps.app.goo.gl) or a place name (OpenStreetMap Nominatim, Thailand only).
import { parseLocation, isShortMapsLink, isGoogleMapsUrl, placeText, cleanThaiAddress, resolveShortLink } from '../lib/geo.js';

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export async function GET(request) {
  const params = new URL(request.url).searchParams;
  const q = (params.get('q') ?? '').trim().slice(0, 300);
  // Where the reporter's map is looking (default view: Chiang Mai). Used only to rank results by distance.
  const near = { lat: Number(params.get('lat')), lng: Number(params.get('lng')) };
  const byDistance = (rows) =>
    Number.isFinite(near.lat) && Number.isFinite(near.lng) && near.lat !== 0
      ? rows.map((r) => ({ ...r, km: Math.round(km(near, r)) })).sort((a, b) => a.km - b.km)
      : rows;
  if (q.length < 2) return json(400, { error: 'พิมพ์ชื่อสถานที่ พิกัด หรือวางลิงก์ Google Maps' });

  const direct = parseLocation(q);
  if (direct) return json(200, { results: [{ name: `พิกัด ${direct.lat}, ${direct.lng}`, ...direct }] });

  let text = q;
  let fromLink = false;
  if (isShortMapsLink(q) || isGoogleMapsUrl(q)) {
    try {
      const full = isShortMapsLink(q) ? await resolveShortLink(q) : q;
      const p = full && parseLocation(full);
      if (p) return json(200, { results: [{ name: `จากลิงก์ Google Maps (${p.lat}, ${p.lng})`, ...p }] });
      // Shared addresses come as ?q=<address text> with no coordinates: search that text instead.
      const addr = full && placeText(full);
      if (addr) {
        text = addr;
        fromLink = true;
      }
    } catch (err) {
      console.error('maps link', err.message); // never log the link or address: it can be someone's home
    }
    if (!fromLink) {
      return json(200, { results: [], error: 'อ่านตำแหน่งจากลิงก์นี้ไม่ได้ ลองกดค้างที่หมุดใน Google Maps แล้วคัดลอกตัวเลขพิกัดมาวาง' });
    }
  } else if (/^https?:\/\//i.test(q)) {
    return json(200, { results: [], error: 'ลิงก์นี้ไม่มีพิกัด ลองวางพิกัดตัวเลข เช่น 18.7883, 98.9853' });
  }

  // 1) Longdo Map search (Thai addresses down to house number). Falls back to OpenStreetMap when there is no key or no hit.
  const longdo = await longdoSearch(text, fromLink ? 1 : 20).catch((err) => {
    console.error('longdo', err.message);
    return [];
  });
  if (longdo.length) return json(200, { results: byDistance(longdo).slice(0, fromLink ? 1 : 5), source: 'longdo' });

  // Longdo matches one name at a time: "หอลูกวาด แม่โจ้" finds nothing, "แม่โจ้" does. Try each word (last first, usually the
  // area) and say clearly that this is only a nearby place.
  const parts = cleanThaiAddress(text).split(/\s+/).filter((w) => w.length >= 3 && !/^\d+$/.test(w));
  if (!fromLink && parts.length > 1) {
    for (const w of parts.slice().reverse().slice(0, 3)) {
      const hits = byDistance(await longdoSearch(w, 20).catch(() => [])).slice(0, 5);
      if (hits.length) {
        return json(200, {
          results: hits.map((r) => ({ ...r, name: `ใกล้เคียง: ${r.name}` })),
          source: 'longdo',
          approx: true,
          error: `ไม่พบ "${text.slice(0, 40)}" ในแผนที่ เลือกสถานที่ใกล้เคียงด้านล่าง แล้วลากหมุดไปที่ผู้ประสบภัย`,
        });
      }
    }
  }

  // 2) Place name via Nominatim. Usage policy: identify the app, low volume; nothing but the search text is sent.
  try {
    const search = async (query) => {
      const u = new URL('https://nominatim.openstreetmap.org/search');
      u.search = new URLSearchParams({ q: query, format: 'jsonv2', countrycodes: 'th', limit: '5', 'accept-language': 'th' }).toString();
      const call = () =>
        fetch(u, { headers: { 'user-agent': 'phaima-line/0.1 (disaster report prototype)' }, signal: AbortSignal.timeout(8000) });
      const res = await call().catch(() => call()); // the first call after a cold start is sometimes slow
      if (!res.ok) throw new Error(`nominatim ${res.status}`);
      return res.json();
    };
    // Thai addresses ("44 ถ.… ตำบล… อำเภอ… จังหวัด…") are often too detailed for OpenStreetMap:
    // drop the leading parts (house no., road, sub-district) until something matches. Max 4 calls, 1 s apart (Nominatim policy).
    const words = cleanThaiAddress(text).split(/\s+/).filter(Boolean);
    let rows = [];
    let approx = false;
    for (let drop = 0; drop < 4 && drop < words.length; drop++) {
      if (drop) await new Promise((r) => setTimeout(r, 1000));
      rows = await search(words.slice(drop).join(' '));
      if (rows.length) {
        approx = drop > 0;
        break;
      }
      if (words.length < 3) break;
    }
    const results = rows
      .slice(0, fromLink || approx ? 1 : 5)
      .map((r) => ({
        name: `${approx ? 'ตำแหน่งโดยประมาณ: ' : ''}${String(r.display_name ?? '').slice(0, 160)}`,
        lat: +Number(r.lat).toFixed(6),
        lng: +Number(r.lon).toFixed(6),
      }))
      .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng));
    return json(200, results.length ? { results, approx } : { results, error: 'ไม่พบสถานที่นี้ ลองพิมพ์ชื่ออำเภอ/ตำบล หรือแตะแผนที่เอง' });
  } catch (err) {
    console.error('geocode', err.message);
    return json(200, { results: [], error: 'ค้นหาไม่ได้ตอนนี้ กรุณาแตะแผนที่หรือวางพิกัดแทน' });
  }
}

/** Longdo Map search API. The key is restricted to our domains, so the request names our site as Referer. */
async function longdoSearch(keyword, limit) {
  const key = process.env.LONGDO_API_KEY;
  if (!key) return [];
  const u = new URL('https://search.longdo.com/mapsearch/json/search');
  u.search = new URLSearchParams({ keyword, limit: String(limit), locale: 'th', key }).toString();
  const res = await fetch(u, {
    headers: { referer: process.env.PUBLIC_URL || 'https://phaima-line.vercel.app' },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`status ${res.status}`);
  const body = await res.json();
  return (body?.data ?? [])
    .map((r) => ({
      name: [r.name, r.address].filter(Boolean).join(' · ').slice(0, 160),
      lat: +Number(r.lat).toFixed(6),
      lng: +Number(r.lon).toFixed(6),
    }))
    .filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lng) && r.lat !== 0);
}

/** Straight-line distance in km. */
function km(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
