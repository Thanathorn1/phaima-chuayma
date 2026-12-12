/** Helpers for the "new case" alert: sound, vibration, system notification, and the list of cases already opened. */

const SEEN_KEY = "rescuelink.seenCases";
const SEEN_MAX = 300;

export function loadSeen(): Set<string> {
  try {
    const raw = window.localStorage.getItem(SEEN_KEY);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function saveSeen(ids: Set<string>) {
  try {
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...ids].slice(-SEEN_MAX)));
  } catch {
    /* private mode or storage full: the dot just comes back after a reload */
  }
}

type AudioCtor = typeof AudioContext;

/** iPad / Safari only allow sound after a tap, so this runs on the user's first tap or key press (see DashboardView). */
export function unlockSound(): AudioContext | null {
  try {
    const Ctor: AudioCtor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    void ctx.resume();
    return ctx; // silent: the first sound the user hears is a real alert
  } catch {
    return null;
  }
}

/** Two short tones. Critical cases (urgency 5) get a third, higher one. */
export function beep(ctx: AudioContext, urgency: number) {
  const tones = urgency >= 5 ? [880, 660, 990] : [880, 660];
  tones.forEach((hz, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + i * 0.22;
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  });
}

export function vibrate(urgency: number) {
  try {
    navigator.vibrate?.(urgency >= 5 ? [300, 120, 300, 120, 300] : [250, 100, 250]);
  } catch {
    /* not supported */
  }
}

export const canNotify = () => typeof Notification !== "undefined";

/** Only called from a user gesture (the first tap), never on page load. */
export async function askNotifyPermission(): Promise<NotificationPermission | "unsupported"> {
  if (!canNotify()) return "unsupported";
  try {
    return await Notification.requestPermission();
  } catch {
    return "unsupported";
  }
}

/** Shown only when the tab is in the background. No health data or phone numbers in the text. */
export function systemNotify(urgency: number, count: number) {
  if (!canNotify() || Notification.permission !== "granted" || !document.hidden) return;
  try {
    new Notification(count > 1 ? `เคสใหม่ ${count} เคส` : `เคสใหม่ · ด่วน ${urgency}`, { tag: "rescuelink-new-case", requireInteraction: urgency >= 5 });
  } catch {
    /* some mobile browsers only allow notifications from a service worker */
  }
}
