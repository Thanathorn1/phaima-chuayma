const R = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

/** Straight-line distance in km. The design says "ระยะ X กม." = haversine from the team to the case. */
export function haversineKm(a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }) {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const fmtKm = (km: number | null) => (km == null ? "–" : `${km.toFixed(1)} กม.`);

export const waitMinutes = (createdAt: string, now = Date.now()) =>
  Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 60000));

/** "42 นาที", "1 ชม. 5 นาที", "31 ชม." (Film test #5: long waits must not show 1862 นาที). */
export function fmtDuration(min: number) {
  if (min < 60) return `${min} นาที`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h < 10 && m > 0 ? `${h} ชม. ${m} นาที` : `${h} ชม.`;
}

/** Big number + unit for the queue card: { value: "42", unit: "นาที" } or { value: "31", unit: "ชม." }. */
export function shortDuration(min: number) {
  return min < 60 ? { value: String(min), unit: "นาที" } : { value: String(Math.floor(min / 60)), unit: "ชม." };
}

export const fmtTime = (iso: string | Date | null | undefined) =>
  iso ? new Date(iso).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", hour12: false }) : "–";

/** Google Maps directions link, opens the native app on iPad / phone. */
export const navUrl = (lat: number, lng: number) =>
  `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
