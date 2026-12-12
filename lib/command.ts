import { createClient } from "@/utils/supabase/client";
import { parseSuggestions, type MergeSuggestionRow } from "@/lib/duplicates";

export type { MergeSuggestionRow };

/**
 * Command centre (กอ.ปภ.) screen, spec .kiro/specs/command-center R1 (map), R2 (register a unit), R3 (dispatch).
 * API contract: backend/FRONTEND_GUIDE.md section 8c on feat/aum-nestjs-backend. Dispatch / register need a dispatcher
 * account (role `dispatcher`). overview and /cases answer any staff account, so the screen checks the role itself (myRole).
 * Kept separate from lib/api.ts so it does not touch the team dashboard's files.
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export type Pos = { lat: number; lng: number; at?: string } | null;

export type Capacity = {
  people_total: number | null;
  people_out: number;
  people_left: number | null;
  equipment: { item: string; total: number; in_use: number; left: number }[];
  label: string | null;
};

export type DispatchStatus =
  | "requested" | "offered" | "accepted" | "en_route" | "on_scene" | "transporting" | "problem"
  | "completed" | "declined" | "cancelled";

export type Job = {
  dispatch_id: string;
  case_id: string;
  case_code: string | null;
  status: DispatchStatus;
  self_pick?: boolean;
  label: string | null;
  status_note?: string | null;
  /**
   * Name of the unit the centre moved this job to after a problem (GET /command/overview, migration
   * 20261121200000_problem_replace). The job stays "problem" with this set until that unit presses จบงาน; null again
   * if the new unit declines or the centre cancels its offer.
   */
  replaced_by?: string | null;
  /**
   * Production (migration problem_replace): the dispatch of the unit sent to take over this "problem" job. Production
   * may send only this, without replaced_by (GET /dispatches does, checked 25 Nov), so use movedTo() for both.
   */
  replaced_by_dispatch_id?: string | null;
  respond_by: string | null;
  position: Pos;
};

export type UnitStatus = "available" | "busy" | "offline";

export type Unit = {
  id: string;
  name: string;
  org_name: string | null;
  kind: string | null;
  zone: string | null;
  status: UnitStatus;
  lat: number | null;
  lng: number | null;
  members_active?: number;
  capacity: Capacity | null;
  jobs: Job[];
  /**
   * Photo the unit took of its own base (spec command-center: teams.base_photo_path). NOT IN THE API YET (ask อั้ม):
   * GET /api/command/overview teams[] should add a short-lived signed link + when it was taken. Null = no photo.
   */
  base_photo_url?: string | null;
  base_photo_at?: string | null;
};

export type Overview = {
  center: { id: string; name: string; authority?: string | null; area_name?: string | null; lat?: number | null; lng?: number | null } | null;
  self_accept_allowed?: boolean;
  cases: Record<string, number>;
  problems: number;
  overdue_offers: { dispatch_id: string; case_id: string; team: string; respond_by: string }[];
  teams: Unit[];
};

export type CaseStatus =
  | "pending" | "dispatched" | "accepted" | "on_scene" | "transporting" | "problem" | "in_progress" | "done";

/** Badge for a case no centre's area holds (CommandCase.out_of_area). */
export const OUT_OF_AREA_TH = "นอกพื้นที่ / ยังไม่มีศูนย์รับผิดชอบ";

