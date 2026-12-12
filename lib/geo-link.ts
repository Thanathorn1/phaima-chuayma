/**
 * Read a point from what people paste: a Google Maps link or "lat, lng".
 * Works offline (no request). Short links (maps.app.goo.gl, goo.gl/maps) only redirect, so the browser cannot read
 * them; the caller asks for the full link instead.
 */
export type GeoParse = { ok: true; lat: number; lng: number } | { ok: false; reason: "short" | "none" };

const inThaiArea = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

export function parseGeo(raw: string): GeoParse {
  const s = raw.trim();
  if (!s) return { ok: false, reason: "none" };
  if (/(^|\/\/)(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(s)) return { ok: false, reason: "short" };
  let text = s;
  try {
    text = decodeURIComponent(s);
  } catch {
    text = s;
  }
  const num = "(-?\\d{1,3}(?:\\.\\d+)?)";
  const patterns = [
    new RegExp(`!3d${num}!4d${num}`), // place pin in /maps/place/... (most exact)
    new RegExp(`[?&](?:q|query|ll|destination|daddr|center)=${num}\\s*,\\s*${num}`),
    new RegExp(`@${num},${num}`), // map centre in /maps/@lat,lng,zoom
    new RegExp(`^${num}\\s*,\\s*${num}$`), // plain "18.79, 98.98"
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (inThaiArea(lat, lng)) return { ok: true, lat, lng };
    }
  }
  return { ok: false, reason: "none" };
}

export const GEO_ERROR_TH = {
  short: "ลิงก์ย่อ (maps.app.goo.gl) อ่านพิกัดไม่ได้ เปิดลิงก์ใน Google Maps ก่อน แล้วคัดลอกลิงก์เต็มจากแถบที่อยู่ หรือกดค้างที่หมุดแล้วคัดลอกพิกัด",
  none: "ไม่พบพิกัดในลิงก์นี้ วางลิงก์ Google Maps หรือพิกัดแบบ 18.7883, 98.9853",
} as const;

/** Phone login: the auth system needs an email, so a phone number becomes a fixed internal address nobody has to remember. */
export const PHONE_EMAIL_DOMAIN = "phone.phaima.local";
export function phoneToEmail(phone: string): string {
  return `${phone.replace(/\D/g, "")}@${PHONE_EMAIL_DOMAIN}`;
}
/** "0812345678" / "081-234-5678" -> internal email; an email stays as it is (กอ.ปภ. accounts). */
export function loginId(input: string): string {
  const t = input.trim();
  const digits = t.replace(/[\s-]/g, "");
  return /^\d{9,10}$/.test(digits) ? phoneToEmail(digits) : t.toLowerCase();
}
