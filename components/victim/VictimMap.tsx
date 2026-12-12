"use client";

import { useEffect, useRef } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { addBaseLayer } from "@/lib/basemap";
import { addLocateControl } from "@/lib/locate";

export type LatLng = { lat: number; lng: number };
const CHIANG_MAI: LatLng = { lat: 18.7883, lng: 98.9853 };

const PIN = '<div class="v-pin" aria-hidden="true"><span></span></div>';
const BOAT =
  '<div class="v-rescuer" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76"/><path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"/><path d="M12 10v4"/><path d="M12 2v3"/></svg></div>';

/**
 * Small map for the victim screens. With `onPin` the person taps the map or drags the pin to say where the trapped
 * people are (not where the reporter is). With `rescuer` it also shows the rescue team moving, like a ride-hailing app.
 */
export default function VictimMap({
  pin,
  onPin,
  rescuer,
  height = 260,
}: {
  pin: LatLng | null;
  onPin?: (p: LatLng) => void;
  rescuer?: LatLng | null;
  height?: number;
}) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const LRef = useRef<typeof Leaflet | null>(null);
  const pinRef = useRef<Leaflet.Marker | null>(null);
  const rescuerRef = useRef<Leaflet.Marker | null>(null);
  const lineRef = useRef<Leaflet.Polyline | null>(null);
  const onPinRef = useRef(onPin);
  const fittedRef = useRef(false);
  useEffect(() => {
    onPinRef.current = onPin;
  }, [onPin]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !el.current || mapRef.current) return;
      LRef.current = L;
      const map = L.map(el.current, { center: [CHIANG_MAI.lat, CHIANG_MAI.lng], zoom: 12, zoomControl: true, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false });
      addBaseLayer(L, map);
      addLocateControl(L, map); // "my location" button (lib/locate.ts)
      map.on("click", (e: Leaflet.LeafletMouseEvent) => onPinRef.current?.({ lat: e.latlng.lat, lng: e.latlng.lng }));
      mapRef.current = map;
      // draw whatever props we already have
      map.fire("v-ready");
      requestAnimationFrame(() => map.invalidateSize({ animate: false }));
    })();
    return () => {
      cancelled = true;
      const map = mapRef.current;
      mapRef.current = null;
      pinRef.current = null;
      rescuerRef.current = null;
      lineRef.current = null;
      if (map) {
        map.stop();
        map.off();
        map.remove();
      }
    };
  }, []);

  // pin + rescuer + line
  useEffect(() => {
    let tries = 0;
    const draw = () => {
      const L = LRef.current;
      const map = mapRef.current;
      if (!L || !map) {
        if (tries++ < 40) setTimeout(draw, 100);
        return;
      }
      if (pin) {
        if (!pinRef.current) {
          const m = L.marker([pin.lat, pin.lng], { icon: L.divIcon({ html: PIN, className: "", iconSize: [36, 46], iconAnchor: [18, 44] }), draggable: Boolean(onPinRef.current), keyboard: false }).addTo(map);
          m.on("dragend", () => {
            const p = m.getLatLng();
            onPinRef.current?.({ lat: p.lat, lng: p.lng });
          });
          pinRef.current = m;
        } else pinRef.current.setLatLng([pin.lat, pin.lng]);
      } else if (pinRef.current) {
        pinRef.current.remove();
        pinRef.current = null;
      }
      if (rescuer) {
        if (!rescuerRef.current) rescuerRef.current = L.marker([rescuer.lat, rescuer.lng], { icon: L.divIcon({ html: BOAT, className: "", iconSize: [44, 44], iconAnchor: [22, 22] }), keyboard: false }).addTo(map);
        else rescuerRef.current.setLatLng([rescuer.lat, rescuer.lng]);
        if (pin) {
          if (!lineRef.current) lineRef.current = L.polyline([], { color: "#15171C", weight: 3, dashArray: "7 6" }).addTo(map);
          lineRef.current.setLatLngs([
            [rescuer.lat, rescuer.lng],
            [pin.lat, pin.lng],
          ]);
        }
      }
      const pts: [number, number][] = [];
      if (pin) pts.push([pin.lat, pin.lng]);
      if (rescuer) pts.push([rescuer.lat, rescuer.lng]);
      if (pts.length && (rescuer || !fittedRef.current)) {
        map.invalidateSize({ animate: false });
        if (pts.length === 1) map.setView(pts[0], 16, { animate: false });
        else map.fitBounds(pts, { padding: [50, 50], maxZoom: 16, animate: false });
        fittedRef.current = true;
      }
    };
    draw();
  }, [pin, rescuer]);

  return <div ref={el} className="v-map" style={{ height }} role="application" aria-label={onPin ? "แผนที่ปักหมุดตำแหน่งผู้ติดอยู่ แตะเพื่อวางหมุด" : "แผนที่ติดตามทีมช่วยเหลือ"} />;
}