/** The fields this screen reads from GET /api/cases. */
export type CommandCase = {
  id: string;
  code: string | null;
  status: CaseStatus;
  hazard_type: string;
  urgency: number;
  summary: string | null;
  address: string | null;
  people_count: number | null;
  vulnerable: string[] | null;
  lat: number | null;
  lng: number | null;
  created_at: string;
  declined_at?: string | null;
  declined_reason?: string | null;
  merged_into?: string | null;
  /** the command centre that owns the case (GET /api/cases returns every centre's cases) */
  command_center_id?: string | null;
  /**
   * Spec area-routing R5: no pin, or the pin is in an อำเภอ no centre owns. The case is kept at the fallback centre
   * with this flag and must never be hidden; the dispatcher sees OUT_OF_AREA_TH. Older backends do not send it.
   */
  out_of_area?: boolean | null;
  screening_status?: string | null;
  // GET /api/cases returns the whole row (select *): what the reporter sent, for the pin card (lib/pin-details.ts)
  raw_message?: string | null;
  reporter_type?: "self" | "on_behalf" | null;
  reporter_contact?: string | null;
  credibility?: "high" | "medium" | "needs_review" | null;
};

/** Who is on a case: every unit with an open job on it, its job status, what it took, and whether it is stuck. */
export function caseHelpers(units: Unit[], caseId: string): { name: string; status: string; label: string | null; note: string | null; alert: boolean }[] {
  const out: { name: string; status: string; label: string | null; note: string | null; alert: boolean }[] = [];
  for (const u of units)
    for (const j of u.jobs) {
      if (j.case_id !== caseId || ["completed", "declined", "cancelled"].includes(j.status)) continue;
      const moved = movedTo(units, j);
      out.push({
        name: u.name,
        status: JOB_STATUS_TH[j.status] ?? j.status,
        label: j.label,
        note: moved ? `ย้ายให้ ${moved.name ?? "หน่วยอื่น"} แล้ว` : j.status_note ?? null,
        alert: j.status === "problem" && !moved,
      });
    }
  return out;
}

export type TeamEta = {
  team: { id: string; name: string; capabilities: string[]; status: UnitStatus };
  distance_km: number | null;
  duration_min: number | null;
  distance_source: "road" | "straight";
  straight_km: number;
  capacity: Capacity | null;
  missing: string[];
  no_people_left: boolean;
};

export type NewUnit = {
  name: string;
  org_name?: string;
  kind?: string;
  zone?: string;
  people_total?: number;
  equipment?: { item: string; qty: number }[];
  lat?: number;
  lng?: number;
  leader_name: string;
  leader_phone?: string;
  /** Film 21 Nov: the centre sets the leader's first password → the leader logs in with phone + password at once */
  leader_password?: string;
};

export type Registered = {
  team: { id: string; name: string };
  /** null when the centre set a password: the login already exists */
  join_code: string | null;
  join_expires_at: string | null;
  capacity?: Capacity | null;
  leader_login?: { phone: string } | null;
  /** login could not be made (PHONE_TAKEN, WEAK_PASSWORD, LOGIN_FAILED): the unit exists, use the join code */
  warning?: string;
};

export class CommandError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
  get thai() {
    return COMMAND_ERROR_TH[this.code] ?? this.message;
  }
}

