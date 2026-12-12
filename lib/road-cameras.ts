"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type * as Leaflet from "leaflet";
import { haversineKm } from "./geo";

/**
 * Road cameras of the Department of Highways (กรมทางหลวง), from the public site highwaytraffic.go.th.
 *
 * The list (position + stream URL per direction) is a static file, public/data/doh-cameras.json, built by
 * scripts/fetch-doh-cameras.mjs. The site has no documented API, so URLs can change: re-run the script then.
 * The video itself plays straight from the DOH stream servers (they send Access-Control-Allow-Origin: *), only when
 * someone opens a camera, and stops when the viewer closes. Nothing goes through our backend.
 *
 * These are images of a ROAD near a case, never of the case itself: every screen says so.
 */
export type RoadCamView = {
  dir: "in" | "out";
  /** tab title on the DOH site, e.g. ขาเข้า */
  tab: string | null;
  /** e.g. ทิศทางมุ่งหน้ากรุงเทพ */
  label: string | null;
  /** live HLS (.m3u8) */
  hls?: string;
  /** still image the DOH page reloads every second (cameras without video) */
  img?: string;
};

export type RoadCam = {
  id: number;
  code: string;
  lat: number;
  lng: number;
  /** highway number, e.g. "1" */
  route: string | null;
  /** e.g. "26+450" */
  km: string | null;
  type: string | null;
  views: RoadCamView[];
};

export type RoadCamData = { source: string; source_url: string; fetched_at: string; cameras: RoadCam[] };

export const ROAD_CAM_SOURCE_URL = "https://highwaytraffic.go.th/DOHWeb/Home.aspx";
export const NEAR_KM = 15;

/** "ทล. 1 กม. 26+450" */
export const roadCamName = (c: RoadCam) => [c.route ? `ทล. ${c.route}` : null, c.km ? `กม. ${c.km}` : null].filter(Boolean).join(" ") || c.code;

let loading: Promise<RoadCamData | null> | null = null;

/** Fetches the list once per page load. null = the file is missing or broken (the map then shows no cameras). */
export function loadRoadCams(): Promise<RoadCamData | null> {
  loading ??= fetch("/data/doh-cameras.json")
    .then((r) => (r.ok ? (r.json() as Promise<RoadCamData>) : null))
    .then((d) => (d && Array.isArray(d.cameras) ? { ...d, cameras: d.cameras.filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng) && c.views?.length) } : null))
    .catch(() => null);
  return loading;
}

export function useRoadCams(enabled: boolean): RoadCamData | null {
  const [data, setData] = useState<RoadCamData | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void loadRoadCams().then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return enabled ? data : null;
}

/** Cameras within `km` of a point, nearest first. */
export function roadCamsNear(cams: RoadCam[], at: { lat: number | null; lng: number | null }, km = NEAR_KM, max = 5) {
  return cams
    .map((c) => ({ c, km: haversineKm(at, c) }))
    .filter((x): x is { c: RoadCam; km: number } => x.km != null && x.km <= km)
    .sort((a, b) => a.km - b.km)
    .slice(0, max);
}

// ---- starred cameras (ติดดาว): the ones a centre or a unit watches often, kept on this device ----
// Stored per screen ("command" / "unit") in localStorage, so the iPad of a centre keeps its own list.
// Not synced between devices yet (needs a table on the backend).
const FAV_KEY = "road-cam-favs";
export const FAV_MAX = 30;
const favMem = new Map<string, string>();
const favListeners = new Set<() => void>();
function favSubscribe(cb: () => void) {
  favListeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    favListeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
function favRaw(scope: string): string {
  try {
    return localStorage.getItem(`${FAV_KEY}:${scope}`) ?? favMem.get(scope) ?? "[]";
  } catch {
    return favMem.get(scope) ?? "[]"; // storage blocked (private mode): this page only
  }
}
export function parseFavs(raw: string): number[] {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? [...new Set(v.filter((x): x is number => Number.isInteger(x)))].slice(0, FAV_MAX) : [];
  } catch {
    return [];
  }
}
/** Starred camera ids in the order they were starred, and a toggle. Every map using the same scope updates together. */
export function useFavCams(scope: string) {
  const raw = useSyncExternalStore(favSubscribe, () => favRaw(scope), () => "[]");
  const ids = useMemo(() => parseFavs(raw), [raw]);
  const toggle = useCallback(
    (id: number) => {
      const cur = parseFavs(favRaw(scope));
      const next = JSON.stringify(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-FAV_MAX));
      favMem.set(scope, next);
      try {
        localStorage.setItem(`${FAV_KEY}:${scope}`, next);
      } catch {
        /* kept in memory only */
      }
      favListeners.forEach((f) => f());
    },
    [scope],
  );
  return { ids, toggle };
}
/** Lucide "star" (ISC), filled: the mark on a starred camera pin. */
export const STAR_SVG =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/></svg>';
/**
 * Camera pins on a map layer. `showAll` = the "กล้องทางหลวง" toggle; starred cameras stay on the map even when it is off,
 * drawn above the others with a star (shape, not only colour).
 */
export function drawRoadCamPins(
  L: typeof Leaflet,
  layer: Leaflet.LayerGroup,
  cams: RoadCam[],
  opts: { showAll: boolean; favIds: number[]; tapClass: string; onOpen: (c: RoadCam) => void },
) {
  layer.clearLayers();
  const fav = new Set(opts.favIds);
  const icon = L.divIcon({ html: `<div class="${opts.tapClass}"><div class="mp cam rc">${CAM_SVG}</div></div>`, className: "", iconSize: [44, 44], iconAnchor: [22, 22] });
  const favIcon = L.divIcon({
    html: `<div class="${opts.tapClass}"><div class="mp cam rc fav">${CAM_SVG}<i class="camstar">${STAR_SVG}</i></div></div>`,
    className: "",
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
  for (const cam of cams) {
    const isFav = fav.has(cam.id);
    if (!opts.showAll && !isFav) continue;
    L.marker([cam.lat, cam.lng], { icon: isFav ? favIcon : icon, title: `${isFav ? "กล้องติดดาว" : "กล้องกรมทางหลวง"} ${roadCamName(cam)}`, keyboard: true, zIndexOffset: isFav ? 300 : -500 })
      .on("click", () => opts.onOpen(cam))
      .addTo(layer);
  }
}
/** Lucide "video" icon for the camera pin. */
export const CAM_SVG =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>';
