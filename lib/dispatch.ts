/**
 * Unit side of the command centre (กอ.ปภ → หน่วย), spec .kiro/specs/command-center R3, R4, R5 (Donnie).
 * Types follow Aum's API (backend/FRONTEND_GUIDE.md 8c and backend/src/types.ts on feat/aum-nestjs-backend).
 * Pure functions only, no React, no fetch, no path aliases: tested with `node --test lib/dispatch.test.mjs`.
 */

export type DispatchStatus =
  | "requested"
  | "offered"
  | "accepted"
  | "en_route"
  | "on_scene"
  | "transporting"
  | "problem"
  | "completed"
  | "declined"
  | "cancelled";

export type Outcome = "rescued" | "hospital" | "supplies" | "evacuated" | "handed_over" | "not_found" | "false_report" | "other";
export type DeclineReason = "no_equipment" | "no_people" | "busy" | "other";
export type StepStatus = "en_route" | "on_scene" | "transporting" | "problem";

export interface EquipmentQty {
  item: string;
  qty: number;
}

/** A row of GET /api/dispatches (case_dispatches + case + team). Only the fields this screen reads. */
export interface Dispatch {
  id: string;
  case_id: string;
  team_id: string;
  status: DispatchStatus;
  self_pick: boolean;
  respond_by: string | null;
  people: number | null;
  equipment: EquipmentQty[];
  note: string | null;
  status_note: string | null;
  /**
   * Name of the unit the centre moved this job (status "problem") to. Production GET /dispatches does NOT send it
   * (checked 25 Nov: the table has replaced_by_dispatch_id only), so check replaced_by_dispatch_id too.
   */
  replaced_by?: string | null;
  /**
   * Production (migration problem_replace, 21 Nov): set when the centre sent another unit to take over this "problem"
   * job (POST /cases/:id/dispatch). GET /dispatches returns the column as is, without the new unit's name.
   */
  replaced_by_dispatch_id?: string | null;
  replaced_at?: string | null;
  decline_reason: string | null;
  outcome: Outcome | null;
  destination: string | null;
  created_at: string;
  updated_at: string;
  accepted_at: string | null;
  en_route_at: string | null;
  on_scene_at: string | null;
  transporting_at: string | null;
  completed_at: string | null;
  last_lat: number | null;
  last_lng: number | null;
  last_seen_at: string | null;
  case?: {
    id: string;
    code: string | null;
    summary: string | null;
    /** what the reporter typed themselves (GET /dispatches?state=open, FRONTEND_GUIDE 8e); older backends do not send it */
    raw_message?: string | null;
    status: string;
    hazard_type: string;
    urgency: number;
    lat: number | null;
    lng: number | null;
    address: string | null;
  } | null;
}

/** GET /api/team: equipment = team_equipment_status() */
export interface EquipmentLeft {
  item: string;
  total: number;
  in_use: number;
  left: number;
}

export interface Destination {
  id: string;
  name: string;
  kind: "hospital" | "shelter" | "supply_point" | "other";
  status: "open" | "full" | "closed";
  status_note: string | null;
  lat: number | null;
  lng: number | null;
}

/** Jobs that hold people and equipment (same list as OPEN_JOB in the backend). */
export const OPEN_JOB: DispatchStatus[] = ["accepted", "en_route", "on_scene", "transporting", "problem"];
export const isOpenJob = (s: DispatchStatus) => OPEN_JOB.includes(s);
/** Waiting for the unit (or for the centre to approve a request). */
export const isWaiting = (s: DispatchStatus) => s === "offered" || s === "requested";

/**
 * The centre moved this "problem" job to another unit: the unit must press "จบงาน" (marked "!").
 * Production sends replaced_by_dispatch_id (no name); replaced_by (the name) only comes from an undeployed backend.
 */
export const isTaken = (d: Pick<Dispatch, "status" | "replaced_by" | "replaced_by_dispatch_id">) =>
  d.status === "problem" && (!!d.replaced_by || !!d.replaced_by_dispatch_id);

export const STATUS_TH: Record<DispatchStatus, string> = {
  requested: "ขอรับเคสแล้ว รอศูนย์อนุมัติ",
  offered: "ศูนย์มอบงาน รอหน่วยยืนยัน",
  accepted: "รับงานแล้ว",
  en_route: "กำลังเดินทาง",
  on_scene: "ถึงที่เกิดเหตุแล้ว",
  transporting: "กำลังนำส่ง",
  problem: "เกิดเหตุขัดข้อง",
  completed: "จบงานแล้ว",
  declined: "ปฏิเสธแล้ว",
  cancelled: "ศูนย์ยกเลิกงานนี้",
};

export const ITEM_TH: Record<string, string> = {
  boat: "เรือ",
  vehicle: "รถ",
  life_jacket: "เสื้อชูชีพ",
  stretcher: "เปล",
  pump: "เครื่องสูบน้ำ",
  ambulance: "รถพยาบาล",
  oxygen: "ออกซิเจน",
  usar: "ชุด USAR",
  heavy_machinery: "เครื่องจักรหนัก",
  "4x4": "รถ 4x4",
  foot_team: "ทีมเดินเท้า",
  other: "อื่น ๆ",
};
export const itemTh = (item: string) => ITEM_TH[item] ?? item;

