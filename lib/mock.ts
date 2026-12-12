import type { Case, Member, Team } from "./types";
import type { CaseFull, Me } from "./use-dashboard";

/** Mock data that mirrors docs/design/dashboard-mock.html. Used only by /preview in development. */
/**
 * variant:
 *  - "accepted": case c1 was just accepted by team 3 (Figma 05)
 *  - "support":  team 4 joined case c6 as support and has not finished (Figma 07 warning)
 */
export function buildMock(now = Date.now(), as: "leader" | "member" = "leader", variant?: "accepted" | "support") {
  const ago = (min: number) => new Date(now - min * 60000).toISOString();
  const t = (id: string, name: string, lat: number, lng: number, caps: string[]): Team => ({
    id, name, zone: "เชียงใหม่", capabilities: caps, status: "available", lat, lng, phone: null, created_at: ago(9999),
  });
  const team3 = t("t3", "ทีม 3 กู้ภัยสารภี", 18.698, 98.997, ["boat", "stretcher"]);
  const team4 = t("t4", "ทีม 4 USAR", 18.83, 98.95, ["usar", "heavy_equipment", "stretcher"]);
  const team5 = t("t5", "ทีม 5 อาสาสันทราย", 18.85, 99.04, ["4x4", "boat"]);
  const team6 = t("t6", "ทีม 6 มูลนิธิหางดง", 18.68, 98.91, ["boat", "ambulance", "oxygen"]);
  team3.status = "busy";
  team3.phone = "053-123-456";
  team4.status = "busy";
  team6.status = "offline";

  const m = (id: string, team: Team, name: string, role: "leader" | "member", auth: string | null): Member => ({
    id, team_id: team.id, name, phone: null, role, auth_user_id: auth, created_at: ago(9999),
  });
  const leader3 = m("m3l", team3, "หัวหน้าทีม 3", "leader", "u1");
  const member3 = m("m3m", team3, "สมาชิกทีม 3", "member", "u2");
  const leader4 = m("m4l", team4, "หัวหน้าทีม 4", "leader", "u3");
  const member3b = { ...m("m3b", team3, "สมชาย ใจดี", "member", "u4"), phone: "089-111-2222" };

  const base = (o: Partial<Case> & Pick<Case, "id" | "urgency" | "summary">): Case => ({
    created_at: ago(10), updated_at: ago(1), hazard_type: "flood", status: "pending", urgency_score: null,
    score_breakdown: null, score_explanation: null, lat: null, lng: null, address: null, people_count: null,
    vulnerable: [], reporter_type: "self", reporter_contact: null, reporter_line_uid: "Uxxxx", credibility: "medium",
    lead_team_id: null, needs_backup: false, backup_reason: null, raw_message: null, closed_at: null,
    beacon_user_id: null, beacon_status: null, beacon_battery: null, beacon_last_seen_at: null, ...o,
  });
  const full = (c: Case, extra: Partial<CaseFull> = {}): CaseFull => ({ ...c, case_units: [], case_updates: [], case_assignments: [], ...extra });

  const cases: CaseFull[] = [
    full(base({
      id: "c1", urgency: 5, summary: "ติดอยู่บนหลังคา น้ำท่วมถึงชั้นสอง มีเด็ก 2 คน", created_at: ago(42), lat: 18.7165, lng: 98.9915,
      address: "บ้านแม่เหียะ ต.แม่เหียะ", people_count: 4, vulnerable: ["child"], reporter_contact: "081-234-5678",
      raw_message: "ช่วยด้วยค่ะ ติดอยู่บนหลังคาบ้าน น้ำขึ้นมาถึงชั้นสองแล้ว มีลูก 2 คน อายุ 4 กับ 7 ขวบ บ้านสีฟ้าหลังวัดแม่เหียะ",
    })),
    full(base({
      id: "c2", urgency: 5, summary: "สัญญาณ SOS: ติดอยู่ ออกเองไม่ได้", created_at: ago(18), lat: 18.7985, lng: 98.9425,
      hazard_type: "other", people_count: 1, credibility: "needs_review", reporter_line_uid: null,
      beacon_user_id: "a1b2c3d4", beacon_status: 3, beacon_battery: 38, beacon_last_seen_at: ago(2),
    })),
    full(base({
      id: "c3", urgency: 4, summary: "ยายติดเตียงชั้นล่าง น้ำถึงเข่า กำลังขึ้น", created_at: ago(25), lat: 18.7, lng: 99.03,
      address: "ชุมชนป่าแพ่ง ต.ป่าแดด", people_count: 2, vulnerable: ["bedridden"],
    })),
    full(base({
      id: "c7", urgency: 4, hazard_type: "earthquake", summary: "อาคารร้าว คนติดชั้น 3 ยังได้ยินเสียง", created_at: ago(12),
      lat: 18.79, lng: 98.98, address: "ถ.นิมมานเหมินท์ ซ.7 อ.เมือง", people_count: 2,
      raw_message: "แผ่นดินไหว ตึกร้าว มีคนติดอยู่ชั้น 3 ได้ยินเสียงตอบ",
    })),    full(base({
      id: "c4", urgency: 3, summary: "น้ำเข้าบ้าน ทุกคนปลอดภัย ขอย้ายของ", created_at: ago(9 + 60 * 31), lat: 18.73, lng: 98.96,
      address: "หมู่บ้านลานนา ต.หนองหอย", people_count: 3,
    })),
    full(
      base({
        id: "c5", urgency: 5, status: "in_progress", summary: "น้ำล้อมบ้าน ผู้สูงอายุ 3 คน ออกเองไม่ได้", created_at: ago(55),
        lat: 18.76, lng: 98.99, address: "ซ.วัดอุโมงค์ ต.สุเทพ", people_count: 3, vulnerable: ["elderly"],
        lead_team_id: team4.id, needs_backup: true, backup_reason: "ต้องการ: เรือเพิ่ม · น้ำไหลแรง",
      }),
      { case_units: [{ id: "u5", case_id: "c5", team_id: team4.id, role: "lead", joined_by: leader4.id, assigned_at: ago(40), arrived_at: ago(30), completed_at: null, team: team4 }] },
    ),
    full(
      base({
        id: "c6", urgency: 5, status: "in_progress", summary: "ติดอยู่บนหลังคา น้ำท่วมถึงชั้นสอง มีเด็ก 2 คน", created_at: ago(70),
        lat: 18.7, lng: 99.0, address: "บ้านสีฟ้าหลังวัดแม่เหียะ", people_count: 4, vulnerable: ["child"], lead_team_id: team3.id,
        raw_message: "ช่วยด้วยค่ะ ติดอยู่บนหลังคาบ้าน",
      }),
      {
        case_units: [{ id: "u6", case_id: "c6", team_id: team3.id, role: "lead", joined_by: leader3.id, assigned_at: ago(60), arrived_at: ago(52), completed_at: null, team: team3 }],
        case_assignments: [{ id: "a6", case_id: "c6", member_id: member3.id, team_id: team3.id, assigned_by: leader3.id, assigned_at: ago(58), member: { name: member3.name } }],
        case_updates: [
          { id: "n3", case_id: "c6", member_id: member3.id, team_id: team3.id, note: "น้ำไหลแรง เรือลำเดียวพาเด็กออกไม่ไหว", created_at: ago(46), member: { name: member3.name } },
          { id: "n2", case_id: "c6", member_id: member3.id, team_id: team3.id, note: "ถึงจุดเกิดเหตุ", created_at: ago(52), member: { name: member3.name } },
          { id: "n1", case_id: "c6", member_id: member3.id, team_id: team3.id, note: "ออกเดินทาง", created_at: ago(57), member: { name: member3.name } },
        { id: "n4", case_id: "c6", member_id: member3.id, team_id: team3.id, note: "ตำแหน่งล่าสุด: 18.70120, 98.99650 (±12 ม.)", created_at: ago(44), member: { name: member3.name } },
        ],
      },
    ),
  ];

  // Status reports from the field (what the team tells the command centre) and live location pings.
  const upd = (id: string, caseId: string, mem: Member, note: string, minAgo: number) => ({
    id, case_id: caseId, member_id: mem.id, team_id: mem.team_id, note, created_at: ago(minAgo), member: { name: mem.name },
  });
  const c6full = cases.find((c) => c.id === "c6")!;
  c6full.case_updates.push(
    upd("s1", "c6", leader3, "ขัดข้อง: น้ำแรง เข้าไม่ได้", 40),
    upd("s2", "c6", leader3, "สถานะ: กำลังช่วยเหลือ · เรือจอดแล้ว", 8),
    upd("l1", "c6", member3, "ตำแหน่งล่าสุด: 18.70050, 98.99600 (±10 ม.)", 30),
    upd("l2", "c6", member3, "ตำแหน่งล่าสุด: 18.70090, 98.99640 (±9 ม.)", 20),
    upd("l3", "c6", member3, "ตำแหน่งล่าสุด: 18.70120, 98.99700 (±8 ม.)", 6),
  );
  cases.find((c) => c.id === "c5")!.case_updates.push(upd("s3", "c5", leader4, "สถานะ: Standby · รอเรือ / อุปกรณ์", 15));

  if (variant === "accepted") {
    const c1 = cases.find((c) => c.id === "c1")!;
    Object.assign(c1, {
      status: "accepted",
      lead_team_id: team3.id,
      case_units: [{ id: "u1", case_id: "c1", team_id: team3.id, role: "lead", joined_by: leader3.id, assigned_at: ago(0), arrived_at: null, completed_at: null, team: team3 }],
    });
    cases.splice(cases.findIndex((c) => c.id === "c6"), 1);
  }
  if (variant === "support") {
    const c6 = cases.find((c) => c.id === "c6")!;
    c6.case_units.push({ id: "u6s", case_id: "c6", team_id: team4.id, role: "support", joined_by: leader4.id, assigned_at: ago(30), arrived_at: ago(20), completed_at: null, team: team4 });
  }

  const meMember = as === "leader" ? leader3 : member3;
  const me: Me = { ...meMember, team: team3 };
  return {
    me, cases, teams: [team3, team4, team5, team6], members: [leader3, member3, member3b, leader4],
    loading: false, error: null as string | null, lastSync: new Date(now - 60000), noMember: false,
    refresh: () => {},
  };
}
