"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "./api";
import { haversineKm } from "./geo";
import { locationNote } from "./progress";

/**
 * "แชร์ตำแหน่งสด": keeps sending this person's GPS to the case while the app is open (like a ride-hailing driver pin).
 * Today each send is a case update (`ตำแหน่งล่าสุด: lat, lng`), so it is throttled hard: at most one every 20 s, and only
 * when the person moved 25 m or 2 minutes passed. A real endpoint (members.last_lat/lng) should replace this; see
 * .kiro/specs/field-feedback. A web page cannot track in the background: if the screen locks, sharing pauses.
 */
const MIN_INTERVAL_MS = 20_000;
const KEEPALIVE_MS = 120_000;
const MIN_MOVE_KM = 0.025;
const TICK_MS = 5_000;

export type LiveShare = {
  caseId: string | null;
  lastSentAt: number | null;
  error: string | null;
  start: (caseId: string) => void;
  stop: () => void;
};

export function useLiveShare(online: boolean, notify: (m: string, err?: boolean) => void): LiveShare {
  const [caseId, setCaseId] = useState<string | null>(null);
  const [lastSentAt, setLastSentAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef<GeolocationPosition | null>(null);
  const sent = useRef<{ at: number; lat: number; lng: number } | null>(null);
  const sending = useRef(false);
  const notifyRef = useRef(notify);
  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);

  const stop = useCallback(() => {
    setCaseId(null);
    setError(null);
    sent.current = null;
    latest.current = null;
  }, []);
  const start = useCallback((id: string) => {
    sent.current = null;
    latest.current = null;
    setError(null);
    setLastSentAt(null);
    setCaseId(id);
  }, []);

  useEffect(() => {
    if (!caseId) return;
    if (!("geolocation" in navigator)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError("อุปกรณ์นี้ไม่มี GPS");
      return;
    }
    let alive = true;

    async function maybeSend() {
      const pos = latest.current;
      if (!alive || !pos || !online || sending.current || !caseId) return;
      const now = Date.now();
      const prev = sent.current;
      const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (prev) {
        const moved = haversineKm(prev, here) ?? 0;
        if (now - prev.at < MIN_INTERVAL_MS) return;
        if (moved < MIN_MOVE_KM && now - prev.at < KEEPALIVE_MS) return;
      }
      sending.current = true;
      try {
        await api.update(caseId, locationNote(here.lat, here.lng, pos.coords.accuracy));
        sent.current = { at: now, ...here };
        if (alive) {
          setLastSentAt(now);
          setError(null);
        }
      } catch (e) {
        if (e instanceof ApiError && (e.code === "NOT_IN_CASE" || e.code === "INVALID_STATE")) {
          notifyRef.current("หยุดแชร์ตำแหน่ง: ทีมของคุณไม่ได้อยู่ในเคสนี้แล้ว", true);
          if (alive) stop();
        } else if (alive) {
          setError(e instanceof ApiError ? e.thai : "ส่งตำแหน่งไม่สำเร็จ");
        }
      } finally {
        sending.current = false;
      }
    }

    const watch = navigator.geolocation.watchPosition(
      (p) => {
        latest.current = p;
        void maybeSend();
      },
      (e) => {
        if (!alive) return;
        setError(e.code === 1 ? "ไม่ได้อนุญาตให้ใช้ตำแหน่ง" : "หาตำแหน่งไม่สำเร็จ");
        if (e.code === 1) stop();
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );
    const tick = setInterval(() => void maybeSend(), TICK_MS);

    // keep the screen awake while sharing (best effort, not every browser has it)
    let lock: WakeLockSentinel | null = null;
    const askLock = async () => {
      try {
        lock = (await navigator.wakeLock?.request("screen")) ?? null;
      } catch {
        lock = null;
      }
    };
    void askLock();
    const onVisible = () => document.visibilityState === "visible" && void askLock();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      alive = false;
      navigator.geolocation.clearWatch(watch);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, [caseId, online, stop]);

  return { caseId, lastSentAt, error, start, stop };
}
