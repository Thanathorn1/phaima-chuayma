"use client";

import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { createPortal } from "react-dom";
import { Maximize2, Truck, Video, X } from "lucide-react";
import { RoadCamViewer } from "@/components/RoadCamViewer";
import { addBaseLayer } from "@/lib/basemap";
import { addLocateControl } from "@/lib/locate";
import { fmtTime, haversineKm } from "@/lib/geo";
import { CAM_SVG, roadCamName, roadCamsNear, useRoadCams, type RoadCam } from "@/lib/road-cameras";
import { urgencyInfo } from "@/lib/labels";
import { memberProgress, stepText } from "@/lib/progress";
import type { Team } from "@/lib/types";
import type { CaseFull } from "@/lib/use-dashboard";

const CHIANG_MAI: [number, number] = [18.7883, 98.9853];
/** Extra padding so the team / member labels (drawn left of their point) stay inside the box. */
const MINI_FIT = { paddingTopLeft: [150, 40] as [number, number], paddingBottomRight: [60, 40] as [number, number], maxZoom: 15, animate: false };

/** Pin shape changes with urgency (circle 5 / square 4 / diamond 3), so colour is never the only signal. */
function caseIcon(L: typeof Leaflet, urgency: number, selected: boolean) {
  const shape = urgencyInfo(urgency).shape;
  const sel = selected ? " sel" : "";
  const html =
    shape === "circle"
      ? `<div class="mp c${sel}">${urgency}</div>`
      : shape === "square"
        ? `<div class="mp h${sel}">${urgency}</div>`
        : `<div class="mp m${sel}"><em>${urgency}</em></div>`;
  return L.divIcon({ html, className: "", iconSize: [40, 40], iconAnchor: [20, 20] });
}

/** Lucide "user" icon, inlined because Leaflet divIcons take an HTML string. */
const USER_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:inline-block;vertical-align:-2px;margin-right:6px"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>';