export const DECLINE_REASONS: { key: DeclineReason; th: string }[] = [
  { key: "no_equipment", th: "ไม่มีอุปกรณ์" },
  { key: "no_people", th: "คนไม่พอ" },
  { key: "busy", th: "ติดเหตุอื่น" },
  { key: "other", th: "อื่น ๆ" },
];

/** Quick reasons for "เกิดเหตุขัดข้อง" (spec R5.2). Sent as the status note. */
export const PROBLEM_REASONS = ["เรือเสีย", "ถนนขาด", "น้ำแรงเข้าไม่ได้", "คนเจ็บเพิ่ม", "อื่น ๆ"];

export const OUTCOMES: { key: Outcome; th: string; needsPlace: boolean }[] = [
  { key: "rescued", th: "ช่วยเหลือสำเร็จ", needsPlace: false },
  { key: "hospital", th: "นำส่งโรงพยาบาล", needsPlace: true },
  { key: "evacuated", th: "ส่งศูนย์พักพิง", needsPlace: true },
  { key: "supplies", th: "ส่งเสบียงแล้ว", needsPlace: false },
  { key: "handed_over", th: "ส่งต่อหน่วยอื่น", needsPlace: true },
  { key: "not_found", th: "ไม่พบผู้ประสบภัย", needsPlace: false },
  { key: "false_report", th: "แจ้งซ้ำหรือแจ้งเท็จ", needsPlace: false },
  { key: "other", th: "อื่น ๆ", needsPlace: false },
];
export const needsPlace = (o: Outcome) => OUTCOMES.find((x) => x.key === o)?.needsPlace ?? false;
/** Which destination kind to list first for an outcome. */
export const PLACE_KIND: Partial<Record<Outcome, Destination["kind"]>> = { hospital: "hospital", evacuated: "shelter" };

// ---------- buttons per status ----------
export type Action = "accept" | "decline" | "en_route" | "on_scene" | "transporting" | "problem" | "resolve" | "complete";

/**
 * Which buttons are on for a job in this status. The API accepts any step while the job is open; the screen keeps
 * the order a crew works in, so a wrong tap cannot say "นำส่ง" before "ถึงแล้ว".
 * `leader` = accept, decline and complete are leader-only in SQL (`_leader`).
 */
export function actionsFor(status: DispatchStatus, leader = true): Set<Action> {
  const on = new Set<Action>();
  const lead = (a: Action) => leader && on.add(a);
  switch (status) {
    case "offered":
      lead("accept");
      lead("decline");
      break;
    case "requested":
      lead("decline");
      break;
    case "accepted":
      on.add("en_route");
      on.add("on_scene");
      on.add("problem");
      lead("complete");
      break;
    case "en_route":
      on.add("on_scene");
      on.add("problem");
      lead("complete");
      break;
    case "on_scene":
      on.add("transporting");
      on.add("problem");
      lead("complete");
      break;
    case "transporting":
      on.add("problem");
      lead("complete");
      break;
    case "problem":
      on.add("resolve");
      lead("complete");
      break;
    default:
      break; // completed, declined, cancelled: nothing to press
  }
  return on;
}

/** Where to go back to when the problem is solved: the furthest step that has a time. */
export function previousStatus(d: Pick<Dispatch, "en_route_at" | "on_scene_at" | "transporting_at">): Exclude<StepStatus, "problem"> {
  if (d.transporting_at) return "transporting";
  if (d.on_scene_at) return "on_scene";
  return "en_route";
}

// ---------- what is left ----------
/**
 * People left at base = people_total − people on the unit's open jobs (same rule as the SQL `_capacity`).
 * null when the unit has no headcount registered (the API then does not limit people).
 */
export function peopleLeft(peopleTotal: number | null | undefined, jobs: Pick<Dispatch, "status" | "people">[]): number | null {
  if (peopleTotal == null) return null;
  const out = jobs.filter((j) => isOpenJob(j.status)).reduce((s, j) => s + (j.people ?? 0), 0);
  return Math.max(0, peopleTotal - out);
}

export interface AcceptForm {
  people: number;
  equipment: Record<string, number>;
}

/** Thai reasons the form cannot be sent; [] = OK. The server checks again (409 NOT_ENOUGH_LEFT). */
export function validateAccept(f: AcceptForm, left: { people: number | null; equipment: EquipmentLeft[] }): string[] {
  const errs: string[] = [];
  if (!Number.isInteger(f.people) || f.people < 1) errs.push("ต้องส่งอย่างน้อย 1 คน");
  else if (f.people > 500) errs.push("ส่งได้ไม่เกิน 500 คน");
  else if (left.people != null && f.people > left.people) errs.push(`คนเหลือแค่ ${left.people} คน`);
  for (const [item, qty] of Object.entries(f.equipment)) {
    if (!qty) continue;
    if (!Number.isInteger(qty) || qty < 0) {
      errs.push(`จำนวน${itemTh(item)}ไม่ถูกต้อง`);
      continue;
    }
    const have = left.equipment.find((e) => e.item === item)?.left ?? 0;
    if (qty > have) errs.push(`${itemTh(item)}เหลือแค่ ${Math.max(0, have)}`);
  }
  return errs;
}

