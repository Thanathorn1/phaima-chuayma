"use client";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { addBaseLayer } from "@/lib/basemap";
import { addLocateControl } from "@/lib/locate";
import { glideTo, teamIcon, victimIcon, type Vehicle } from "@/lib/map-live";

/**
 * Small map on the job card: the case pin and where the server last saw our phone (case_dispatches.last_lat/lng,
 * the same point the centre sees). The unit pin glides to each new point.
 */
export function JobMap({
  target,
  me,
  vehicle,
}: {
  target: { lat: number; lng: number } | null;
  me: { lat: number; lng: number } | null;
  vehicle: Vehicle | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const r = useRef<{ L: typeof Leaflet; map: Leaflet.Map; t: Leaflet.Marker | null; m: Leaflet.Marker | null; cancel: () => void; fitted: string } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let off = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (off || !el.current || r.current) return;
      const map = L.map(el.current, { zoomControl: false, attributionControl: true, zoomAnimation: false }).setView([18.7883, 98.9853], 14);
      L.control.zoom({ position: "topright" }).addTo(map);
      addBaseLayer(L, map);
      addLocateControl(L, map); // "my location" button (lib/locate.ts)
      r.current = { L, map, t: null, m: null, cancel: () => {}, fitted: "" };
      setReady(true);
    })();
    return () => {
      off = true;
      const cur = r.current;
      r.current = null;
      if (cur) {
        cur.cancel();
        cur.map.stop();
        cur.map.off();
        cur.map.remove();
      }
    };
  }, []);

  useEffect(() => {
    const cur = r.current;
    if (!ready || !cur) return;
    const { L, map } = cur;
    if (target) {
      if (!cur.t) cur.t = L.marker([target.lat, target.lng], { icon: victimIcon(L, "จุดเกิดเหตุ"), keyboard: false }).addTo(map);
      else cur.t.setLatLng([target.lat, target.lng]);
    }
    if (me) {
      if (!cur.m) cur.m = L.marker([me.lat, me.lng], { icon: teamIcon(L, vehicle, "เรา"), keyboard: false, zIndexOffset: 400 }).addTo(map);
      else {
        cur.cancel();
        cur.cancel = glideTo(cur.m, [me.lat, me.lng]);
      }
    }
    // fit once per pair of points that exists (not on every move: the leader may be looking somewhere)
    const key = `${!!target}${!!me}`;
    if (key !== cur.fitted) {
      cur.fitted = key;
      const pts: [number, number][] = [...(target ? [[target.lat, target.lng] as [number, number]] : []), ...(me ? [[me.lat, me.lng] as [number, number]] : [])];
      map.invalidateSize({ animate: false });
      if (pts.length === 1) map.setView(pts[0], 16, { animate: false });
      else if (pts.length === 2) map.fitBounds(pts, { padding: [48, 48], maxZoom: 17, animate: false });
    }
  }, [ready, target, me, vehicle]);

  return <div ref={el} className="dp-map" role="img" aria-label="แผนที่จุดเกิดเหตุและตำแหน่งหน่วย" />;
}
