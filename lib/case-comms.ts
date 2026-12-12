import type { CaseFull } from "./use-dashboard";

/**
 * Status reports and the closing report, written as ordinary case updates (POST /api/cases/:id/updates).
 * The API has no status or message fields yet, so each report is a note with a fixed Thai prefix.
 * People reading the raw table still understand it, and these parsers turn it back into structure.
 * When the API gets real fields (see .kiro/specs/field-feedback), replace only this file.
 */

export const STATUS_KINDS = {
  standby: { label: "Standby · พร้อมรอคำสั่ง", short: "Standby", prefix: "สถานะ: Standby" },
  working: { label: "กำลังช่วยเหลือ", short: "กำลังช่วย", prefix: "สถานะ: กำลังช่วยเหลือ" },
  issue: { label: "เกิดเหตุขัดข้อง", short: "ขัดข้อง", prefix: "ขัดข้อง:" },
} as const;
export type StatusKind = keyof typeof STATUS_KINDS;
export const STATUS_ORDER: StatusKind[] = ["standby", "working", "issue"];

/** Tap-to-fill phrases so a rescuer in a boat does not have to type. */
export const QUICK_PHRASES: Record<StatusKind, string[]> = {
  standby: ["รอเรือ / อุปกรณ์", "รอรถพยาบาล", "รอคำสั่งจากกองอำนวยการ"],
  working: ["เรือจอดแล้ว", "กำลังนำผู้ประสบภัยขึ้นเรือ", "กำลังปฐมพยาบาล", "กำลังเดินทางนำส่ง"],
  issue: ["น้ำแรง เข้าไม่ได้", "เรือ / เครื่องยนต์ขัดข้อง", "ถนนถูกตัด", "ต้องการกำลังเสริมด่วน"],
};

export function statusNote(kind: StatusKind, text?: string) {
  const t = text?.trim();
  const p = STATUS_KINDS[kind].prefix;
  return t ? (kind === "issue" ? `${p} ${t}` : `${p} · ${t}`) : p;
}

export type Comm = { kind: StatusKind; text: string };

export function parseStatus(note: string): Comm | null {
  for (const kind of STATUS_ORDER) {
    const p = STATUS_KINDS[kind].prefix;
    if (!note.startsWith(p)) continue;
    const rest = note.slice(p.length).replace(/^\s*·?\s*/, "").trim();
    return { kind, text: rest };
  }
  return null;
}

export type LatestStatus = Comm & { at: string; teamId: string; who: string };

/** Newest status report on a case, optionally only from one team. */
export function latestStatus(c: CaseFull, teamId?: string): LatestStatus | null {
  let best: LatestStatus | null = null;
  for (const u of c.case_updates) {
    if (teamId && u.team_id !== teamId) continue;
    const s = parseStatus(u.note);
    if (!s) continue;
    if (!best || u.created_at > best.at) best = { ...s, at: u.created_at, teamId: u.team_id, who: u.member?.name ?? "สมาชิก" };
  }
  return best;
}

export const statusText = (s: Comm) => (s.text ? `${STATUS_KINDS[s.kind].short} · ${s.text}` : STATUS_KINDS[s.kind].short);

// ---------- closing report ----------

export const OUTCOMES = {
  rescued: "ช่วยเหลือสำเร็จ",
  hospital: "นำส่งโรงพยาบาลแล้ว",
  supplies: "ส่งเสบียงแล้ว",
  handoff: "ส่งต่อหน่วยอื่น",
  notfound: "ไม่พบผู้ประสบภัย / ยกเลิก",
} as const;
export type Outcome = keyof typeof OUTCOMES;
export const CLOSE_PREFIX = "จบงาน:";

export type CloseReport = { outcome: Outcome; place?: string; people?: number | null; note?: string };

/** Extra field each outcome asks for (the text after "·"). */
export const OUTCOME_PLACE: Partial<Record<Outcome, { label: string; placeholder: string }>> = {
  hospital: { label: "โรงพยาบาล", placeholder: "เช่น โรงพยาบาลสารภี" },
  supplies: { label: "สิ่งที่ส่ง", placeholder: "เช่น น้ำดื่ม อาหารแห้ง ยา" },
  handoff: { label: "ส่งต่อให้", placeholder: "เช่น ทีมแพทย์ / มูลนิธิ..." },
};

export function closeNote(r: CloseReport) {
  const parts: string[] = [OUTCOMES[r.outcome]];
  if (r.place?.trim()) parts.push(r.place.trim());
  if (r.people != null && r.people > 0) parts.push(`${r.people} คน`);
  if (r.note?.trim()) parts.push(r.note.trim());
  return `${CLOSE_PREFIX} ${parts.join(" · ")}`;
}

export function parseClose(note: string): string | null {
  return note.startsWith(CLOSE_PREFIX) ? note.slice(CLOSE_PREFIX.length).trim() : null;
}
