"use client";
import { useCallback, useEffect, useRef } from "react";

/** Short beep for a new job or an alert from the centre (R3.1 "with a sound"). Browsers allow it after the first tap on the page. */
export function useBeep() {
  const ctx = useRef<AudioContext | null>(null);
  useEffect(() => {
    const unlock = () => {
      if (!ctx.current) ctx.current = new AudioContext();
      void ctx.current.resume();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);
  return useCallback(() => {
    const c = ctx.current;
    if (!c || c.state !== "running") return;
    for (const [i, f] of [880, 660, 880].entries()) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.value = f;
      g.gain.value = 0.25;
      o.connect(g).connect(c.destination);
      o.start(c.currentTime + i * 0.22);
      o.stop(c.currentTime + i * 0.22 + 0.18);
    }
    navigator.vibrate?.([200, 100, 200]);
  }, []);
}
