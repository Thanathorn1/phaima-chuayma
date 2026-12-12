import { CommandError, type CommandCase, type CommandSource, type NewUnit, type Overview, type TeamEta, type Unit } from "./command";
import { mockPhoto } from "./reports-mock";

/**
 * Dev-only data for /preview/command, same shapes as GET /api/command/overview, /cases and /cases/:id/teams-eta.
 * State lives in memory, so dispatch / cancel / register change what the screen shows (no server, no login).
 */
/** ?center=sp / ?center=bp on the preview: a province centre / an อำเภอ centre elsewhere, to see where the map opens. Default: Chiang Mai. */
const MOCK_CENTERS: Record<string, NonNullable<Overview["center"]>> = {
  cm: { id: "cc1", name: "กอ.ปภ. จังหวัดเชียงใหม่ (ข้อมูลจำลอง)" },
  sp: { id: "cc-sp", name: "กอ.ปภ. อ.เมืองสุพรรณบุรี (ข้อมูลจำลอง)", area_name: "จ.สุพรรณบุรี" },
  bp: { id: "cc-bp", name: "กอ.ปภ. อ.บางปลาม้า (ข้อมูลจำลอง)", area_name: "อ.บางปลาม้า จ.สุพรรณบุรี", lat: 14.3357, lng: 100.2437 },
};
export function createMockSource(opts: { problem?: boolean; problemAfterMs?: number; center?: string } = {}): CommandSource {
  const iso = (minAgo: number) => new Date(Date.now() - minAgo * 60_000).toISOString();
  const inMin = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

  const units: Unit[] = [
    { id: "u1", name: "กู้ภัยเทศบาลเมืองแม่โจ้", org_name: "อ.สันทราย", kind: "rescue", zone: "สันทราย", status: "available", lat: 18.905, lng: 99.0, base_photo_url: mockPhoto("ฐาน: ลานจอดรถเทศบาลแม่โจ้", "#0b5d53", "#06342e"), base_photo_at: inMin(-90),
      capacity: { people_total: 8, people_out: 0, people_left: 8, equipment: [{ item: "boat", total: 3, in_use: 0, left: 3 }], label: "เหลือ 8/8 คน · เรือ 3/3" }, jobs: [] },
    { id: "u2", name: "กู้ภัยสันทราย", org_name: "อ.สันทราย", kind: "rescue", zone: "สันทราย", status: "busy", lat: 18.86, lng: 99.04,
      capacity: { people_total: 10, people_out: 4, people_left: 6, equipment: [{ item: "boat", total: 2, in_use: 1, left: 1 }], label: "เหลือ 6/10 คน · เรือ 1/2" },
      jobs: [{ dispatch_id: "d1", case_id: "c3", case_code: "เชียงใหม่ · สันทราย · 015", status: "en_route", label: "ไป 4 คน · เรือ 1", respond_by: null,
        position: { lat: 18.875, lng: 99.03, at: iso(0.3) } }] },
    { id: "u3", name: "มูลนิธิสว่างแม่ริม", org_name: "อ.แม่ริม", kind: "rescue", zone: "แม่ริม", status: "available", lat: 18.92, lng: 98.94, base_photo_url: mockPhoto("ฐาน: หน้าวัดแม่ริม", "#5c4a2b", "#33281a"), base_photo_at: inMin(-300),
      capacity: { people_total: 6, people_out: 0, people_left: 6, equipment: [{ item: "vehicle", total: 2, in_use: 0, left: 2 }], label: "เหลือ 6/6 คน · รถ 2/2" }, jobs: [] },
    { id: "u4", name: "หน่วยแพทย์ รพ.นครพิงค์", org_name: "รพ.นครพิงค์", kind: "medical", zone: null, status: "offline", lat: 18.84, lng: 98.97,
      capacity: { people_total: 4, people_out: 0, people_left: 4, equipment: [{ item: "ambulance", total: 1, in_use: 0, left: 1 }], label: "เหลือ 4/4 คน · รถพยาบาล 1/1" }, jobs: [] },
    { id: "u5", name: "กู้ภัยดอยสะเก็ด", org_name: "อ.ดอยสะเก็ด", kind: "boat", zone: null, status: "busy", lat: 18.87, lng: 99.13,
      capacity: { people_total: 5, people_out: 2, people_left: 3, equipment: [{ item: "boat", total: 1, in_use: 1, left: 0 }], label: "เหลือ 3/5 คน · เรือ 0/1" },
      jobs: [{ dispatch_id: "d2", case_id: "c4", case_code: "เชียงใหม่ · ดอยสะเก็ด · 004", status: "offered", label: null, respond_by: inMin(-1.5), position: null }] },
  ];

  const cases: CommandCase[] = [
    { id: "c1", code: "เชียงใหม่ · สันทราย · หนองหาร · 017", status: "pending", hazard_type: "flood", urgency: 5,
      summary: "น้ำท่วมถึงอก ติดชั้นสอง มีผู้สูงอายุติดเตียง", address: "หมู่ 3 ต.หนองหาร", people_count: 4, vulnerable: ["bedridden", "child"],
      lat: 18.8905, lng: 99.0102, created_at: iso(12),
      // made-up text for the preview pin card (no real person or number)
      raw_message: "ช่วยด้วยค่ะ น้ำขึ้นถึงอกแล้ว ยายติดเตียงอยู่ชั้นสอง มีเด็กเล็ก 1 คน บ้านสีเขียวหลังศาลา (ข้อมูลจำลอง)",
      reporter_type: "on_behalf", reporter_contact: "080-000-0000", credibility: "medium" },
    { id: "c2", code: "เชียงใหม่ · เมือง · ป่าตัน · 021", status: "pending", hazard_type: "flood", urgency: 4,
      summary: "น้ำเข้าบ้าน ต้องการอาหารและน้ำดื่ม", address: "ซ.ป่าตัน 3", people_count: 3, vulnerable: [],
      lat: 18.81, lng: 98.99, created_at: iso(25), declined_at: iso(4), declined_reason: "ไม่มีเรือ" },
    { id: "c3", code: "เชียงใหม่ · สันทราย · 015", status: "accepted", hazard_type: "flood", urgency: 5, summary: "เด็กติดบนหลังคา", address: null,
      people_count: 2, vulnerable: ["child"], lat: 18.865, lng: 99.02, created_at: iso(40),
      raw_message: "เด็ก 2 คนติดบนหลังคา น้ำยังขึ้นเรื่อย ๆ (ข้อมูลจำลอง)", reporter_type: "self", credibility: "high" },
    { id: "c4", code: "เชียงใหม่ · ดอยสะเก็ด · 004", status: "dispatched", hazard_type: "landslide", urgency: 3, summary: "ดินสไลด์ปิดทาง",
      address: null, people_count: 1, vulnerable: [], lat: 18.88, lng: 99.15, created_at: iso(8),
      // pin in an อำเภอ no centre owns: kept here at the fallback centre with the flag (spec area-routing R5)
      out_of_area: true },
    { id: "c5", code: "เชียงใหม่ · เมือง · 030", status: "pending", hazard_type: "other", urgency: 3, summary: "ขอความช่วยเหลือทั่วไป",
      address: null, people_count: null, vulnerable: [], lat: null, lng: null, created_at: iso(3) },
  ];

  // ?problem=1 on the preview: the unit on c3 has already reported a problem
  const trip = () => {
    const j = units[1].jobs[0];
    if (!j) return;
    j.status = "problem";
    j.status_note = "เรือเสีย";
    cases[2].status = "problem";
  };
  if (opts.problem) trip();
  else if (opts.problemAfterMs) setTimeout(trip, opts.problemAfterMs); // ?problem=late: tests the sound of a new problem
  const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
    const r = Math.PI / 180;
    const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
    const y = (b.lat - a.lat) * r;
    return Math.sqrt(x * x + y * y) * 6371;
  };
  const wait = <T,>(v: T) => new Promise<T>((r) => setTimeout(() => r(v), 250));
  let n = 100;
  const dupGone = new Set<string>();

  const overview = (): Overview => {
    const count: Record<string, number> = {};
    for (const c of cases) count[c.status] = (count[c.status] ?? 0) + 1;
    const overdue = units.flatMap((u) => u.jobs.filter((j) => j.status === "offered" && j.respond_by && Date.parse(j.respond_by) < Date.now())
      .map((j) => ({ dispatch_id: j.dispatch_id, case_id: j.case_id, team: u.name, respond_by: j.respond_by! })));
    return {
      center: MOCK_CENTERS[opts.center ?? "cm"] ?? MOCK_CENTERS.cm,
      cases: count,
      problems: units.reduce((s, u) => s + u.jobs.filter((j) => j.status === "problem").length, 0),
      overdue_offers: overdue,
      teams: units.map((u) => ({ ...u, jobs: [...u.jobs] })),
    };
  };

  return {
    myRole: () => wait("dispatcher"),
    overview: () => wait(overview()),
    cases: () => wait(cases.map((c) => ({ ...c }))),
    teamsEta: async (id) => {
      const c = cases.find((x) => x.id === id);
      if (!c) throw new CommandError("NOT_FOUND", "case not found", 404);
      if (c.lat === null || c.lng === null) throw new CommandError("NO_LOCATION", "no location", 409);
      const needs = c.hazard_type === "flood" ? ["boat"] : [];
      const teams: TeamEta[] = units
        .filter((u) => u.lat !== null && u.lng !== null && !u.jobs.some((j) => j.case_id === id))
        .map((u) => {
          const s = km({ lat: u.lat!, lng: u.lng! }, { lat: c.lat!, lng: c.lng! });
          const road = Math.round(s * 1.3 * 10) / 10;
          return {
            team: { id: u.id, name: u.name, capabilities: u.capacity?.equipment.map((e) => e.item) ?? [], status: u.status },
            distance_km: u.id === "u3" ? null : road,
            duration_min: u.id === "u3" ? null : Math.round((road / 35) * 60),
            distance_source: u.id === "u3" ? ("straight" as const) : ("road" as const),
            straight_km: Math.round(s * 10) / 10,
            capacity: u.capacity,
            missing: needs.filter((nd) => !(u.capacity?.equipment ?? []).some((e) => e.item === nd && e.left > 0)),
            no_people_left: u.capacity?.people_left === 0,
          };
        })
        // same as commandApi.teamsEta: nearest available units first, then busy ones; offline units are not offered
        .filter((t) => t.team.status !== "offline")
        .sort((a, b) => Number(a.team.status !== "available") - Number(b.team.status !== "available")
          || (a.duration_min ?? a.straight_km * 2) - (b.duration_min ?? b.straight_km * 2));
      return wait({ needs, teams });
    },
    dispatch: async (id, teamId) => {
      const c = cases.find((x) => x.id === id);
      const u = units.find((x) => x.id === teamId);
      if (!c || !u) throw new CommandError("NOT_FOUND", "not found", 404);
      if (c.status !== "pending") throw new CommandError("ALREADY_DISPATCHED", "already dispatched", 409);
      if (u.status === "offline") throw new CommandError("TEAM_OFFLINE", "offline", 409);
      c.status = "dispatched";
      c.declined_at = null;
      u.jobs.push({ dispatch_id: `d${++n}`, case_id: id, case_code: c.code, status: "offered", label: null, respond_by: inMin(3), position: null });
      return wait({ ok: true });
    },
    cancel: async (dispatchId) => {
      for (const u of units) {
        const j = u.jobs.find((x) => x.dispatch_id === dispatchId);
        if (!j) continue;
        u.jobs = u.jobs.filter((x) => x !== j);
        const c = cases.find((x) => x.id === j.case_id);
        // a handed-over job: another unit already has the case
        const other = units.some((x) => x.jobs.some((y) => y.case_id === j.case_id));
        if (c) c.status = other ? "dispatched" : "pending";
        return wait({ ok: true });
      }
      throw new CommandError("NOT_FOUND", "not found", 404);
    },
    reassign: async (dispatchId, caseId, teamId) => {
      const old = units.flatMap((u) => u.jobs.map((j) => ({ u, j }))).find((x) => x.j.dispatch_id === dispatchId);
      const c = cases.find((x) => x.id === caseId);
      const u = units.find((x) => x.id === teamId);
      if (!old || !c || !u) throw new CommandError("NOT_FOUND", "not found", 404);
      if (u.status === "offline") throw new CommandError("TEAM_OFFLINE", "offline", 409);
      // like production: only the new dispatch's id, no unit name (movedTo() finds the name in the overview)
      const id = `d${++n}`;
      old.j.replaced_by_dispatch_id = id;
      u.jobs.push({ dispatch_id: id, case_id: caseId, case_code: c.code, status: "offered", label: null, respond_by: inMin(3), position: null });
      return wait({ ok: true });
    },
    confirmMerge: async (id) => { dupGone.add(id); const b = cases.findIndex((c) => c.id === "c2"); if (b >= 0) cases.splice(b, 1); return wait({ ok: true }); },
    rejectMerge: async (id) => { dupGone.add(id); return wait({ ok: true }); },
    duplicates: () => wait(dupGone.has("m1") ? [] : [{
      id: "m1", case_a_id: "c1", case_b_id: "c2", distance_m: 820, time_diff_min: 13, match_reasons: ["near", "similar_text"],
      status: "pending" as const, created_at: iso(10),
      case_a: { id: "c1", summary: cases[0].summary, raw_message: null, address: cases[0].address, lat: cases[0].lat, lng: cases[0].lng, created_at: cases[0].created_at, urgency: 5, people_count: 4, reporter_contact: null },
      case_b: { id: "c2", summary: cases[1].summary, raw_message: null, address: cases[1].address, lat: cases[1].lat, lng: cases[1].lng, created_at: cases[1].created_at, urgency: 4, people_count: 3, reporter_contact: null },
    }]),
    register: async (b: NewUnit) => {
      const id = `u${++n}`;
      const eq = (b.equipment ?? []).map((e) => ({ item: e.item, total: e.qty, in_use: 0, left: e.qty }));
      units.push({ id, name: b.name, org_name: b.org_name ?? null, kind: b.kind ?? "rescue", zone: b.zone ?? null, status: "offline",
        lat: b.lat ?? null, lng: b.lng ?? null, jobs: [],
        capacity: { people_total: b.people_total ?? null, people_out: 0, people_left: b.people_total ?? null, equipment: eq,
          label: b.people_total ? `เหลือ ${b.people_total}/${b.people_total} คน` : null } });
      if (b.leader_password && b.leader_phone) return wait({ team: { id, name: b.name }, join_code: null, join_expires_at: null, leader_login: { phone: b.leader_phone } });
      return wait({ team: { id, name: b.name }, join_code: String(100000 + (n * 7919) % 900000), join_expires_at: inMin(60 * 24) });
    },
  };
}
