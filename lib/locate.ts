import type * as Leaflet from "leaflet";
import { THAILAND_BOUNDS } from "./basemap";
import "./locate.css";

/**
 * "My location" button, like Google Maps: tap to show a blue dot (with how accurate it is) and move the map to it.
 * The dot keeps following the phone while the map is open; tap again to come back to it after panning away.
 * Nothing is sent anywhere: the position stays in this browser tab. Stops watching when the map is removed.
 */

// lucide "locate-fixed" (ISC), drawn inline because Leaflet controls are plain DOM, not React
const ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/></svg>';

/** Zoom used when jumping to the user (street level). */
const LOCATE_ZOOM = 16;

export function locateErrorTh(code: number | null): string {
  if (code === 1) return "ไม่ได้อนุญาตให้ใช้ตำแหน่ง เปิดสิทธิ์ตำแหน่งในการตั้งค่าเบราว์เซอร์";
  if (code === 3) return "หาตำแหน่งนานเกินไป ลองอีกครั้ง";
  return "หาตำแหน่งไม่สำเร็จ ลองอีกครั้ง";
}

export function addLocateControl(L: typeof Leaflet, map: Leaflet.Map, position: Leaflet.ControlPosition = "bottomright") {
  let watchId: number | null = null;
  let last: Leaflet.LatLng | null = null;
  let jumpOnFix = false;
  let dot: Leaflet.CircleMarker | null = null;
  let ring: Leaflet.Circle | null = null;
  let msgTimer: ReturnType<typeof setTimeout> | undefined;

  const box = L.DomUtil.create("div", "leaflet-control loc");
  const btn = L.DomUtil.create("button", "loc-btn", box) as HTMLButtonElement;
  btn.type = "button";
  btn.innerHTML = ICON;
  btn.setAttribute("aria-label", "ตำแหน่งของฉัน");
  btn.title = "ตำแหน่งของฉัน";
  const msg = L.DomUtil.create("p", "loc-msg", box);
  msg.setAttribute("role", "status");
  msg.hidden = true;
  // taps on the button must not reach the map (e.g. the "tap the map to set the base" mode)
  L.DomEvent.disableClickPropagation(box);
  L.DomEvent.disableScrollPropagation(box);

  const say = (text: string) => {
    msg.textContent = text;
    msg.hidden = false;
    clearTimeout(msgTimer);
    msgTimer = setTimeout(() => (msg.hidden = true), 5000);
  };
  const setState = (s: "off" | "busy" | "on") => {
    btn.dataset.state = s;
    btn.setAttribute("aria-pressed", s === "on" ? "true" : "false");
  };
  setState("off");

  const jump = (p: Leaflet.LatLng) => {
    if (L.latLngBounds(THAILAND_BOUNDS).contains(p)) {
      map.setView(p, Math.max(map.getZoom(), LOCATE_ZOOM), { animate: true });
    } else {
      say("ตำแหน่งของคุณอยู่นอกประเทศไทย แผนที่นี้แสดงเฉพาะประเทศไทย");
    }
  };

  const onFix = (pos: GeolocationPosition) => {
    const p = L.latLng(pos.coords.latitude, pos.coords.longitude);
    last = p;
    const acc = Math.min(pos.coords.accuracy || 0, 2000);
    if (!ring) ring = L.circle(p, { radius: acc, className: "loc-ring", interactive: false }).addTo(map);
    else ring.setLatLng(p).setRadius(acc);
    if (!dot) dot = L.circleMarker(p, { radius: 8, className: "loc-dot", interactive: false }).addTo(map);
    else dot.setLatLng(p);
    dot.bringToFront();
    setState("on");
    if (jumpOnFix) {
      jumpOnFix = false;
      jump(p);
    }
  };

  const stop = () => {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null;
  };

  const onError = (e: GeolocationPositionError) => {
    // while following, a GPS hiccup (timeout / no signal for a moment) is normal: keep the last dot, say nothing
    const waiting = jumpOnFix;
    jumpOnFix = false;
    if (e.code !== 1 && last && !waiting) return;
    if (e.code === 1) {
      // permission refused: stop asking and clear the old dot
      stop();
      dot?.remove();
      ring?.remove();
      dot = ring = null;
      last = null;
      setState("off");
    } else if (!last) setState("off");
    say(locateErrorTh(e.code));
  };

  L.DomEvent.on(btn, "click", () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      say("อุปกรณ์นี้หาตำแหน่งไม่ได้");
      return;
    }
    if (last && watchId !== null) {
      jump(last);
      return;
    }
    jumpOnFix = true;
    setState("busy");
    if (watchId === null) {
      watchId = navigator.geolocation.watchPosition(onFix, onError, { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 });
    }
  });

  const Ctl = L.Control.extend({ onAdd: () => box });
  new Ctl({ position }).addTo(map);
  map.on("unload", () => {
    stop();
    clearTimeout(msgTimer);
  });
}
