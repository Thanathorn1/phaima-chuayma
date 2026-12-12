import { ApiError } from "./api";
import { jobLabel, type Destination, type Dispatch, type DispatchStatus, type EquipmentQty } from "./dispatch";
import type { MyTeam, UnitMock } from "./dispatch-api";
import type { Member } from "./types";

/**
 * Data for /preview/unit (หัวหน้าหน่วย) and /preview/unit/member (ลูกทีม): the same paths and shapes as Aum's API
 * (lib/dispatch-api.ts), answered from memory, so accept / decline / status / complete change what the screen shows.
 * Case ids c1 and c3 match lib/reports-mock.ts, so the reporter's photos show the same as on /preview/command.
 * Seed data only. Never put real personal data in a prototype.
 */
export function createUnitMock(role: "leader" | "member", opts: { taken?: boolean } = {}): { me: Member; handler: UnitMock } {
  const iso = (minAgo: number) => new Date(Date.now() - minAgo * 60_000).toISOString();
  const now = () => new Date().toISOString();
  const me: Member = {
    id: role === "leader" ? "m-lead" : "m-crew", team_id: "u1", role,
    name: role === "leader" ? "หัวหน้าหน่วย (ตัวอย่าง)" : "ลูกทีม (ตัวอย่าง)", phone: null, auth_user_id: null, created_at: iso(60 * 24),
  };
  const equipTotal: Record<string, number> = { boat: 3, life_jacket: 12, stretcher: 2 };
  const team: MyTeam = {
    id: "u1", name: "กู้ภัยเทศบาลเมืองแม่โจ้ (ข้อมูลจำลอง)", people_total: 8, status: "available", lat: 18.905, lng: 99.0,
    equipment: [], base_photo_url: null, base_photo_at: null,
  };
  const destinations: Destination[] = [
    { id: "h1", name: "รพ.นครพิงค์", kind: "hospital", status: "open", status_note: null, lat: 18.84, lng: 98.97 },
    { id: "s1", name: "ศูนย์พักพิง ม.แม่โจ้", kind: "shelter", status: "open", status_note: "รับได้อีก 40 คน", lat: 18.895, lng: 99.012 },
  ];
  const base = (over: Partial<Dispatch>): Dispatch => ({
    id: "", case_id: "", team_id: "u1", status: "offered", self_pick: false, respond_by: null, people: null, equipment: [],
    note: null, status_note: null, decline_reason: null, outcome: null, destination: null, created_at: iso(1), updated_at: iso(1),
    accepted_at: null, en_route_at: null, on_scene_at: null, transporting_at: null, completed_at: null,
    last_lat: null, last_lng: null, last_seen_at: null, case: null, ...over,
  });
  const jobs: Dispatch[] = [
    base({
      id: "d-offer", case_id: "c1", status: "offered", respond_by: new Date(Date.now() + 3 * 60_000).toISOString(),
      note: "กอ.ปภ.: ผู้สูงอายุติดเตียง ใช้เรือ", created_at: iso(0.5), updated_at: iso(0.5),
      case: { id: "c1", code: "เชียงใหม่ · สันทราย · หนองหาร · 017", summary: "น้ำท่วมถึงอก ติดชั้นสอง มีผู้สูงอายุติดเตียง", raw_message: "ช่วยด้วยค่ะ น้ำขึ้นถึงอกแล้ว แม่ติดเตียงอยู่ชั้นสอง ลงมาเองไม่ได้ (ข้อความจำลอง)",
              status: "dispatched", hazard_type: "flood", urgency: 5, lat: 18.8905, lng: 99.0102, address: "หมู่ 3 ต.หนองหาร" },
    }),
    base({
      id: "d-run", case_id: "c3", status: "en_route", people: 3, equipment: [{ item: "boat", qty: 1 }, { item: "life_jacket", qty: 4 }],
      created_at: iso(30), updated_at: iso(4), accepted_at: iso(27), en_route_at: iso(20), last_lat: 18.88, last_lng: 99.01, last_seen_at: iso(0.3),
      case: { id: "c3", code: "เชียงใหม่ · สันทราย · 015", summary: "เด็กติดบนหลังคา", status: "accepted", hazard_type: "flood",
              urgency: 5, lat: 18.865, lng: 99.02, address: null },
      // ?taken=1: we reported a problem and the centre sent another unit. Same shape as production GET /dispatches:
      // only replaced_by_dispatch_id, no unit name (replaced_by), so the preview fails the same way production would
      ...(opts.taken && { status: "problem" as const, status_note: "เรือเสีย", replaced_by: null, replaced_by_dispatch_id: "d-other", replaced_at: iso(1) }),
    }),
  ];

  const OPEN: DispatchStatus[] = ["requested", "offered", "accepted", "en_route", "on_scene", "transporting", "problem"];
  const HOLDS: DispatchStatus[] = ["accepted", "en_route", "on_scene", "transporting", "problem"];
  const fresh = (): MyTeam => ({
    ...team,
    equipment: Object.entries(equipTotal).map(([item, total]) => {
      const in_use = jobs.filter((j) => HOLDS.includes(j.status)).reduce((s, j) => s + (j.equipment.find((e) => e.item === item)?.qty ?? 0), 0);
      return { item, total, in_use, left: total - in_use };
    }),
  });
  const job = (id: string) => {
    const d = jobs.find((j) => j.id === id);
    if (!d) throw new ApiError("NOT_FOUND", "ไม่พบงานนี้", 404);
    return d;
  };
  const leaderOnly = () => {
    if (role !== "leader") throw new ApiError("NOT_LEADER", "เฉพาะหัวหน้าหน่วยทำได้", 403);
  };
  const crew = (d: Dispatch, b: { people?: number; equipment?: EquipmentQty[] }) => {
    d.people = b.people ?? d.people;
    d.equipment = (b.equipment ?? []).filter((e) => e.qty > 0);
  };
  const wait = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 200));
  const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
  const mission = () => (typeof window === "undefined" ? null : `${window.location.origin}/preview/unit/member`);

  const handler: UnitMock = async (method, path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    const [p] = path.split("?");
    const m = /^\/dispatches\/([^/]+)\/([a-z-]+)$/.exec(p);
    if (method === "GET" && p === "/team") return wait(fresh());
    if (method === "GET" && p === "/dispatches") return wait(copy(jobs.filter((j) => OPEN.includes(j.status))));
    if (method === "GET" && p === "/destinations") return wait(copy(destinations));
    if (method === "PATCH" && p === "/team") {
      leaderOnly();
      team.lat = Number(b.lat);
      team.lng = Number(b.lng);
      return wait(fresh());
    }
    if (p.startsWith("/team/base-photo")) throw new ApiError("STORAGE_UNAVAILABLE", "หน้าตัวอย่าง: อัปโหลดรูปไม่ได้", 503);
    if (!m) throw new ApiError("NOT_FOUND", "not found", 404);
    const d = job(m[1]);
    d.updated_at = now();
    switch (m[2]) {
      case "accept":
        leaderOnly();
        if (d.status !== "offered") throw new ApiError("INVALID_STATE", "งานนี้ไม่ได้รอตอบแล้ว", 409);
        crew(d, b as { people?: number; equipment?: EquipmentQty[] });
        d.status = "accepted";
        d.accepted_at = now();
        if (d.case) d.case.status = "accepted";
        return wait({ dispatch: copy(d), role: "lead", label: jobLabel(d.people, d.equipment), mission_token: "preview", mission_url: mission() });
      case "crew":
        leaderOnly();
        crew(d, b as { people?: number; equipment?: EquipmentQty[] });
        return wait({ dispatch: copy(d), label: jobLabel(d.people, d.equipment) });
      case "decline":
        leaderOnly();
        d.status = "declined";
        d.decline_reason = String(b.reason ?? "other");
        return wait(copy(d));
      case "status": {
        const s = String(b.status) as DispatchStatus;
        d.status = s;
        d.status_note = typeof b.note === "string" ? b.note : null;
        if (s === "en_route") d.en_route_at ??= now();
        if (s === "on_scene") d.on_scene_at ??= now();
        if (s === "transporting") d.transporting_at ??= now();
        return wait(copy(d));
      }
      case "complete":
        leaderOnly();
        d.status = "completed";
        d.completed_at = now();
        d.outcome = (b.outcome as Dispatch["outcome"]) ?? "other";
        return wait({ dispatch: copy(d), case: null, case_closed: true });
      case "location":
        return wait({ ok: true, at: now() });
      case "mission-link":
        leaderOnly();
        return wait({ mission_token: "preview", mission_url: mission() });
    }
    throw new ApiError("NOT_FOUND", "not found", 404);
  };
  return { me, handler };
}