export const COMMAND_ERROR_TH: Record<string, string> = {
  NOT_DISPATCHER: "บัญชีนี้ไม่ใช่เจ้าหน้าที่ กอ.ปภ. ใช้บัญชี dispatcher เท่านั้น",
  ALREADY_DISPATCHED: "เคสนี้มอบให้หน่วยอื่นแล้ว",
  TEAM_OFFLINE: "หน่วยนี้ออฟไลน์อยู่ มอบงานไม่ได้",
  ALREADY_JOINED: "หน่วยนี้อยู่ในเคสนี้แล้ว",
  NO_LOCATION: "เคสนี้ยังไม่มีพิกัด จึงหาหน่วยใกล้สุดไม่ได้",
  INVALID_STATE: "สถานะเปลี่ยนไปแล้ว (มีคนตัดสินไปแล้ว หรือเคสใหม่มีหน่วยรับแล้ว / ปิดไปแล้ว) ลองรีเฟรช",
  NOT_LEADER: "บัญชีนี้ไม่มีสิทธิ์ตัดสินเคสซ้ำ",
  PHONE_TAKEN: "เบอร์นี้มีบัญชีอยู่แล้ว จึงไม่ได้สร้างบัญชีใหม่ ใช้รหัสเข้าร่วมด้านล่างแทน หรือหัวหน้าล็อกอินด้วยบัญชีเดิม",
  WEAK_PASSWORD: "รหัสผ่านง่ายเกินไป จึงไม่ได้สร้างบัญชี ใช้รหัสเข้าร่วมด้านล่างแทน",
  LOGIN_FAILED: "สร้างบัญชีหัวหน้าไม่สำเร็จ ใช้รหัสเข้าร่วมด้านล่างแทน",
  VALIDATION: "ข้อมูลไม่ครบหรือไม่ถูกต้อง",
  UNAUTHORIZED: "หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่",
  RATE_LIMITED: "เรียกถี่เกินไป รอสักครู่",
  NOT_FOUND: "ไม่พบข้อมูลนี้แล้ว ลองรีเฟรช",
  NOT_STAFF: "บัญชีนี้ยังไม่ได้ผูกกับหน่วยหรือศูนย์",
  MEMBER_INACTIVE: "บัญชีนี้ถูกปิดใช้งาน",
  INTERNAL: "ระบบขัดข้อง ลองใหม่อีกครั้ง",
  ERROR: "เกิดข้อผิดพลาด ลองใหม่อีกครั้ง",
  NETWORK: "ส่งไม่สำเร็จ ตรวจสอบสัญญาณแล้วลองอีกครั้ง",
};

async function request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const {
    data: { session },
  } = await createClient().auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token ?? ""}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new CommandError("NETWORK", "network error", 0);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = json.code ?? (res.status === 401 ? "UNAUTHORIZED" : "ERROR");
    throw new CommandError(code, json.error ?? "เกิดข้อผิดพลาด", res.status);
  }
  return json as T;
}

/** What the screen needs. The real one calls the API; /preview/command plugs in a mock with the same shape. */
export type CommandSource = {
  /** role of the signed-in member ("dispatcher" | "leader" | "member"), null when the account has no member row */
  myRole: () => Promise<string | null>;
  overview: () => Promise<Overview>;
  cases: () => Promise<CommandCase[]>;
  teamsEta: (caseId: string) => Promise<{ needs: string[]; teams: TeamEta[] }>;
  dispatch: (caseId: string, teamId: string, note?: string) => Promise<unknown>;
  cancel: (dispatchId: string, reason?: string) => Promise<unknown>;
  /** a unit reported a problem: give the case to another unit (the problem unit is told to finish / cancel its own job) */
  reassign: (dispatchId: string, caseId: string, teamId: string) => Promise<unknown>;
  register: (u: NewUnit) => Promise<Registered>;
  /** pending "maybe the same incident" pairs (GET /merge-suggestions). Deciding is leader-only in the API today. */
  duplicates: () => Promise<MergeSuggestionRow[]>;
  /** merge case_b into case_a (dispatcher allowed since migration 20261120000100) / say they are different incidents */
  confirmMerge: (suggestionId: string) => Promise<unknown>;
  rejectMerge: (suggestionId: string) => Promise<unknown>;
  /** the signed-in dispatcher pins where their own centre is (DB set_my_center_location); absent on the mock preview */
  setCenterLocation?: (lat: number, lng: number) => Promise<unknown>;
};

/** command_centers.id of the signed-in member (own members row), null when unknown */
async function myCenterId(): Promise<string | null> {
  const sb = createClient();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return null;
  const { data } = await sb.from("members").select("command_center_id").eq("auth_user_id", auth.user.id).maybeSingle<{ command_center_id: string | null }>();
  return data?.command_center_id ?? null;
}