const TEAM_STATUS = { available: "พร้อม", busy: "กำลังปฏิบัติ", offline: "ออฟไลน์" } as const;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export default function CaseMap({
  cases,
  teams,
  myTeamId,
  selectedId,
  onSelect,
  mini = false,
}: {
  cases: CaseFull[];
  teams: Team[];
  myTeamId: string | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Small static map in the case detail: no pan/zoom, dashed line from our team. */
  mini?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const layerRef = useRef<Leaflet.LayerGroup | null>(null);
  const camLayerRef = useRef<Leaflet.LayerGroup | null>(null);
  const LRef = useRef<typeof Leaflet | null>(null);
  const fitted = useRef(false);
  const touched = useRef(false);
  const ptsRef = useRef<[number, number][]>([]);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [allTeams, setAllTeams] = useState(false);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Create the map once. Film test #2: the mini map was sometimes a grey box and threw
  // "_leaflet_pos" when it unmounted mid-animation. Fixes: no animations on the mini map,
  // invalidateSize whenever the box changes size, and stop + off + remove on unmount.
  useEffect(() => {
    let cancelled = false;
    let ro: ResizeObserver | undefined;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(el.current, {
        center: CHIANG_MAI,
        zoom: 12,
        zoomControl: false,
        // The mini map can be dragged and zoomed (buttons, pinch, double tap). The mouse wheel stays off so it does
        // not steal the page scroll. Animations stay off: they caused the grey box / "_leaflet_pos" bug (Film test #2).
        ...(mini && {
          scrollWheelZoom: false,
          boxZoom: false,
          keyboard: false,
          zoomAnimation: false,
          fadeAnimation: false,
          markerZoomAnimation: false,
        }),
      });
      L.control.zoom({ position: "topright" }).addTo(map);
      // Once the user moves the map, stop re-fitting it (the data refreshes every 30 s).
      const markTouched = () => {
        touched.current = true;
      };
      for (const ev of ["pointerdown", "touchstart", "wheel", "dblclick"]) el.current.addEventListener(ev, markTouched, { passive: true });
      addBaseLayer(L, map); // Longdo, with OpenStreetMap as fallback (lib/basemap.ts)
      addLocateControl(L, map); // "my location" button (lib/locate.ts)
      camLayerRef.current = L.layerGroup().addTo(map);
      layerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      ro = new ResizeObserver(() => {
        const m = mapRef.current;
        if (!m) return;
        m.invalidateSize({ animate: false });
        // The mini map is static, so re-fit whenever its box gets its real size
        // (it was fitted at width 0 and showed the whole province).
        if (mini && ptsRef.current.length && !touched.current) m.fitBounds(ptsRef.current, MINI_FIT);
      });
      ro.observe(el.current);
      setReady(true);
    })();
    return () => {
      cancelled = true;
      ro?.disconnect();
      const map = mapRef.current;
      mapRef.current = null;
      layerRef.current = null;
      camLayerRef.current = null;
      if (map) {
        map.stop();
        map.off();
        map.remove();
      }
    };
  }, [mini]);

  // redraw markers when data changes
  useEffect(() => {
    const L = LRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;
    layer.clearLayers();
    const pts: [number, number][] = [];
    const teamById = new Map(teams.map((t) => [t.id, t]));
    const shownTeams = new Set<string>();
    if (myTeamId) shownTeams.add(myTeamId);
    // "ทีมทั้งหมด": every team with a base position, with its status, so a coordinator sees who is free and where.
    if (allTeams && !mini) for (const t of teams) shownTeams.add(t.id);

    const myTeam = myTeamId ? teamById.get(myTeamId) : undefined;
    for (const c of cases) {
      if (c.lat == null || c.lng == null) continue;
      pts.push([c.lat, c.lng]);
      if (mini && myTeam?.lat != null && myTeam.lng != null && !c.case_units.some((u) => u.team_id === myTeam.id)) {
        L.polyline(
          [
            [myTeam.lat, myTeam.lng],
            [c.lat, c.lng],
          ],
          { color: "#15171C", weight: 3, dashArray: "7 6" },
        ).addTo(layer);
      }
      for (const u of c.case_units) {
        const t = teamById.get(u.team_id);
        if (!t || t.lat == null || t.lng == null) continue;
        shownTeams.add(t.id);
        L.polyline(
          [
            [t.lat, t.lng],
            [c.lat, c.lng],
          ],
          { color: "#15171C", weight: 3, dashArray: u.role === "lead" ? undefined : "7 6" },
        ).addTo(layer);
      }
      L.marker([c.lat, c.lng], { icon: caseIcon(L, c.urgency, c.id === selectedId), keyboard: !mini, title: `ความด่วน ${c.urgency}` })
        .on("click", () => onSelectRef.current(c.id))
        .addTo(layer);
    }
    // Team members in the field: last location they sent ("ส่งตำแหน่งของฉัน").
    for (const c of cases) {
      for (const p of memberProgress(c)) {
        if (!p.location) continue;
        pts.push([p.location.lat, p.location.lng]);
        L.marker([p.location.lat, p.location.lng], {
          icon: L.divIcon({
            // short label on the mini map so it does not cover the case pin
            html: `<span class="pm${p.teamId === myTeamId ? " mine" : ""}">${USER_SVG}${esc(p.name)}${mini ? "" : ` · ${esc(stepText(p))}`} · ${fmtTime(p.location.at)}</span>`,
            className: "",
            iconSize: undefined,
            iconAnchor: [12, 12],
          }),
          keyboard: false,
        }).addTo(layer);
      }
    }
    for (const id of shownTeams) {
      const t = teamById.get(id);
      if (!t || t.lat == null || t.lng == null) continue;
      pts.push([t.lat, t.lng]);
      L.marker([t.lat, t.lng], {
        icon: L.divIcon({
          html: `<span class="tm${id === myTeamId ? " mine" : ""}">${USER_SVG}${esc(t.name)}${id === myTeamId && !mini ? " (คุณ)" : ""}${allTeams && !mini ? ` · ${TEAM_STATUS[t.status]}` : ""}</span>`,
          className: "",
          iconSize: undefined,
          iconAnchor: [40, 14],
        }),
      }).addTo(layer);
    }
    ptsRef.current = pts;
    if (((mini && !touched.current) || (!mini && !fitted.current)) && pts.length) {
      map.invalidateSize({ animate: false });
      map.fitBounds(pts, mini ? MINI_FIT : { padding: [60, 60], maxZoom: 14, animate: false });
      fitted.current = true;
    }
  }, [ready, cases, teams, myTeamId, selectedId, mini, allTeams]);

  // ---- road cameras (กรมทางหลวง, lib/road-cameras.ts) ----
  // The iTIC cameras removed on 21 Nov needed a login. These are the public DOH live streams: tap a pin to watch.
  // Big map: every camera. Mini map: only the few within 15 km of the case.
  const [camOn, setCamOn] = useState(true);
  const [openCam, setOpenCam] = useState<RoadCam | null>(null);
  const roadCams = useRoadCams(true);
  const focus = cases.find((c) => c.id === selectedId) ?? (mini ? cases[0] : undefined);
  const focusLat = focus?.lat ?? null;
  const focusLng = focus?.lng ?? null;
  useEffect(() => {
    const L = LRef.current;
    const layer = camLayerRef.current;
    if (!ready || !L || !layer) return;
    layer.clearLayers();
    if (!camOn || !roadCams) return;
    const list = mini ? (focusLat != null && focusLng != null ? roadCamsNear(roadCams.cameras, { lat: focusLat, lng: focusLng }).map((x) => x.c) : []) : roadCams.cameras;
    const icon = L.divIcon({ html: `<div class="cam-tap"><div class="mp cam rc">${CAM_SVG}</div></div>`, className: "", iconSize: [44, 44], iconAnchor: [22, 22] });
    for (const cam of list) {
      L.marker([cam.lat, cam.lng], { icon, title: `กล้องกรมทางหลวง ${roadCamName(cam)}`, keyboard: true, zIndexOffset: -500 })
        .on("click", () => setOpenCam(cam))
        .addTo(layer);
    }
  }, [ready, camOn, roadCams, mini, focusLat, focusLng]);

  const [full, setFull] = useState(false);
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  return (
    <>
      <div ref={el} className="mapwrap" role={mini ? "img" : "application"} aria-label={mini ? "แผนที่จุดเกิดเหตุ" : "แผนที่เคส"} />
      {!mini && (
        <button type="button" className="camtoggle teamtoggle" aria-pressed={allTeams} onClick={() => setAllTeams((v) => !v)}>
          <Truck size={20} aria-hidden />
          ทีมทั้งหมด
        </button>
      )}
      {!mini && roadCams && roadCams.cameras.length > 0 && (
        <button type="button" className="camtoggle" aria-pressed={camOn} onClick={() => setCamOn((v) => !v)} title="กล้องกรมทางหลวง: แตะหมุดเพื่อดูภาพสด">
          <Video size={20} aria-hidden />
          กล้องทางหลวง
          <span className="num">{roadCams.cameras.length}</span>
        </button>
      )}
      {openCam && (
        <RoadCamViewer
          cam={openCam}
          distanceKm={focusLat != null ? haversineKm({ lat: focusLat, lng: focusLng }, openCam) : null}
          onClose={() => setOpenCam(null)}
        />
      )}
      {mini && (
        <button type="button" className="mapfs-btn" onClick={() => setFull(true)} aria-label="ขยายแผนที่เต็มจอ">
          <Maximize2 size={20} aria-hidden />
          เต็มจอ
        </button>
      )}
      {/* Full-screen view of the small map: the same map, but pan and zoom work. Portal so no parent can clip it. */}
      {mini &&
        full &&
        createPortal(
          <div className="mapfs" role="dialog" aria-label="แผนที่เต็มจอ">
            <CaseMap cases={cases} teams={teams} myTeamId={myTeamId} selectedId={selectedId} onSelect={onSelect} />
            <button type="button" className="mapfs-btn close" onClick={() => setFull(false)} aria-label="ปิดแผนที่เต็มจอ">
              <X size={22} aria-hidden />
              ปิด
            </button>
          </div>,
          document.body,
        )}
    </>
  );;
}