/** Form → API body: only kinds with a quantity. */
export function acceptBody(f: AcceptForm): { people: number; equipment: EquipmentQty[] } {
  return {
    people: f.people,
    equipment: Object.entries(f.equipment)
      .filter(([, q]) => q > 0)
      .map(([item, qty]) => ({ item, qty })),
  };
}

/** "ไป 2 คน · เรือ 1" — same words as the SQL `_job_label`. */
export function jobLabel(people: number | null, equipment: EquipmentQty[]): string {
  const parts = [people != null ? `ไป ${people} คน` : null, ...[...equipment].sort((a, b) => a.item.localeCompare(b.item)).map((e) => `${itemTh(e.item)} ${e.qty}`)];
  return parts.filter(Boolean).join(" · ");
}

// ---------- errors ----------
const ERROR_TH: Record<string, string> = {
  NETWORK: "ส่งไม่สำเร็จ สัญญาณไม่ดี กดลองใหม่ได้",
  UNAUTHORIZED: "หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่",
  NOT_STAFF: "บัญชีนี้ไม่ได้อยู่ในหน่วยกู้ภัย",
  MEMBER_INACTIVE: "บัญชีนี้ถูกปิดโดยหัวหน้าทีม",
  NOT_LEADER: "เฉพาะหัวหน้าหน่วยทำได้",
  NOT_YOUR_TEAM: "งานนี้เป็นของหน่วยอื่น",
  NOT_FOUND: "ไม่พบงานนี้ (ศูนย์อาจยกเลิกแล้ว)",
  INVALID_STATE: "สถานะงานเปลี่ยนไปแล้ว กำลังโหลดใหม่",
  RATE_LIMITED: "ส่งถี่เกินไป รอสักครู่แล้วลองใหม่",
};

/** Thai text for an API error. NOT_ENOUGH_LEFT and VALIDATION keep the server's own detail when it is Thai. */
export function errorTh(code: string, message = ""): string {
  if (code === "NOT_ENOUGH_LEFT") {
    const m = message.match(/only (\d+) of (\d+) people/);
    if (m) return `คนไม่พอ เหลือ ${m[1]} จาก ${m[2]} คน`;
    return message && /[ก-๙]/.test(message) ? `ของไม่พอ: ${message}` : "คนหรืออุปกรณ์ที่เหลือไม่พอ";
  }
  if (code === "VALIDATION") {
    if (/destination is required/.test(message)) return "ผลนี้ต้องเลือกปลายทาง";
    if (/say why|say what went wrong/.test(message)) return "กรุณาบอกเหตุผล";
    return message && /[ก-๙]/.test(message) ? message : "ข้อมูลไม่ครบหรือไม่ถูกต้อง";
  }
  return ERROR_TH[code] ?? "เกิดข้อผิดพลาด กดลองใหม่ได้";
}

// ---------- countdown (server clock) ----------
export type ClockSource = "server" | "estimate";

export interface Clock {
  /** server time − device time, ms */
  offsetMs: number;
  source: ClockSource;
}

export const DEVICE_CLOCK: Clock = { offsetMs: 0, source: "estimate" };

/**
 * Offset from a server timestamp read in a reply: the server stamped it somewhere between sending and receiving,
 * so take the middle of the round trip.
 */
export function clockFrom(serverIso: string, sentAtMs: number, receivedAtMs: number): Clock | null {
  const server = Date.parse(serverIso);
  if (!Number.isFinite(server)) return null;
  return { offsetMs: server - (sentAtMs + receivedAtMs) / 2, source: "server" };
}

/**
 * Estimate from a Realtime INSERT of a new offer: it reaches us a moment after the server wrote created_at.
 * Less exact than the server clock (network delay), so it is labelled "เวลาโดยประมาณ".
 */
export function clockFromEvent(createdAtIso: string, receivedAtMs: number): Clock | null {
  const t = Date.parse(createdAtIso);
  if (!Number.isFinite(t)) return null;
  return { offsetMs: t - receivedAtMs, source: "estimate" };
}

/** Milliseconds left to answer (≤ 0 = time is up), or null if there is no deadline. */
export function msLeft(respondBy: string | null, clock: Clock, deviceNowMs: number): number | null {
  if (!respondBy) return null;
  const deadline = Date.parse(respondBy);
  if (!Number.isFinite(deadline)) return null;
  return deadline - (deviceNowMs + clock.offsetMs);
}

/** "2:41", "0:05", "0:00" */
export function fmtCountdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
