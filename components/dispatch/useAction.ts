"use client";
import { useCallback, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import { errorTh } from "@/lib/dispatch";

/**
 * One button press = one request. While it runs the button says "กำลังส่ง…" and a second tap does nothing; when it
 * fails the error is shown in Thai and `retry()` sends the same thing again. INVALID_STATE means the job changed on
 * the server (e.g. the centre cancelled it, or our first tap already went through): reload, then report it.
 */
export function useAction(onStale: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const last = useRef<(() => Promise<unknown>) | null>(null);
  const running = useRef(false);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>): Promise<T | null> => {
      if (running.current) return null;
      running.current = true;
      last.current = fn;
      setBusy(true);
      setError(null);
      setCanRetry(false);
      try {
        const r = await fn();
        last.current = null;
        return r;
      } catch (e) {
        if (e instanceof ApiError && e.code === "INVALID_STATE") {
          last.current = null;
          onStale();
        } else {
          setCanRetry(true);
        }
        setError(e instanceof ApiError ? errorTh(e.code, e.message) : "เกิดข้อผิดพลาด กดลองใหม่ได้");
        return null;
      } finally {
        running.current = false;
        setBusy(false);
      }
    },
    [onStale],
  );

  const retry = useCallback(() => (last.current ? run(last.current) : Promise.resolve(null)), [run]);
  return { busy, error, run, retry, canRetry, clearError: () => setError(null) };
}
