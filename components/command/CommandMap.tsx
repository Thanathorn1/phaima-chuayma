"use client";

import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { Video } from "lucide-react";
import { RoadCamViewer } from "@/components/RoadCamViewer";
import { addBaseLayer } from "@/lib/basemap";
import { haversineKm } from "@/lib/geo";
import { drawRoadCamPins, useFavCams, useRoadCams, type RoadCam } from "@/lib/road-cameras";
import { RoadCamFavs } from "@/components/RoadCamFavs";
import { addLocateControl } from "@/lib/locate";
import { roadRoute, routeLabel } from "@/lib/road-route";
import { HAZARD_LABEL, urgencyInfo, VULNERABLE_LABEL } from "@/lib/labels";
import { CASE_STATUS_TH, caseHelpers, caseTitle, isStale, JOB_STATUS_TH, movedTo, OUT_OF_AREA_TH, UNIT_STATUS_TH, type CommandCase, type Unit } from "@/lib/command";
import { reporterPhone } from "@/lib/case-text";
import { caseCardHtml, unitCardHtml } from "@/lib/pin-details";
import type { CenterHome } from "@/lib/center-home";
import { createPinPopup, type PinContent, type PinPopup, type PinRef } from "@/lib/pin-popup";
import type { HazardType } from "@/lib/types";
import { unitColour } from "@/lib/unit-colours";

// first view before the centre is known: the whole of Thailand (it used to be Chiang Mai for every centre).
// Once the centre is known the map moves to its own province (see `home`).
const THAILAND_VIEW = { lat: 13.2, lng: 100.9, zoom: 6 };
// the last view is remembered per centre (key = centre id), so a กอ. from another province on the same browser never opens on it
const VIEW_KEY = "cc-map-view";
function savedView(centerKey: string): { lat: number; lng: number; zoom: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(`${VIEW_KEY}:${centerKey}`) ?? "null");
    if (v && Number.isFinite(v.lat) && Number.isFinite(v.lng) && Number.isFinite(v.zoom)) return v;
  } catch {
    /* private mode / blocked storage: no saved view */
  }
  return null;
}
// lucide "building-2" (ISC), drawn inline because Leaflet markers are plain DOM
const HQ_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/></svg>';
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Case pin: same shapes as the team dashboard (circle 5 / square 4 / diamond 3), so colour is never the only signal. */
function caseIcon(L: typeof Leaflet, c: CommandCase, selected: boolean, stack = 0) {
  const u = c.urgency;
  const shape = urgencyInfo(u).shape;
  const sel = selected ? " sel" : "";
  const waiting = c.status === "pending" ? "" : " cc-dim";
  const html =
    shape === "circle"
      ? `<div class="mp c${sel}${waiting}">${u}</div>`
      : shape === "square"
        ? `<div class="mp h${sel}${waiting}">${u}</div>`
        : `<div class="mp m${sel}${waiting}"><em>${u}</em></div>`;
  // stack > 0: another case has the same coordinates; move this pin right so both can be seen and tapped
  return L.divIcon({ html, className: "", iconSize: [40, 40], iconAnchor: [20 - stack * 30, 20] });
}

/** Unit base: square with the unit name, coloured by status (and the status word, not colour alone). */
function baseIcon(L: typeof Leaflet, u: Unit, picked: boolean) {
  const left = u.capacity?.label ? ` · ${esc(u.capacity.label)}` : "";
  // 44px tap area around the 18px square, so the pin can be tapped on a phone
  const html = `<div class="cc-tap"><div class="cc-base s-${u.status}${picked ? " pick" : ""}"><i></i><span>${esc(u.name)} <small>${UNIT_STATUS_TH[u.status] ?? ""}${left}</small></span></div></div>`;
  return L.divIcon({ html, className: "", iconSize: [44, 44], iconAnchor: [22, 22] });
}

/** Live position of a unit on a job; grey when GPS is older than 2 minutes. */
function liveIcon(L: typeof Leaflet, stale: boolean, colour: string) {
  const style = stale ? "" : ` style="background:${colour}"`;
  return L.divIcon({ html: `<div class="cc-tap"><div class="cc-live${stale ? " stale" : ""}"${style}></div></div>`, className: "", iconSize: [44, 44], iconAnchor: [22, 22] });
}

/**
 * Move the map to these points (one point: street level; several: fit them all). A new seq moves it again.
 * `open`: also open that pin's detail card (the search bar does this).
 */
export type MapFocus = { seq: number; points: [number, number][]; open?: PinRef };

