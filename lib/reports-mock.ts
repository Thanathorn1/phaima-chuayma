import type { ChatItem } from "./chat-core";
import type { Me, MeSaver } from "./me";
import type { ReportSummary } from "./report-summary";
import type { UnitJobRow } from "./unit-history";

/** Mock chats for /preview/command/reports (case ids match lib/command-mock.ts). Photos are inline SVG: no network. */
export const mockPhoto = (label: string, a: string, b: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="640" height="480" fill="url(#g)"/><text x="320" y="250" font-size="40" text-anchor="middle" fill="#fff" font-family="sans-serif">${label}</text></svg>`,
  )}`;

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();

const item = (id: string, type: ChatItem["type"], team: string, at: number, text: string | null, url: string | null = null): ChatItem => ({
  id,
  source: type === "note" || type === "status" ? "update" : "media",
  type,
  text,
  sender: `หน่วย ${team}`,
  by_reporter: false,
  team_name: team,
  member_id: null,
  url,
  content_type: type === "photo" ? "image/jpeg" : type === "video" ? "video/mp4" : null,
  at: ago(at),
});

const fromReporter = (id: string, at: number, text: string | null, url: string): ChatItem => ({
  ...item(id, "photo", "ผู้แจ้ง", at, text, url),
  by_reporter: true,
  team_name: null,
  sender: "ผู้แจ้ง",
});

const chats: Record<string, ChatItem[]> = {
  c1: [
    fromReporter("r1", 11, "น้ำถึงชั้นสองแล้ว", mockPhoto("น้ำท่วมถึงชั้นสอง", "#2b5f8a", "#0b3a52")),
    fromReporter("r2", 10, "ยายติดเตียงอยู่ห้องข้างบน", mockPhoto("ผู้สูงอายุติดเตียง", "#6b4a8a", "#3a2352")),
    { ...item("r3", "note", "ผู้แจ้ง", 9, "มีเด็ก 1 คน ไฟดับแล้ว"), by_reporter: true, team_name: null, sender: "ผู้แจ้ง" },
  ],
  c2: [fromReporter("r4", 7, null, mockPhoto("ถนนหน้าบ้าน", "#3a6b8a", "#1a3a52"))],
  c3: [
    item("m1", "photo", "กู้ภัยสันทราย", 6, "ถึงบ้านแล้ว น้ำสูงประมาณเอว", mockPhoto("น้ำท่วมหน้าบ้าน", "#2b5f8a", "#0b3a52")),
    item("m2", "photo", "กู้ภัยสันทราย", 5, null, mockPhoto("เด็กปลอดภัย", "#3a7d5c", "#1d4d38")),
    item("m3", "video", "กู้ภัยสันทราย", 3, "เส้นทางออกจากซอย", "/preview-mock-video.mp4"),
    item("m4", "note", "กู้ภัยสันทราย", 2, "รับเด็ก 2 คนขึ้นเรือแล้ว กำลังนำส่งศูนย์พักพิง"),
    { ...item("m5", "photo", "ผู้แจ้ง", 20, null, mockPhoto("รูปจากผู้แจ้ง", "#8a2b3a", "#52121c")), by_reporter: true, team_name: null, sender: "ผู้แจ้ง" },
    { ...item("s1", "status", "กู้ภัยสันทราย", 8, "[ถึงแล้ว] ถึงที่เกิดเหตุ"), type: "status" },
  ],
  c4: [
    item("m6", "photo", "กู้ภัยดอยสะเก็ด", 40, "ดินสไลด์ปิดถนนสองช่องทาง", mockPhoto("ดินสไลด์", "#8a6b2b", "#52401a")),
    item("m7", "note", "กู้ภัยดอยสะเก็ด", 35, "ต้องใช้รถแบ็คโฮ ขอประสานเทศบาล"),
  ],
};

/** Mock summary (same shape as GET /reports/summary). The numbers change with the dates so the date picker can be tried. */
export function mockSummary(from: string, to: string): Promise<ReportSummary> {
  const days = Math.max(1, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1);
  const k = Math.min(days, 7);
  return new Promise((r) =>
    setTimeout(
      () =>
        r({
          from: `${from}T00:00:00+07:00`,
          to: `${to}T23:59:59+07:00`,
          center: "กอ.ปภ. จังหวัดเชียงใหม่ (ข้อมูลจำลอง)",
          totals: { received: 8 * k, taken: 5 * k, closed: 3 * k, merged: k > 1 ? 1 : 0, waiting: 3, in_progress: 2, people_helped: 11 * k },
          by_unit: [
            { team_id: "u1", team: "กู้ภัยเทศบาลเมืองแม่โจ้", taken: 2 * k, dispatched: 2 * k, declined: 0, problems: 0, self_picked: 0, avg_min_accept_to_arrive: 14, avg_min_report_to_accept: 6 },
            { team_id: "u2", team: "กู้ภัยสันทราย", taken: 2 * k, dispatched: 3 * k, declined: k, problems: 1, self_picked: 0, avg_min_accept_to_arrive: 22.4, avg_min_report_to_accept: 9 },
            { team_id: "u3", team: "มูลนิธิสว่างแม่ริม", taken: k, dispatched: k, declined: 0, problems: 0, self_picked: 0, avg_min_accept_to_arrive: null, avg_min_report_to_accept: null },
          ],
          by_hazard: { flood: 6 * k, landslide: k, earthquake: k },
          by_outcome: { rescued: 2 * k, hospital: k },
          by_urgency: { "5": 2 * k, "4": 4 * k, "2": k },
          open_cases: [
            { code: "เชียงใหม่ · สันทราย · หนองหาร · 017", units: [], status: "pending", urgency: 5, created_at: ago(12), hazard_type: "flood" },
            { code: "เชียงใหม่ · เมือง · ป่าตัน · 021", units: [], status: "pending", urgency: 4, created_at: ago(25), hazard_type: "flood" },
            { code: "เชียงใหม่ · ดอยสะเก็ด · 004", units: ["กู้ภัยดอยสะเก็ด"], status: "dispatched", urgency: 3, created_at: ago(40), hazard_type: "landslide" },
            { code: "เชียงใหม่ · สันทราย · 015", units: ["กู้ภัยสันทราย"], status: "accepted", urgency: 5, created_at: ago(60), hazard_type: "flood" },
          ],
          printed_by: "เจ้าหน้าที่ศูนย์ (ตัวอย่าง)",
          generated_at: ago(0),
        }),
      200,
    ),
  );
}

/** Mock jobs of a unit for the unit detail panel. */
export function mockUnitHistory(teamId: string): Promise<UnitJobRow[]> {
  const c = (id: string, code: string, summary: string, urgency: number, status: string) => ({ id, code, summary, hazard_type: "flood", urgency, status });
  const rows: UnitJobRow[] = [
    { id: "h1", status: "en_route", outcome: null, created_at: ago(30), completed_at: null, case: c("c3", "เชียงใหม่ · สันทราย · 015", "เด็กติดบนหลังคา", 5, "accepted") },
    { id: "h2", status: "completed", outcome: "hospital", created_at: ago(26 * 60), completed_at: ago(25 * 60), case: c("x1", "เชียงใหม่ · เมือง · 009", "ผู้สูงอายุติดเตียง ต้องนำส่ง รพ.", 5, "done") },
    { id: "h3", status: "completed", outcome: "rescued", created_at: ago(30 * 60), completed_at: ago(29 * 60), case: c("x2", "เชียงใหม่ · แม่ริม · 003", "น้ำท่วมถึงเอว ติดในบ้าน", 4, "done") },
    { id: "h4", status: "declined", outcome: null, created_at: ago(31 * 60), completed_at: null, case: c("x3", "เชียงใหม่ · สารภี · 012", "ต้องการเรือเล็ก", 4, "pending") },
  ];
  return new Promise((r) => setTimeout(() => r(teamId === "u4" ? [] : rows), 200));
}

/** Profile on /preview/command: kept in memory for this tab, so editing the photo / name / phone can be tried. */
let me: Me = { name: "เจ้าหน้าที่ศูนย์ (ตัวอย่าง)", role: "dispatcher", login: "dispatcher-test@test.local", staff_name: "สมหญิง รักษ์ดี", phone: "0812345678", avatar_url: null };
export const mockMe = (): Promise<Me> => Promise.resolve({ ...me });
export const mockSaveMe: MeSaver = (patch, photo) =>
  new Promise((r) =>
    setTimeout(() => {
      me = {
        ...me,
        ...(patch.name !== undefined && { name: patch.name }),
        ...(patch.staff_name !== undefined && { staff_name: patch.staff_name || null }),
        ...(patch.phone !== undefined && { phone: patch.phone || null }),
        ...(photo && { avatar_url: URL.createObjectURL(photo) }),
      };
      r({ ...me });
    }, 400),
  );

export function mockChat(caseId: string): Promise<ChatItem[]> {
  return new Promise((r) => setTimeout(() => r((chats[caseId] ?? []).map((x) => ({ ...x }))), 150));
}