export const commandApi: CommandSource = {
  myRole: async () => {
    const sb = createClient();
    const { data: auth } = await sb.auth.getUser();
    if (!auth.user) return null;
    const { data } = await sb.from("members").select("role").eq("auth_user_id", auth.user.id).maybeSingle<{ role: string }>();
    return data?.role ?? null;
  },
  overview: () => request<Overview>("GET", "/command/overview"),
  setCenterLocation: async (lat, lng) => {
    const { data, error } = await createClient().rpc("set_my_center_location", { p_lat: lat, p_lng: lng });
    if (error) throw new Error(error.message);
    return data;
  },
  cases: async () => {
    // GET /api/cases does not filter by centre yet (backend fix pending), so keep only this centre's cases here:
    // a centre sees its own area, and the map opens on it instead of the whole country.
    const [all, center] = await Promise.all([request<CommandCase[]>("GET", "/cases"), myCenterId()]);
    return (Array.isArray(all) ? all : []).filter(
      (c) => c.status !== "done" && !c.merged_into && (!center || !c.command_center_id || c.command_center_id === center),
    );
  },
  // The backend keeps only the 6 nearest units. Ask for the 6 nearest *available* first so offline/busy units cannot push
  // every unit that can go off the list, then add busy ones (not offline) for context.
  teamsEta: async (id) => {
    type R = { needs: string[]; teams: TeamEta[] };
    const [avail, all] = await Promise.all([
      request<R>("GET", `/cases/${id}/teams-eta`),
      request<R>("GET", `/cases/${id}/teams-eta?available_only=false`).catch(() => ({ needs: [], teams: [] }) as R),
    ]);
    const seen = new Set(avail.teams.map((t) => t.team.id));
    const busy = all.teams.filter((t) => !seen.has(t.team.id) && t.team.status === "busy");
    return { needs: avail.needs, teams: [...avail.teams, ...busy] };
  },
  dispatch: (id, team_id, note) => request("POST", `/cases/${id}/dispatch`, note ? { team_id, note } : { team_id }),
  cancel: (id, reason) => request("POST", `/dispatches/${id}/cancel`, reason ? { reason } : {}),
  // dispatching a case that has a problem job marks that job as taken over (SQL dispatch_case, migration
  // problem_replace: column replaced_by_dispatch_id). POST /dispatches/:id/reassign is not deployed (404).
  reassign: (_dispatchId, caseId, team_id) => request("POST", `/cases/${caseId}/dispatch`, { team_id, note: "ทำแทนหน่วยที่ขัดข้อง" }),
  register: (u) => request<Registered>("POST", "/command/teams", u),
  duplicates: async () => parseSuggestions(await request<unknown>("GET", "/merge-suggestions?status=pending")),
  confirmMerge: (id) => request("POST", `/merge-suggestions/${id}/confirm`),
  rejectMerge: (id) => request("POST", `/merge-suggestions/${id}/reject`),
};

/**
 * A "problem" job the centre has already moved to another unit: { name } of that unit (null when the backend sent only
 * replaced_by_dispatch_id and that dispatch is not in the overview). Not moved: null.
 */
export function movedTo(units: Unit[], j: Job): { name: string | null } | null {
  if (j.status !== "problem") return null;
  const name = j.replaced_by?.trim();
  if (name) return { name };
  if (!j.replaced_by_dispatch_id) return null;
  const by = units.find((u) => u.jobs.some((x) => x.dispatch_id === j.replaced_by_dispatch_id));
  return { name: by?.name ?? null };
}

/** Jobs in trouble that the centre has not handed to another unit yet: these raise the alarm. */
export const troubleJobs = (units: Unit[]) =>
  units.flatMap((u) => u.jobs.filter((j) => j.status === "problem" && !movedTo(units, j)).map((j) => ({ u, j })));
// ─── labels ──────────────────────────────────────────────

export const CASE_STATUS_TH: Record<CaseStatus, string> = {
  pending: "รอหน่วย",
  dispatched: "ส่งหน่วยแล้ว รอยืนยัน",
  accepted: "หน่วยรับแล้ว",
  in_progress: "กำลังช่วยเหลือ",
  on_scene: "ถึงแล้ว",
  transporting: "กำลังนำส่ง",
  problem: "ขัดข้อง",
  done: "ปิดแล้ว",
};

