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
import { roadRoute, routeLabel } from "@/lib/road-route";
import { urgencyInfo } from "@/lib/labels";
import { isTaken, isWaiting, jobLabel, STATUS_TH, type Dispatch } from "@/lib/dispatch";
import { CASE_STATUS_TH, type CaseStatus } from "@/lib/command";
import { fmtKm } from "@/lib/geo";
import { caseCardHtml, unitCardHtml } from "@/lib/pin-details";
import { createPinPopup, type PinContent, type PinPopup, type PinRef } from "@/lib/pin-popup";

/** What the base card shows about our unit (from GET /team): "เหลือ 4/8 คน · เรือ 2/3". */
export type UnitInfo = { capacity: string | null; peopleTotal: number | null };

/** Card for a case pin (our job on it) or our base / live position, from the latest data. null = gone from the map. */
function unitPinContent(ref: PinRef, jobs: Dispatch[], base: Pt | null, teamName: string, info: UnitInfo | null | undefined, now: number): PinContent | null {
  if (ref.kind === "case") {
    const d = jobs.find((j) => j.id === ref.id);
    const c = d?.case;
    if (!d || !c || c.lat == null || c.lng == null) return null;
    const taken = isTaken(d);
    const km = base ? haversineKm(base, { lat: c.lat, lng: c.lng }) : null;
    const html = caseCardHtml(
      {
        code: c.code,
        title: c.summary ?? c.code ?? "เคส",
        hazard_type: c.hazard_type,
        urgency: c.urgency ?? 3,
        status: CASE_STATUS_TH[c.status as CaseStatus] ?? c.status,
        address: c.address,
        created_at: d.created_at,
        helpers: [
          {
            name: `${teamName || "หน่วยของเรา"} (หน่วยเรา)`,
            status: STATUS_TH[d.status] ?? d.status,
            label: isWaiting(d.status) ? null : jobLabel(d.people, d.equipment) || null,
            note: taken ? "กอ.ปภ. ย้ายให้หน่วยอื่นทำแทนแล้ว · กด “จบงาน”" : d.status_note,
            alert: taken || d.status === "problem",
          },
        ],
        extra: [km != null ? `ห่างฐาน ~${fmtKm(km)}` : "", d.note ? `กอ.ปภ. ฝากว่า: ${d.note}` : ""].filter(Boolean),
      },
      now,
    );
    return { at: [c.lat, c.lng], html };
  }
  if (ref.kind === "unit") {
    const live = jobs.find((j) => j.last_lat != null && j.last_lng != null);
    const at: [number, number] | null = base ? [base.lat, base.lng] : live ? [live.last_lat!, live.last_lng!] : null;
    if (!at) return null;
    const open = jobs.filter((j) => !isWaiting(j.status));
    const offers = jobs.filter((j) => isWaiting(j.status));
    const html = unitCardHtml({
      name: teamName || "หน่วยของเรา",
      status: open.length ? "ออกงาน" : "พร้อม",
      capacity: info?.capacity ?? null,
      jobs: [...offers, ...open].map((j) => ({
        title: `${j.case?.summary ?? j.case?.code ?? "เคส"}${j.case?.code ? ` (${j.case.code})` : ""}`,
        status: `${STATUS_TH[j.status] ?? j.status}${isTaken(j) ? " · ย้ายให้หน่วยอื่นแล้ว" : ""}`,
        alert: isTaken(j) || j.status === "problem",
      })),
      extra: base ? [`ฐาน ${base.lat.toFixed(4)}, ${base.lng.toFixed(4)}`] : ["ยังไม่ได้ตั้งฐาน"],
    });
    return { at, html };
  }
  return null;
}

const CHIANG_MAI: [number, number] = [18.7883, 98.9853];
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
type Pt = { lat: number; lng: number };
/** where the centre is and where the other units of the same centre stand by (DB my_unit_map) */
export type UnitMapOthers = {
  center: { name: string; lat: number; lng: number } | null;
  teams: { id: string; name: string; status: string; lat: number; lng: number; kit: string | null }[];
};
const TEAM_ST_TH: Record<string, string> = { available: "พร้อม", busy: "ออกงาน", offline: "ไม่พร้อม" };
// lucide "building-2" (ISC), the same centre pin as the กอ.ปภ. map
const HQ_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/></svg>';

