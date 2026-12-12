"use client";
import { useEffect, useRef, useState } from "react";
import { unitApi } from "./dispatch-api";
import { createGpsCore, type GpsEvent } from "./gps-core";

export type GpsStatus =
  | { kind: "off" }
  | { kind: "waiting" } // asked for GPS, no fix sent yet
  | { kind: "sending"; lastSentAt: number; accuracy: number | null }
  | { kind: "error"; text: string }
  | { kind: "closed" }; // the server says the job is no longer open: stopped

/**
 * The unit phone's location for one job, from useTripSender (feat/donnie-tracking) moved to the dispatch API:
 * POST /api/dispatches/:id/location every 12 s, ONLY while `active` (the job is open and this phone is with it).
 * Turning `active` off, leaving the page, or a 409 from the server stops the GPS watch at once.
 * The screen is kept on (Wake Lock) while sending, because a phone browser stops GPS when the screen locks.
 * `kickKey` changes when the leader presses "ออกเดินทาง": the next fix goes out at once.
 */
export function useGpsSender(dispatchId: string | null, active: boolean, kickKey: number, onClosed: () => void): GpsStatus {
  const [status, setStatus] = useState<GpsStatus>({ kind: "off" });
  const coreRef = useRef<ReturnType<typeof createGpsCore> | null>(null);
  const closedRef = useRef(onClosed);
  useEffect(() => {
    closedRef.current = onClosed;
  }, [onClosed]);

  useEffect(() => {
    if (!active || !dispatchId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStatus({ kind: "off" });
      return;
    }
    if (!("geolocation" in navigator)) {
      setStatus({ kind: "error", text: "อุปกรณ์นี้ไม่มี GPS" });
      return;
    }
    let wake: WakeLockSentinel | null = null;
    const requestWake = async () => {
      try {
        wake = (await navigator.wakeLock?.request("screen")) ?? null;
      } catch {
        wake = null; // not supported or refused: still works while the screen is on
      }
    };
    const onEvent = (e: GpsEvent) => {
      if (e.kind === "sent") setStatus({ kind: "sending", lastSentAt: e.at, accuracy: e.accuracy });
      else if (e.kind === "error") setStatus({ kind: "error", text: e.status === 0 ? "ส่งตำแหน่งไม่ได้ (ไม่มีสัญญาณ) จะลองใหม่" : "ส่งตำแหน่งไม่สำเร็จ จะลองใหม่" });
      else if (e.why === "closed") {
        cleanup();
        setStatus({ kind: "closed" });
        closedRef.current();
      }
    };
    const core = createGpsCore({ send: (b) => unitApi.location(dispatchId, b), onEvent });
    coreRef.current = core;
    setStatus({ kind: "waiting" });
    void requestWake();
    const onVisible = () => document.visibilityState === "visible" && !core.stopped && void requestWake();
    document.addEventListener("visibilitychange", onVisible);
    const watchId = navigator.geolocation.watchPosition(
      (p) => core.fix({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, heading: p.coords.heading }),
      (err) => setStatus({ kind: "error", text: err.code === 1 ? "ไม่ได้อนุญาตให้ใช้ตำแหน่ง เปิดสิทธิ์ตำแหน่งในการตั้งค่าเบราว์เซอร์" : "หาตำแหน่งไม่สำเร็จ กำลังลองใหม่" }),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    );
    let cleaned = false;
    function cleanup() {
      if (cleaned) return;
      cleaned = true;
      navigator.geolocation.clearWatch(watchId);
      document.removeEventListener("visibilitychange", onVisible);
      void wake?.release().catch(() => {});
    }
    return () => {
      core.stop();
      cleanup();
      coreRef.current = null;
    };
  }, [dispatchId, active]);

  useEffect(() => {
    if (kickKey > 0) coreRef.current?.kick();
  }, [kickKey]);

  return status;
}
