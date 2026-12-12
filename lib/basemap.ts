import type * as Leaflet from "leaflet";

/**
 * One place that decides which map picture Leaflet draws. Coordinates are unchanged; only the tiles differ.
 * Everything that makes a Leaflet map (dashboard, backup pins, ...) should call addBaseLayer(L, map).
 *
 * - Longdo Map when NEXT_PUBLIC_LONGDO_KEY is set (better Thai street / village names).
 * - OpenStreetMap when there is no key, or when Longdo tiles keep failing, so the map is never blank.
 * The key is domain-restricted and meant for the browser, but never commit the real value.
 *
 * Zoom (Donnie, Film test): the map may not zoom past MAX_ZOOM, so tiles are never stretched until the text blurs.
 * Thailand only: the map cannot be dragged away from Thailand or zoomed out past the whole country.
 */
export const MAX_ZOOM = 19;
/** Thailand (lat 5.6–20.5, lng 97.3–105.6) plus a small margin, so border districts are not pressed against the edge. */
export const THAILAND_BOUNDS: [[number, number], [number, number]] = [
  [5.2, 96.9],
  [20.9, 106.0],
];
const LONGDO_KEY = process.env.NEXT_PUBLIC_LONGDO_KEY;
/** Failed Longdo tiles before we give up and switch to OpenStreetMap. */
const MAX_LONGDO_ERRORS = 3;

const OSM_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const longdoUrl = (key: string) => `https://ms.longdo.com/mmmap/tile.php?key=${encodeURIComponent(key)}&proj=epsg3857&zoom={z}&x={x}&y={y}`;

export type BaseMapName = "longdo" | "osm";

/** Keep the map on Thailand: no dragging out of it, no zooming out further than the whole country on this screen. */
function keepInThailand(L: typeof Leaflet, map: Leaflet.Map) {
  const th = L.latLngBounds(THAILAND_BOUNDS);
  map.setMaxBounds(th);
  map.options.maxBoundsViscosity = 1;
  const fitMin = () => {
    const size = map.getSize();
    if (!size.x || !size.y) return; // hidden or not laid out yet; the next resize sets it
    map.setMinZoom(Math.max(4, map.getBoundsZoom(th, false)));
  };
  fitMin();
  map.on("resize", fitMin);
}

export function addBaseLayer(L: typeof Leaflet, map: Leaflet.Map): { name: () => BaseMapName } {
  map.setMaxZoom(MAX_ZOOM);
  keepInThailand(L, map);
  let current: BaseMapName = "osm";

  const showOsm = () => {
    current = "osm";
    return L.tileLayer(OSM_URL, { maxZoom: MAX_ZOOM, attribution: OSM_ATTR }).addTo(map);
  };

  if (!LONGDO_KEY) {
    showOsm();
    return { name: () => current };
  }

  current = "longdo";
  let errors = 0;
  const longdo = L.tileLayer(longdoUrl(LONGDO_KEY), {
    maxZoom: MAX_ZOOM,
    maxNativeZoom: 18,
    attribution: "&copy; Longdo Map",
  }).addTo(map);
  longdo.on("tileerror", () => {
    errors += 1;
    if (errors < MAX_LONGDO_ERRORS || current !== "longdo") return;
    longdo.off();
    map.removeLayer(longdo);
    showOsm();
  });
  return { name: () => current };
}