/** Case pin: the same urgency shapes as the กอ.ปภ. map (circle 5 / square 4 / diamond 3), so colour is never the only signal. */
function caseIcon(L: typeof Leaflet, d: Dispatch, selected: boolean, stack: number) {
  const u = d.case?.urgency ?? 3;
  const shape = urgencyInfo(u).shape;
  const cls = `${selected ? " sel" : ""}${isWaiting(d.status) ? "" : " cc-dim"}`;
  const html =
    shape === "circle" ? `<div class="mp c${cls}">${u}</div>` : shape === "square" ? `<div class="mp h${cls}">${u}</div>` : `<div class="mp m${cls}"><em>${u}</em></div>`;
  return L.divIcon({ html, className: "", iconSize: [40, 40], iconAnchor: [20 - stack * 30, 20] });
}

/**
 * /unit map (Film 21 Nov: "like the กอ.ปภ. page, but only our unit"): our base, the cases the centre gave us, the road
 * route from the base to the picked case (red, with its length), and for a job on the way the road from where the
 * server last saw our phone (green). Tap a case pin to open that job. `placing`: the next tap sets the base.
 */
export default function UnitMap({
  base,
  teamName,
  jobs,
  selectedId,
  onSelect,
  placing,
  onPlace,
  info,
  others,
}: {
  base: Pt | null;
  teamName: string;
  jobs: Dispatch[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  placing: boolean;
  onPlace: (lat: number, lng: number) => void;
  /** people / equipment left, for the card on our base pin */
  info?: UnitInfo | null;
  /** the centre and the other units of our centre (bases only, never their cases) */
  others?: UnitMapOthers | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const layerRef = useRef<Leaflet.LayerGroup | null>(null);
  const camLayerRef = useRef<Leaflet.LayerGroup | null>(null);
  const LRef = useRef<typeof Leaflet | null>(null);
  const touched = useRef(false);
  // road cameras of the Department of Highways (lib/road-cameras.ts): see the road on the way before leaving
  const [camOn, setCamOn] = useState(true);
  const [openCam, setOpenCam] = useState<RoadCam | null>(null);
  const roadCams = useRoadCams(true);
  // starred cameras (ติดดาว) of the unit screen: a row on top of the map, kept on this device
  const favs = useFavCams("unit");
  const favCams = (roadCams?.cameras ?? []).filter((c) => favs.ids.includes(c.id)).sort((a, b) => favs.ids.indexOf(a.id) - favs.ids.indexOf(b.id));
  const pickFav = (cam: RoadCam) => {
    const map = mapRef.current;
    if (map) {
      touched.current = true; // the first automatic fit must not move away again
      map.setView([cam.lat, cam.lng], Math.max(map.getZoom(), 13), { animate: true });
    }
    setOpenCam(cam);
  };
  const fitted = useRef(false);
  // the picked job the view was last fitted to, and whether its road was in that fit
  const fitSel = useRef<{ id: string; road: boolean } | null>(null);
  const cb = useRef({ onSelect, onPlace, placing });
  const [ready, setReady] = useState(false);
  // bumped when a road route arrives, so the layer redraws with it
  const [routeTick, setRouteTick] = useState(0);
  useEffect(() => {
    cb.current = { onSelect, onPlace, placing };
  }, [onSelect, onPlace, placing]);
  // detail card of the pin last tapped (lib/pin-popup.ts), built from the latest data
  const popupRef = useRef<PinPopup | null>(null);
  const data = useRef({ jobs, base, teamName, info });
  useEffect(() => {
    data.current = { jobs, base, teamName, info };
  });
  const openCardRef = useRef((ref: PinRef) => {
    const d = data.current;
    const c = unitPinContent(ref, d.jobs, d.base, d.teamName, d.info, Date.now());
    if (c && !cb.current.placing) popupRef.current?.open(ref, c);
  });

  useEffect(() => {
    let cancelled = false;
    let ro: ResizeObserver | undefined;
    const box = el.current;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !box || mapRef.current) return;
      LRef.current = L;
      const map = L.map(box, { center: CHIANG_MAI, zoom: 12, zoomControl: false });
      L.control.zoom({ position: "topright" }).addTo(map);
      addBaseLayer(L, map);
      camLayerRef.current = L.layerGroup().addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      map.on("click", (e: Leaflet.LeafletMouseEvent) => {
        if (cb.current.placing) cb.current.onPlace(e.latlng.lat, e.latlng.lng);
      });
      for (const ev of ["pointerdown", "wheel"]) box.addEventListener(ev, () => { touched.current = true; }, { passive: true });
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

  // setting the base: no card in the way of the tap that places it
  useEffect(() => {
    if (placing) popupRef.current?.close();
  }, [placing]);

  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;
    layer.clearLayers();
    const pts: [number, number][] = [];

    // the centre and the other units' bases: context only, not tappable, and not in the first fit except the centre
    if (others?.center) {
      const c = others.center;
      L.marker([c.lat, c.lng], {
        icon: L.divIcon({ html: `<div class="cc-hq" aria-hidden="true"><b></b><i>${HQ_ICON}</i><span>ศูนย์ กอ.ปภ.</span></div>`, className: "", iconSize: [44, 44], iconAnchor: [22, 22] }),
        title: c.name,
        zIndexOffset: 600,
        keyboard: false,
        interactive: false,
      }).addTo(layer);
      pts.push([c.lat, c.lng]);
    }
    for (const t of others?.teams ?? []) {
      const st = TEAM_ST_TH[t.status] ?? t.status;
      const html = `<div class="cc-base s-${esc(t.status)} other"><i></i><span>${esc(t.name)} · ${esc(st)}${t.kit ? ` · ${esc(t.kit)}` : ""}</span></div>`;
      L.marker([t.lat, t.lng], { icon: L.divIcon({ html, className: "", iconSize: [18, 18], iconAnchor: [9, 9] }), title: `${t.name} · ${st}`, zIndexOffset: 100, keyboard: false, interactive: false }).addTo(layer);
    }

    if (base) {
      // 44px tap area around the small square, so a finger can open the unit's card
      const html = `<div class="cc-tap"><div class="cc-base s-available pick"><i></i><span>ฐาน ${esc(teamName)}</span></div></div>`;
      L.marker([base.lat, base.lng], { icon: L.divIcon({ html, className: "", iconSize: [44, 44], iconAnchor: [22, 22] }), title: `ฐาน ${teamName}`, zIndexOffset: 700, keyboard: true })
        .on("click", () => openCardRef.current({ kind: "unit", id: "me" }))
        .addTo(layer);
      pts.push([base.lat, base.lng]);
    }

    const seen = new Map<string, number>(); // two cases at exactly the same point sit side by side
    for (const d of jobs) {
      const c = d.case;
      if (!c || c.lat == null || c.lng == null) continue;
      const to = { lat: c.lat, lng: c.lng };
      const sel = d.id === selectedId;
      const live = d.last_lat != null && d.last_lng != null ? { lat: d.last_lat, lng: d.last_lng } : null;

      // on the way: the road from our last GPS point (what the centre and the reporter see)
      if (live && (d.status === "accepted" || d.status === "en_route")) {
        const road = roadRoute(live, to, () => setRouteTick((t) => t + 1));
        if (road) L.polyline(road.latlngs, { color: "#0b5d53", weight: 4, opacity: 0.8 }).bindTooltip(routeLabel(road.meters)).addTo(layer);
        else L.polyline([[live.lat, live.lng], [to.lat, to.lng]], { color: "#0b5d53", weight: 3, opacity: 0.7, dashArray: "6 6" }).addTo(layer);
        L.marker([live.lat, live.lng], { icon: L.divIcon({ html: '<div class="cc-tap"><div class="cc-live"></div></div>', className: "", iconSize: [44, 44], iconAnchor: [22, 22] }), title: "ตำแหน่งล่าสุดของเรา", zIndexOffset: 900, keyboard: true })
          .on("click", () => openCardRef.current({ kind: "unit", id: "me" }))
          .bindTooltip(`ตำแหน่งล่าสุดของเรา${c.code ? ` · ${esc(c.code)}` : ""}`)
          .addTo(layer);
        pts.push([live.lat, live.lng]);
      }

      // the picked job: the road from our base, so the leader sees from where to where before saying yes
      const selRoad = sel && base ? roadRoute(base, to, () => setRouteTick((t) => t + 1)) : null;
      if (sel) {
        // fit the base, the case and the road: once when the job opens, once more when its own road arrives
        const f = fitSel.current;
        if (!f || f.id !== d.id || (!f.road && selRoad)) {
          fitSel.current = { id: d.id, road: !!selRoad };
          const fit: [number, number][] = [[to.lat, to.lng], ...(base ? [[base.lat, base.lng] as [number, number]] : []), ...(selRoad?.latlngs ?? [])];
          if (fit.length === 1) map.setView(fit[0], Math.max(map.getZoom(), 15), { animate: true });
          else map.fitBounds(fit, { padding: [56, 56], maxZoom: 16, animate: true });
          fitted.current = true;
        }
      }
      if (sel && base && !(live && d.status === "en_route")) {
        const road = selRoad;
        if (road) {
          L.polyline(road.latlngs, { color: "#b3122b", weight: 5, opacity: 0.85 })
            .bindTooltip(routeLabel(road.meters), { permanent: true, direction: "center", className: "cc-route-label" })
            .addTo(layer);
        } else {
          L.polyline([[base.lat, base.lng], [to.lat, to.lng]], { color: "#b3122b", weight: 4, opacity: 0.8, dashArray: "10 8" }).addTo(layer);
        }
      }

      const spot = `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
      const stack = seen.get(spot) ?? 0;
      seen.set(spot, stack + 1);
      const m = L.marker([c.lat, c.lng], { icon: caseIcon(L, d, sel, stack), title: c.code ?? c.summary ?? "", zIndexOffset: sel ? 1000 : 500 });
      m.bindTooltip(`${esc(c.code ?? c.summary ?? "เคส")} · ${esc(STATUS_TH[d.status] ?? d.status)}`);
      m.on("click", () => {
        cb.current.onSelect(d.id);
        openCardRef.current({ kind: "case", id: d.id });
      });
      m.addTo(layer);
      pts.push([c.lat, c.lng]);
    }

    // first view: our base and every job, not the whole country
    if (!fitted.current && !touched.current && pts.length) {
      fitted.current = true;
      if (pts.length === 1) map.setView(pts[0], 14);
      else map.fitBounds(pts, { padding: [48, 48], maxZoom: 15 });
    }
    // the open card follows the new data (status changed, job ended -> card closes)
    popupRef.current?.refresh((ref) => unitPinContent(ref, jobs, base, teamName, data.current.info, Date.now()));
  }, [ready, base, teamName, jobs, selectedId, routeTick, others]);

  // nothing picked any more: the next pick fits again
  useEffect(() => {
    if (!selectedId) fitSel.current = null;
  }, [selectedId]);

  // road camera pins: own layer under the case pins; a tap opens the live view (not while setting the base)
  useEffect(() => {
    const L = LRef.current;
    const layer = camLayerRef.current;
    if (!ready || !L || !layer) return;
    if (!roadCams) return void layer.clearLayers();
    drawRoadCamPins(L, layer, roadCams.cameras, { showAll: camOn, favIds: favs.ids, tapClass: "cam-tap", onOpen: (cam) => !cb.current.placing && setOpenCam(cam) });
  }, [ready, camOn, roadCams, favs.ids]);

  // distance in the viewer: from the picked job's case, else from our base
  const selCase = jobs.find((j) => j.id === selectedId)?.case;
  const from = selCase && selCase.lat != null && selCase.lng != null ? { lat: selCase.lat, lng: selCase.lng } : null;

  return (
    <div className={`cc-map${placing ? " placing" : ""}`}>
      <div ref={el} className="cc-map-el" role="application" aria-label="แผนที่ฐานของหน่วย เคสที่ได้รับ ศูนย์ กอ.ปภ. และฐานของหน่วยอื่นในศูนย์" />
      {placing && <div className="cc-map-hint">แตะแผนที่ตรงที่ตั้งฐานของหน่วย</div>}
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
          distanceKm={from ? haversineKm(from, openCam) : null}
          onClose={() => setOpenCam(null)}
          starred={favs.ids.includes(openCam.id)}
          onStar={() => favs.toggle(openCam.id)}
        />
      )}
    </div>
  );
}
