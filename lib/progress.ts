import { MEMBER_STEPS } from "./labels";
import type { CaseFull } from "./use-dashboard";

/**
 * Per-person progress and location, read from `case_updates`.
 *
 * The API has no per-person status or location field yet, so the dashboard writes them as
 * case updates with standard notes (04_NOON_frontend.md: "ขั้นของลูกทีม → POST /updates").
 * When อั้ม adds real fields (e.g. `case_assignments.step`, `members.lat/lng`), replace the
 * two parsers below and keep the return shape; the UI does not need to change.
 */
export const LOCATION_PREFIX = "ตำแหน่งล่าสุด:";

export function locationNote(lat: number, lng: number, accuracyM?: number) {
  const acc = accuracyM != null ? ` (±${Math.round(accuracyM)} ม.)` : "";
  return `${LOCATION_PREFIX} ${lat.toFixed(5)}, ${lng.toFixed(5)}${acc}`;
}

function parseLocation(note: string) {
  if (!note.startsWith(LOCATION_PREFIX)) return null;
  const m = note.match(/(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

export type MemberProgress = {
  memberId: string;
  name: string;
  teamId: string;
  /** index into MEMBER_STEPS of the last step reported, or -1 */
  step: number;
  stepAt: string | null;
  location: { lat: number; lng: number; at: string } | null;
};

export function memberProgress(c: CaseFull): MemberProgress[] {
  const out = new Map<string, MemberProgress>();
  const ensure = (id: string, name: string, teamId: string) => {
    if (!out.has(id)) out.set(id, { memberId: id, name, teamId, step: -1, stepAt: null, location: null });
    return out.get(id)!;
  };
  for (const a of c.case_assignments) ensure(a.member_id, a.member?.name ?? "สมาชิก", a.team_id);

  const updates = [...c.case_updates].sort((a, b) => a.created_at.localeCompare(b.created_at));
  for (const u of updates) {
    const p = ensure(u.member_id, u.member?.name ?? "สมาชิก", u.team_id);
    const step = MEMBER_STEPS.indexOf(u.note as (typeof MEMBER_STEPS)[number]);
    if (step > p.step) {
      p.step = step;
      p.stepAt = u.created_at;
    }
    const loc = parseLocation(u.note);
    if (loc) p.location = { ...loc, at: u.created_at };
  }
  return [...out.values()];
}

export const stepText = (p: MemberProgress) => (p.step < 0 ? "ยังไม่เริ่ม" : MEMBER_STEPS[p.step]);

/** Hide location notes from the timeline text: they show on the map instead. */
export const isLocationNote = (note: string) => note.startsWith(LOCATION_PREFIX);

/** Browser GPS as a promise. Field phones may deny or time out; callers show the error. */
export function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("อุปกรณ์นี้ไม่มี GPS"));
    navigator.geolocation.getCurrentPosition(resolve, (e) => reject(new Error(e.code === 1 ? "ไม่ได้อนุญาตให้ใช้ตำแหน่ง" : "หาตำแหน่งไม่สำเร็จ")), {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 30000,
    });
  });
}