export const JOB_STATUS_TH: Record<DispatchStatus, string> = {
  requested: "ขอรับเอง รออนุมัติ",
  offered: "รอหน่วยยืนยัน",
  accepted: "รับงานแล้ว",
  en_route: "กำลังเดินทาง",
  on_scene: "ถึงที่เกิดเหตุ",
  transporting: "กำลังนำส่ง",
  problem: "ขัดข้อง",
  completed: "เสร็จแล้ว",
  declined: "ปฏิเสธ",
  cancelled: "ยกเลิก",
};

export const UNIT_STATUS_TH: Record<UnitStatus, string> = { available: "พร้อม", busy: "ออกงาน", offline: "ออฟไลน์" };

/** `item` ids from FRONTEND_GUIDE 8c, in the order the registration form offers them. */
export const EQUIPMENT_TH: Record<string, string> = {
  boat: "เรือ",
  vehicle: "รถ",
  "4x4": "รถ 4x4",
  life_jacket: "เสื้อชูชีพ",
  stretcher: "เปล",
  pump: "เครื่องสูบน้ำ",
  ambulance: "รถพยาบาล",
  oxygen: "ออกซิเจน",
  usar: "ชุด USAR",
  other: "อื่น ๆ",
};
export const equipTh = (k: string) => EQUIPMENT_TH[k] ?? k;

export const UNIT_KIND_TH: Record<string, string> = {
  rescue: "กู้ภัย",
  medical: "การแพทย์",
  usar: "USAR",
  fire: "ดับเพลิง",
  boat: "ทางน้ำ",
  other: "อื่น ๆ",
};

// ─── pure helpers (no DOM) ───────────────────────────────

/** Statuses where the case still needs the centre to send a unit. */
export const NEEDS_UNIT: CaseStatus[] = ["pending"];

/** Cases for the queue: waiting for a unit first, then by urgency (high first), then oldest first. */
export function sortQueue(cases: CommandCase[]): CommandCase[] {
  const waiting = (c: CommandCase) => (NEEDS_UNIT.includes(c.status) ? 0 : 1);
  return [...cases].sort(
    (a, b) => waiting(a) - waiting(b) || b.urgency - a.urgency || Date.parse(a.created_at) - Date.parse(b.created_at),
  );
}

/** "3.4 กม. · 12 นาที" (+ "(เส้นตรง)" when road routing was not available). */
export function etaText(e: Pick<TeamEta, "distance_km" | "duration_min" | "distance_source" | "straight_km">): string {
  const km = e.distance_km ?? e.straight_km;
  if (km === null || km === undefined || !Number.isFinite(km)) return "";
  const dist = km < 1 ? `${Math.round(km * 1000)} ม.` : `${km.toFixed(1)} กม.`;
  const min = e.duration_min;
  const t = typeof min === "number" && Number.isFinite(min) ? ` · ${Math.max(1, Math.round(min))} นาที` : "";
  return `${dist}${t}${e.distance_source === "straight" ? " (เส้นตรง)" : ""}`;
}

/** Seconds left to answer an offer (negative = late). null when there is no deadline. */
export function secondsLeft(respondBy: string | null | undefined, now: number): number | null {
  const t = Date.parse(respondBy ?? "");
  return Number.isFinite(t) ? Math.round((t - now) / 1000) : null;
}