/** Detail card content for a case / unit / the centre, from the latest data (null = it is no longer on the map). */
function pinContent(ref: PinRef, cases: CommandCase[], units: Unit[], center: { lat: number; lng: number; name: string } | null | undefined, now: number): PinContent | null {
  if (ref.kind === "case") {
    const c = cases.find((x) => x.id === ref.id);
    if (!c || c.lat === null || c.lng === null) return null;
    const html = caseCardHtml(
      {
        code: c.code,
        title: caseTitle(c, (h) => HAZARD_LABEL[h as HazardType] ?? h, (v) => VULNERABLE_LABEL[v] ?? v),
        hazard_type: c.hazard_type,
        urgency: c.urgency,
        status: CASE_STATUS_TH[c.status] ?? c.status,
        people_count: c.people_count,
        vulnerable: c.vulnerable,
        address: c.address,
        created_at: c.created_at,
        raw_message: c.raw_message,
        reporter_type: c.reporter_type,
        reporter_phone: reporterPhone({ summary: c.summary, raw_message: c.raw_message ?? null, reporter_contact: c.reporter_contact ?? null, address: c.address, lat: c.lat, lng: c.lng }),
        credibility: c.credibility,
        helpers: caseHelpers(units, c.id),
        extra: [
          ...(c.declined_at && c.status === "pending" ? [`ถูกปฏิเสธ${c.declined_reason ? `: ${c.declined_reason}` : ""}`] : []),
          ...(c.out_of_area ? [OUT_OF_AREA_TH] : []),
        ],
      },
      now,
    );
    return { at: [c.lat, c.lng], html };
  }
  if (ref.kind === "unit") {
    const u = units.find((x) => x.id === ref.id);
    if (!u) return null;
    const live = u.jobs.find((j) => j.position)?.position ?? null;
    const at: [number, number] | null = u.lat !== null && u.lng !== null ? [u.lat, u.lng] : live ? [live.lat, live.lng] : null;
    if (!at) return null;
    const html = unitCardHtml({
      name: u.name,
      org: u.org_name,
      status: UNIT_STATUS_TH[u.status] ?? u.status,
      capacity: u.capacity?.label ?? null,
      zone: u.zone,
      jobs: u.jobs
        .filter((j) => !["completed", "declined", "cancelled"].includes(j.status))
        .map((j) => {
          const c = cases.find((x) => x.id === j.case_id);
          const moved = movedTo(units, j);
          const title = c ? caseTitle(c, (h) => HAZARD_LABEL[h as HazardType] ?? h, (v) => VULNERABLE_LABEL[v] ?? v) : j.case_code ?? "เคส";
          const pos = j.position ? (isStale(j.position, now) ? " · GPS ค้าง" : " · GPS สด") : "";
          return {
            title: `${title}${j.case_code ? ` (${j.case_code})` : ""}`,
            status: `${JOB_STATUS_TH[j.status] ?? j.status}${j.label ? ` · ${j.label}` : ""}${moved ? ` · ย้ายให้ ${moved.name ?? "หน่วยอื่น"} แล้ว` : j.status_note ? ` · ${j.status_note}` : ""}${pos}`,
            alert: j.status === "problem" && !moved,
          };
        }),
      extra: u.members_active != null ? [`สมาชิกออนไลน์ ${u.members_active} คน`] : [],
    });
    return { at, html };
  }
  if (!center) return null;
  const ready = units.filter((u) => u.status === "available").length;
  return { at: [center.lat, center.lng], html: unitCardHtml({ name: center.name, status: "ศูนย์ กอ.ปภ.", extra: [`เคสเปิดอยู่ ${cases.length} เคส`, `หน่วยพร้อม ${ready}/${units.length}`] }) };
}

