/**
 * When to send the unit phone's GPS (command-center R4). Pure: timers and the network are passed in, so
 * `node --test lib/gps-sender.test.mjs` can drive it with fake timers.
 *
 * - Sends the newest fix every `intervalMs` (12 s, inside the spec's 10–15 s), also when the phone does not move,
 *   so the centre's marker does not turn grey (2 min without a point).
 * - `kick()` sends at once (the leader pressed "ออกเดินทาง": the victim's page should move now, not in 12 s).
 * - One request at a time; a slow network never stacks requests.
 * - The server answers 409 when the job is no longer open (ended, cancelled): stop at once and say so.
 */
export interface Fix {
  lat: number;
  lng: number;
  accuracy?: number | null;
  heading?: number | null;
}

export interface GpsBody {
  lat: number;
  lng: number;
  accuracy_m?: number;
  heading?: number;
}

export type GpsEvent =
  | { kind: "sent"; at: number; accuracy: number | null }
  | { kind: "error"; status: number }
  | { kind: "stopped"; why: "closed" | "stop" };

export interface GpsCoreDeps {
  send: (body: GpsBody) => Promise<unknown>;
  onEvent: (e: GpsEvent) => void;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
  intervalMs?: number;
}

export const GPS_INTERVAL_MS = 12_000;

/** API body: whole metres and degrees (the DTO wants integers), heading only when the phone knows it. */
export function toBody(f: Fix): GpsBody {
  const b: GpsBody = { lat: f.lat, lng: f.lng };
  if (f.accuracy != null && Number.isFinite(f.accuracy)) b.accuracy_m = Math.min(100000, Math.max(0, Math.round(f.accuracy)));
  if (f.heading != null && Number.isFinite(f.heading)) b.heading = Math.round(((f.heading % 360) + 360) % 360);
  return b;
}

const statusOf = (e: unknown) => (typeof e === "object" && e !== null && typeof (e as { status?: unknown }).status === "number" ? (e as { status: number }).status : 0);

export function createGpsCore(deps: GpsCoreDeps) {
  const now = deps.now ?? Date.now;
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((t: unknown) => clearTimeout(t as ReturnType<typeof setTimeout>));
  const interval = deps.intervalMs ?? GPS_INTERVAL_MS;
  let latest: Fix | null = null;
  let lastSentAt: number | null = null;
  let inFlight = false;
  let urgent = false;
  let stopped = false;
  let timer: unknown = null;

  const schedule = (ms: number) => {
    if (timer !== null) clearTimer(timer);
    timer = null;
    if (ms <= 0) {
      void Promise.resolve().then(tick); // "now" means now, not on the next timer turn
      return;
    }
    timer = setTimer(() => {
      timer = null;
      void tick();
    }, ms);
  };

  async function tick() {
    if (stopped || inFlight || !latest) return;
    inFlight = true;
    urgent = false;
    const fix = latest;
    lastSentAt = now();
    try {
      await deps.send(toBody(fix));
      if (stopped) return;
      deps.onEvent({ kind: "sent", at: now(), accuracy: fix.accuracy != null ? Math.round(fix.accuracy) : null });
    } catch (e) {
      if (statusOf(e) === 409) {
        stop("closed");
        return;
      }
      if (!stopped) deps.onEvent({ kind: "error", status: statusOf(e) });
    } finally {
      inFlight = false;
      if (!stopped) schedule(urgent ? 0 : interval - (now() - (lastSentAt ?? 0)));
    }
  }

  function stop(why: "closed" | "stop" = "stop") {
    if (stopped) return;
    stopped = true;
    if (timer !== null) clearTimer(timer);
    timer = null;
    deps.onEvent({ kind: "stopped", why });
  }

  return {
    /** a new GPS fix from watchPosition */
    fix(f: Fix) {
      if (stopped) return;
      latest = f;
      if (lastSentAt === null || urgent) {
        if (!inFlight) schedule(0);
      } else if (timer === null && !inFlight) {
        schedule(interval - (now() - lastSentAt));
      }
    },
    /** send the next fix right away (on "ออกเดินทาง") */
    kick() {
      if (stopped) return;
      urgent = true;
      if (latest && !inFlight) schedule(0);
    },
    stop,
    get stopped() {
      return stopped;
    },
  };
}