export function countdownText(sec: number | null): string {
  if (sec === null) return "";
  if (sec < 0) return `เลยเวลา ${Math.ceil(-sec / 60)} นาที`;
  return `เหลือ ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** GPS older than 2 minutes = grey marker (spec R4.3). */
export const STALE_MS = 2 * 60 * 1000;
export function isStale(p: Pos, now: number): boolean {
  const t = Date.parse(p?.at ?? "");
  return !Number.isFinite(t) || now - t > STALE_MS;
}

/** Validates the registration form; returns Thai errors keyed by field, or the request body. */
export function buildNewUnit(f: {
  name: string; org_name: string; kind: string; zone: string; people_total: string;
  equipment: { item: string; qty: string }[]; lat: number | null; lng: number | null;
  leader_name: string; leader_phone: string; leader_password?: string;
}): { ok: true; body: NewUnit } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const name = f.name.trim();
  const leader = f.leader_name.trim();
  if (!name) errors.name = "ใส่ชื่อหน่วย";
  if (!leader) errors.leader_name = "ใส่ชื่อหัวหน้าหน่วย";
  // base is optional (Film 20 Nov): the leader sets it from /unit when the unit is on standby

  const people = f.people_total.trim() === "" ? undefined : Number(f.people_total);
  if (people !== undefined && (!Number.isInteger(people) || people < 0 || people > 1000)) errors.people_total = "จำนวนคน 0–1000";
  const phone = f.leader_phone.replace(/[\s-]/g, "");
  // the leader signs up at /join with this phone number (no email), so it is required
  if (!phone) errors.leader_phone = "ใส่เบอร์หัวหน้า (ใช้สมัครเข้าระบบ)";
  else if (!/^\d{9,10}$/.test(phone)) errors.leader_phone = "เบอร์ 9–10 หลัก";
  const pw = f.leader_password ?? "";
  if (pw && (pw.length < 8 || pw.length > 72)) errors.leader_password = "รหัสผ่าน 8–72 ตัว";
  const equipment: { item: string; qty: number }[] = [];
  f.equipment.forEach((e, i) => {
    if (!e.qty.trim()) return; // untouched row (the form starts with "เรือ" and no count)
    const q = Number(e.qty);
    if (!e.item) errors[`equipment.${i}`] = "เลือกอุปกรณ์";
    else if (!Number.isInteger(q) || q < 1 || q > 1000) errors[`equipment.${i}`] = "จำนวน 1–1000";
    else {
      const same = equipment.find((x) => x.item === e.item);
      if (same) same.qty += q;
      else equipment.push({ item: e.item, qty: q });
    }
  });
  if (Object.keys(errors).length) return { ok: false, errors };
  const body: NewUnit = { name, leader_name: leader };
  if (f.org_name.trim()) body.org_name = f.org_name.trim();
  if (f.kind) body.kind = f.kind;
  if (f.zone.trim()) body.zone = f.zone.trim();
  if (people !== undefined) body.people_total = people;
  if (equipment.length) body.equipment = equipment;
  if (f.lat !== null && f.lng !== null) {
    body.lat = Math.round(f.lat * 1e6) / 1e6;
    body.lng = Math.round(f.lng * 1e6) / 1e6;
  }
  if (phone) body.leader_phone = phone;
  if (pw) body.leader_password = pw;
  return { ok: true, body };
}

/**
 * What the queue shows for a case. Some older cases have the classifier's English debug text as summary
 * ("urgency 4 (ภัย: ...; child, elderly)"): show a Thai title built from the fields instead.
 */
export function caseTitle(c: Pick<CommandCase, "summary" | "code" | "hazard_type" | "people_count" | "vulnerable">, hazardTh: (h: string) => string, vulnTh: (v: string) => string): string {
  const s = (c.summary ?? "").trim();
  // classifier debug text anywhere in it ("… urgency 4 (…) · keyword"), or snake_case ids = not for people
  if (s && !/urgency\s*\d/i.test(s) && !/\b(keyword|gemini|bedrock)\b/i.test(s) && !/[a-z]{3,}_[a-z]/i.test(s)) return s;
  const parts = [hazardTh(c.hazard_type), ...(c.vulnerable ?? []).map(vulnTh)];
  if (c.people_count) parts.push(`${c.people_count} คน`);
  return parts.filter(Boolean).join(" · ") || c.code || "เคส";
}
