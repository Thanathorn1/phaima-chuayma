// Turn what a reporter types into map points: pasted coordinates, a Google Maps link, or a place name.

const num = (s) => Number.parseFloat(s);
const valid = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/**
 * Coordinates from text or a Google Maps URL, or null. Order matters: in a Maps place URL
 * "!3d…!4d…" is the pinned place, while "@lat,lng" is only where the map was centred.
 */
export function parseLocation(text) {
  const s = String(text ?? '').trim();
  if (!s) return null;
  let decoded = s;
  try {
    decoded = decodeURIComponent(s);
  } catch {
    /* keep raw */
  }
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll|destination|center)=(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/,
    /^\s*\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?\s*$/,
  ];
  for (const re of patterns) {
    const m = decoded.match(re);
    if (m) {
      const lat = num(m[1]);
      const lng = num(m[2]);
      if (valid(lat, lng)) return { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
    }
  }
  return null;
}

// Only Google's own short-link hosts are followed (no open redirect / SSRF to other hosts).
const SHORT_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl']);
const GOOGLE_HOST = /(^|\.)google\.[a-z.]+$|(^|\.)goo\.gl$/;

export function isShortMapsLink(text) {
  try {
    const u = new URL(String(text).trim());
    return u.protocol === 'https:' && SHORT_HOSTS.has(u.hostname);
  } catch {
    return false;
  }
}

/** Follow a maps.app.goo.gl link (max 4 hops, Google hosts only) and return the final URL, or null. */
export async function resolveShortLink(link, fetchImpl = fetch) {
  let url = String(link).trim();
  for (let i = 0; i < 4; i++) {
    const u = new URL(url);
    if (u.protocol !== 'https:' || !GOOGLE_HOST.test(u.hostname)) return null;
    if (parseLocation(url)) return url;
    const res = await fetchImpl(url, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
    const next = res.headers.get('location');
    if (!next) return url;
    url = new URL(next, url).toString();
  }
  return url;
}

export function isGoogleMapsUrl(text) {
  try {
    const u = new URL(String(text).trim());
    return u.protocol === 'https:' && GOOGLE_HOST.test(u.hostname) && (u.hostname.startsWith('maps.') || u.pathname.startsWith('/maps'));
  } catch {
    return false;
  }
}

/** The place/address text in a Google Maps URL (?q= or /maps/place/<name>/), for a text search. */
export function placeText(url) {
  try {
    const u = new URL(url);
    const q = u.searchParams.get('q') || u.searchParams.get('query');
    if (q) return q.trim().slice(0, 300);
    const m = u.pathname.match(/\/maps\/place\/([^/]+)/);
    if (m) return decodeURIComponent(m[1].replace(/\+/g, ' ')).trim().slice(0, 300);
  } catch {
    /* not a URL */
  }
  return null;
}

/** Remove what OpenStreetMap does not match in Thai addresses: admin-level words, postcode, country. */
export function cleanThaiAddress(text) {
  return String(text)
    .replace(/\b\d{5}\b/g, ' ')
    .replace(/ประเทศไทย|Thailand/gi, ' ')
    .replace(/(ตำบล|อำเภอ|จังหวัด|แขวง|เขต|ถนน|ซอย|หมู่ที่|หมู่บ้าน|ต\.|อ\.|จ\.|ถ\.|ซ\.|ม\.)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
