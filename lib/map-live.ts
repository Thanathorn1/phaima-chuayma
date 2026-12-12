import type * as Leaflet from "leaflet";
/** how the unit travels (shown as the pin icon) */
export type Vehicle = "boat" | "car";

/** Lucide icons inlined as strings, because Leaflet divIcons take HTML. */
const svg = (body: string, size = 22) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const SHIP_SVG = svg(
  '<path d="M12 10.189V14"/><path d="M12 2v3"/><path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/><path d="M19.38 20A11.6 11.6 0 0 0 21 14l-8.188-3.639a2 2 0 0 0-1.624 0L3 14a11.6 11.6 0 0 0 2.81 7.76"/><path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
);
export const CAR_SVG = svg(
  '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>',
);
export const HOUSE_SVG = svg(
  '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
);

export const vehicleSvg = (v: Vehicle | null) => (v === "car" ? CAR_SVG : SHIP_SVG);

export const escHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Team pin: vehicle icon in a dark disc + a label. */
export function teamIcon(L: typeof Leaflet, vehicle: Vehicle | null, label: string) {
  return L.divIcon({
    html: `<div class="lv-team"><span class="lv-disc">${vehicleSvg(vehicle)}</span>${label ? `<span class="lv-label">${escHtml(label)}</span>` : ""}</div>`,
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

/** Victim pin. */
export function victimIcon(L: typeof Leaflet, label: string) {
  return L.divIcon({
    html: `<div class="lv-victim"><span class="lv-disc">${HOUSE_SVG}</span><span class="lv-label">${escHtml(label)}</span></div>`,
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

/**
 * Glide a marker to a new point instead of jumping (positions arrive every ~5 s). Returns a cancel function.
 * Respects prefers-reduced-motion.
 */
export function glideTo(marker: Leaflet.Marker, to: [number, number], ms = 1200): () => void {
  const from = marker.getLatLng();
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduce || (from.lat === to[0] && from.lng === to[1])) {
    marker.setLatLng(to);
    return () => {};
  }
  const t0 = performance.now();
  let raf = 0;
  const frame = (t: number) => {
    const k = Math.min(1, (t - t0) / ms);
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    marker.setLatLng([from.lat + (to[0] - from.lat) * e, from.lng + (to[1] - from.lng) * e]);
    if (k < 1) raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