export default function CommandMap({
  cases,
  units,
  selectedCaseId,
  pickedUnitId,
  onSelectCase,
  onSelectUnit,
  selectedUnitId,
  placing,
  onPlace,
  placed,
  placingHint,
  centerPlace,
  now,
  focus,
  home,
}: {
  /** where the map opens: the centre's own province (lib/center-home.ts) */
  home?: CenterHome | null;
  cases: CommandCase[];
  units: Unit[];
  selectedCaseId: string | null;
  /** unit highlighted in the dispatch list */
  pickedUnitId: string | null;
  onSelectCase: (id: string) => void;
  /** a unit's base or live position was tapped */
  onSelectUnit?: (id: string) => void;
  /** unit open in the side panel (outlined like the picked one) */
  selectedUnitId?: string | null;
  /** registration: next click on the map sets the unit's base */
  placing: boolean;
  onPlace: (lat: number, lng: number) => void;
  placed: { lat: number; lng: number } | null;
  /** text on the map while placing (default: the unit base) */
  placingHint?: string;
  /** where this command centre is (pinned from the profile panel) */
  centerPlace?: { lat: number; lng: number; name: string } | null;
  now: number;
  /** set by the summary pills and the unit list */
  focus?: MapFocus | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const layerRef = useRef<Leaflet.LayerGroup | null>(null);
  const camLayerRef = useRef<Leaflet.LayerGroup | null>(null);
  const LRef = useRef<typeof Leaflet | null>(null);
  const touched = useRef(false);
  const fitted = useRef(false);
  const homeRef = useRef<CenterHome | null>(home ?? null);
  useEffect(() => {
    homeRef.current = home ?? null;
  }, [home]);
  const homeApplied = useRef<string | null>(null);
  const cb = useRef({ onSelectCase, onSelectUnit, onPlace, placing });
  const [ready, setReady] = useState(false);
  // the detail card of the pin last tapped (lib/pin-popup.ts); `data` = what the card is built from, kept current
  const popupRef = useRef<PinPopup | null>(null);
  const data = useRef({ cases, units, centerPlace, now });
  useEffect(() => {
    data.current = { cases, units, centerPlace, now };
  });
  // open on the centre's own area: the view this browser last had for THIS centre, else its province (an อำเภอ-level centre: its pin).
  // Declared before the data effect below so the first fit to the cases does not win over it.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !home || homeApplied.current === home.key) return;
    homeApplied.current = home.key;
    const s = savedView(home.key);
    if (s) {
      map.setView([s.lat, s.lng], s.zoom, { animate: false });
      fitted.current = true;
      return;
    }
    // no saved view: the data effect below fits the cases inside this area, or the area itself when it has none
  }, [ready, home]);
  const openCard = (ref: PinRef) => {
    const d = data.current;
    const c = pinContent(ref, d.cases, d.units, d.centerPlace, d.now);
    if (c && !cb.current.placing) popupRef.current?.open(ref, c);
  };
  const openCardRef = useRef(openCard);
  useEffect(() => {
    openCardRef.current = openCard;
  });
  // road cameras of the Department of Highways (lib/road-cameras.ts): pins on by default, tap one to watch it
  const [camOn, setCamOn] = useState(true);
  const [openCam, setOpenCam] = useState<RoadCam | null>(null);
  const roadCams = useRoadCams(true);
  // starred cameras (ติดดาว) of this centre's screen: a row on top of the map, kept on this device
  const favs = useFavCams("command");
  const favCams = (roadCams?.cameras ?? []).filter((c) => favs.ids.includes(c.id)).sort((a, b) => favs.ids.indexOf(a.id) - favs.ids.indexOf(b.id));
  const pickFav = (cam: RoadCam) => {
    const map = mapRef.current;
    if (map) {
      touched.current = true; // the first automatic fit must not move away again
      map.setView([cam.lat, cam.lng], Math.max(map.getZoom(), 13), { animate: true });
    }
    setOpenCam(cam);
  };
  // bumped when a road route arrives, so the layer redraws with it
  const [routeTick, setRouteTick] = useState(0);
  useEffect(() => {
    cb.current = { onSelectCase, onSelectUnit, onPlace, placing };
  }, [onSelectCase, onSelectUnit, onPlace, placing]);

  useEffect(() => {
    let cancelled = false;
    let ro: ResizeObserver | undefined;
    const box = el.current;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box || mapRef.current) return;
      LRef.current = L;
      const h = homeRef.current;
      const start = (h && savedView(h.key)) || THAILAND_VIEW;
      if (h) {
        homeApplied.current = h.key;
        if (savedView(h.key)) fitted.current = true;
      }
      const map = L.map(box, { center: [start.lat, start.lng], zoom: start.zoom, zoomControl: false });
      map.on("moveend", () => {
        // before the centre is known there is nothing to key the view by: do not remember it
        const key = homeRef.current?.key;
        if (!key || homeApplied.current !== key) return;
        try {
          const c = map.getCenter();
          localStorage.setItem(`${VIEW_KEY}:${key}`, JSON.stringify({ lat: c.lat, lng: c.lng, zoom: map.getZoom() }));
        } catch {
          /* storage blocked: nothing to remember */
        }
      });
      L.control.zoom({ position: "topright" }).addTo(map);
      addBaseLayer(L, map);
      addLocateControl(L, map); // "my location" button (lib/locate.ts)
      camLayerRef.current = L.layerGroup().addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      map.on("click", (e: Leaflet.LeafletMouseEvent) => {
        if (cb.current.placing) cb.current.onPlace(e.latlng.lat, e.latlng.lng);
      });
      for (const ev of ["pointerdown", "wheel"]) box.addEventListener(ev, () => { touched.current = true; }, { passive: true });
      // unit name labels only when zoomed in enough to read them (they pile up at country scale)
      const far = () => box.parentElement?.classList.toggle("far", map.getZoom() < 11);
      map.on("zoomend", far);
      far();
      ro = new ResizeObserver(() => mapRef.current?.invalidateSize({ animate: false }));
      ro.observe(box);
      popupRef.current = createPinPopup(L, map);
      mapRef.current = map;
      setReady(true);
    })();
    return () => {
      cancelled = true;
      ro?.disconnect();
      popupRef.current?.destroy();
      popupRef.current = null;
      const m = mapRef.current;
      mapRef.current = null;
      camLayerRef.current = null;
      if (m) {
        m.stop();
        m.off();
        m.remove();
      }
    };
  }, []);

  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;
    layer.clearLayers();
    const pts: [number, number][] = [];
    const sel = cases.find((c) => c.id === selectedCaseId);

    for (const u of units) {
      if (u.lat !== null && u.lng !== null) {
        const on = u.id === pickedUnitId || u.id === selectedUnitId;
        L.marker([u.lat, u.lng], { icon: baseIcon(L, u, on), title: `ดูหน่วย ${u.name}`, zIndexOffset: on ? 800 : 0, keyboard: true })
          .on("click", () => {
            if (cb.current.placing) return;
            cb.current.onSelectUnit?.(u.id);
            openCardRef.current({ kind: "unit", id: u.id });
          })
          .addTo(layer);
        pts.push([u.lat, u.lng]);
      }
      for (const j of u.jobs) {
        if (!j.position) continue;
        const stale = isStale(j.position, now);
        // each unit its own colour (dot, route, label), so two units out at once and their cases are told apart
        const colour = unitColour(u.id);
        L.marker([j.position.lat, j.position.lng], { icon: liveIcon(L, stale, colour), title: `ดูหน่วย ${u.name} · ${JOB_STATUS_TH[j.status] ?? ""}`, zIndexOffset: 900, keyboard: true })
          .on("click", () => {
            if (cb.current.placing) return;
            cb.current.onSelectUnit?.(u.id);
            openCardRef.current({ kind: "unit", id: u.id });
          })
          .bindTooltip(`<b style="color:${stale ? "#5b6270" : colour}">${esc(u.name)}</b> · ${JOB_STATUS_TH[j.status] ?? ""}${j.case_code ? ` · ${esc(j.case_code)}` : ""}${stale ? " · GPS ค้าง" : ""}`, { permanent: true, direction: "top", offset: [0, -14], className: "cc-live-label" })
          .addTo(layer);
        const c = cases.find((x) => x.id === j.case_id);
        if (c && c.lat !== null && c.lng !== null) {
          // along the roads while the unit is still on its way; straight dashed line otherwise or if routing fails
          const coming = j.status === "accepted" || j.status === "en_route";
          const road = coming ? roadRoute(j.position, { lat: c.lat, lng: c.lng }, () => setRouteTick((t) => t + 1)) : null;
          if (road) L.polyline(road.latlngs, { color: colour, weight: 5, opacity: 0.85 }).bindTooltip(`${esc(u.name)} · ${routeLabel(road.meters)}`).addTo(layer);
          else L.polyline([[j.position.lat, j.position.lng], [c.lat, c.lng]], { color: colour, weight: 4, opacity: 0.75, dashArray: "6 6" }).addTo(layer);
        }
        pts.push([j.position.lat, j.position.lng]);
      }
    }
    const seen = new Map<string, number>(); // cases at exactly the same point
    for (const c of cases) {
      if (c.lat === null || c.lng === null) continue;
      const spot = `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
      const stack = seen.get(spot) ?? 0;
      seen.set(spot, stack + 1);
      const m = L.marker([c.lat, c.lng], { icon: caseIcon(L, c, c.id === selectedCaseId, stack), title: c.code ?? c.summary ?? "", zIndexOffset: c.id === selectedCaseId ? 1000 : 500 });
      m.on("click", () => {
        cb.current.onSelectCase(c.id);
        openCardRef.current({ kind: "case", id: c.id });
      });
      m.addTo(layer);
      pts.push([c.lat, c.lng]);
    }
    // the picked unit's line to the selected case, so the dispatcher sees what they are about to send
    const picked = units.find((u) => u.id === pickedUnitId);
    if (sel && picked && sel.lat !== null && sel.lng !== null && picked.lat !== null && picked.lng !== null) {
      const road = roadRoute({ lat: picked.lat, lng: picked.lng }, { lat: sel.lat, lng: sel.lng }, () => setRouteTick((t) => t + 1));
      if (road) {
        L.polyline(road.latlngs, { color: "#b3122b", weight: 5, opacity: 0.85 })
          .bindTooltip(routeLabel(road.meters), { permanent: true, direction: "center", className: "cc-route-label" })
          .addTo(layer);
      } else {
        // no road route yet (asking Longdo, or it failed and will be asked again): straight line, and say so
        L.polyline([[picked.lat, picked.lng], [sel.lat, sel.lng]], { color: "#b3122b", weight: 4, opacity: 0.8, dashArray: "10 8" })
          .bindTooltip("เส้นตรง · กำลังหาเส้นทางตามถนน", { permanent: true, direction: "center", className: "cc-route-label" })
          .addTo(layer);
      }
    }
    if (centerPlace) {
      L.marker([centerPlace.lat, centerPlace.lng], {
        icon: L.divIcon({ html: `<div class="cc-hq" aria-hidden="true"><b></b><i>${HQ_ICON}</i><span>ศูนย์ กอ.ปภ.</span></div>`, className: "", iconSize: [44, 44], iconAnchor: [22, 22] }),
        title: centerPlace.name,
        zIndexOffset: 2000,
        keyboard: false,
      })
        .on("click", () => openCardRef.current({ kind: "hq", id: "hq" }))
        .addTo(layer);
    }
    if (placed) {
      L.marker([placed.lat, placed.lng], { icon: L.divIcon({ html: '<div class="cc-base s-new"><i></i><span>ฐานหน่วยใหม่</span></div>', className: "", iconSize: [18, 18], iconAnchor: [9, 9] }), zIndexOffset: 1200 }).addTo(layer);
    }
    // first view: the cases waiting for a unit (then any open case), not every unit in the country,
    // so a centre with units in two provinces does not open zoomed out to the whole of Thailand
    const waiting = cases.filter((c) => c.status === "pending" && c.lat !== null && c.lng !== null).map((c) => [c.lat!, c.lng!] as [number, number]);
    const open = cases.filter((c) => c.lat !== null && c.lng !== null).map((c) => [c.lat!, c.lng!] as [number, number]);
    const hq: [number, number][] = centerPlace ? [[centerPlace.lat, centerPlace.lng]] : [];
    // only points inside the centre's own province count, so a stray case or unit elsewhere never pulls the map out of the area
    const box = home?.province?.bbox;
    const inArea = (p: [number, number]) => !box || (p[0] >= box[0] - 0.05 && p[0] <= box[2] + 0.05 && p[1] >= box[1] - 0.05 && p[1] <= box[3] + 0.05);
    const [w, o, u] = [waiting.filter(inArea), open.filter(inArea), pts.filter(inArea)];
    const focus = w.length ? [...w, ...hq] : o.length ? [...o, ...hq] : u.length ? [...u, ...hq] : hq;
    if (!fitted.current && !touched.current) {
      if (focus.length && (focus.length > 1 || !home?.province || home.amphoe)) {
        fitted.current = true;
        if (focus.length === 1) map.setView(focus[0], home?.amphoe ? 11 : 14);
        else map.fitBounds(focus, { padding: [48, 48], maxZoom: 14 });
      } else if (home?.province) {
        // nothing (or only the centre pin) in the area yet: show the whole province
        fitted.current = true;
        const [south, west, north, east] = home.province.bbox;
        map.fitBounds([[south, west], [north, east]], { animate: false });
      }
    }
    // the open detail card follows the new data (status changed, unit accepted, case closed -> card closes)
    popupRef.current?.refresh((ref) => pinContent(ref, cases, units, centerPlace, now));
    // centerPlace?.name is read by the card; lat/lng are enough to redraw the pins
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, cases, units, selectedCaseId, pickedUnitId, selectedUnitId, placed, centerPlace?.lat, centerPlace?.lng, now, routeTick]);

  // road camera pins: own layer, below the case and unit pins, redrawn only when the list or the toggle changes
  useEffect(() => {
    const L = LRef.current;
    const layer = camLayerRef.current;
    if (!ready || !L || !layer) return;
    if (!roadCams) return void layer.clearLayers();
    drawRoadCamPins(L, layer, roadCams.cameras, { showAll: camOn, favIds: favs.ids, tapClass: "cc-tap", onOpen: (cam) => !cb.current.placing && setOpenCam(cam) });
  }, [ready, camOn, roadCams, favs.ids]);

  const selCase = cases.find((c) => c.id === selectedCaseId);

  // follow the selected case
  useEffect(() => {
    const map = mapRef.current;
    const c = cases.find((x) => x.id === selectedCaseId);
    // zoom in to street level too: from the whole-country view a pan alone shows nothing useful
    if (ready && map && c && c.lat !== null && c.lng !== null) {
      map.setView([c.lat, c.lng], Math.max(map.getZoom(), 14), { animate: true });
      // a card opened by the tap on this pin: keep it whole on screen after the fly-to. Only for this fly-to: if it
      // ends without a moveend, drop the handler, or a later drag by the user would make the card jump.
      const after = () => {
        const open = popupRef.current?.current();
        if (open?.kind === "case" && open.id === c.id) popupRef.current?.repan();
      };
      map.once("moveend", after);
      setTimeout(() => map.off("moveend", after), 1500);
    }
    // only when the selection changes, not on every refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedCaseId]);

  // a unit picked for the selected case: show both ends (and the road between) so the line does not run off screen
  useEffect(() => {
    const map = mapRef.current;
    const c = cases.find((x) => x.id === selectedCaseId);
    const u = units.find((x) => x.id === pickedUnitId);
    if (!ready || !map || !c || !u || c.lat === null || c.lng === null || u.lat === null || u.lng === null) return;
    const road = roadRoute({ lat: u.lat, lng: u.lng }, { lat: c.lat, lng: c.lng }, () => setRouteTick((t) => t + 1));
    const pts: [number, number][] = [[c.lat, c.lng], [u.lat, u.lng], ...(road?.latlngs ?? [])];
    map.fitBounds(pts, { padding: [56, 56], maxZoom: 15, animate: true });
    // when the pick changes, and once more when its road arrives; not on every refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedCaseId, pickedUnitId, routeTick > 0]);

  // a pill (รอหน่วย, หน่วยพร้อม, ...) or a unit in the list: show those pins
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !focus || focus.points.length === 0) return;
    fitted.current = true; // the first automatic view must not undo this
    if (focus.points.length === 1) map.setView(focus.points[0], Math.max(map.getZoom(), 15), { animate: true });
    else map.fitBounds(focus.points, { padding: [56, 56], maxZoom: 15, animate: true });
    if (focus.open) {
      // after the move, or the card's auto-pan fights the fly-to; the timer covers "already there, nothing moved"
      const ref = focus.open;
      let done = false;
      const go = () => {
        if (done) return;
        done = true;
        openCardRef.current(ref);
      };
      map.once("moveend", go);
      setTimeout(() => {
        map.off("moveend", go);
        go();
      }, 900);
    }
    // no `open`: keep any card (a unit pin tap opens its card AND moves the map here); taps elsewhere close it
    // only when a new focus is asked for, not when the same points refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, focus?.seq]);
  return (
    <div className={`cc-map${placing ? " placing" : ""}`}>
      <div ref={el} className="cc-map-el" role="application" aria-label="แผนที่เคสและหน่วยกู้ภัย" />
      {placing && <div className="cc-map-hint">{placingHint ?? "แตะแผนที่ตรงที่ตั้งฐานของหน่วย"}</div>}
      {roadCams && roadCams.cameras.length > 0 && (
        <button type="button" className="camtoggle" aria-pressed={camOn} onClick={() => setCamOn((v) => !v)} title="กล้องกรมทางหลวง: แตะหมุดเพื่อดูภาพสด">
          <Video size={20} aria-hidden />
          กล้องทางหลวง
          <span className="num">{roadCams.cameras.length}</span>
        </button>
      )}
      <RoadCamFavs cams={favCams} onPick={pickFav} />
      {openCam && (
        <RoadCamViewer
          cam={openCam}
          distanceKm={selCase ? haversineKm({ lat: selCase.lat, lng: selCase.lng }, openCam) : null}
          onClose={() => setOpenCam(null)}
          starred={favs.ids.includes(openCam.id)}
          onStar={() => favs.toggle(openCam.id)}
        />
      )}
    </div>
  );
}
