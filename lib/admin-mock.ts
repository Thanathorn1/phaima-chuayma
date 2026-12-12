import type { AdminCenter, AdminSource, AdminUser } from "./admin";
import { CommandError } from "./command";

/** Dev-only data for /preview/admin. State lives in memory: add / switch off / change role / delete change what the page shows. All names and numbers are made up. */
export function createMockAdmin(): AdminSource {
  let seq = 100;
  const t = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString();
  const centers: AdminCenter[] = [
    {
      id: "cm",
      name: "ศูนย์ ปภ. จังหวัดเชียงใหม่ (นำร่อง)",
      area_name: "จ.เชียงใหม่",
      units: [
        { id: "t-mj", name: "กู้ภัยเทศบาลเมืองแม่โจ้" },
        { id: "t-st", name: "กู้ภัยสันทราย" },
      ],
    },
    { id: "ph", name: "ศูนย์ อ.ผักไห่ (สาธิต)", area_name: "อ.ผักไห่ จ.พระนครศรีอยุธยา", units: [{ id: "t-ph", name: "อบต.ผักไห่" }] },
    { id: "bp", name: "ศูนย์ อ.บางปลาม้า (สาธิต)", area_name: "อ.บางปลาม้า จ.สุพรรณบุรี", units: [{ id: "t-bp", name: "กู้ภัยบางปลาม้า" }] },
  ];
  /** accounts that already have case history: the API refuses to delete them (HAS_HISTORY), switch them off instead */
  const withHistory = new Set(["a1", "l1", "m1"]);
  const unitName = (id?: string) => centers.flatMap((c) => c.units ?? []).find((u) => u.id === id)?.name ?? null;
  const users: AdminUser[] = [
    { id: "a1", name: "สมชาย ใจดี (ข้อมูลจำลอง)", role: "dispatcher", login: "somchai@example.test", phone: "080-000-0001", org: null, center_id: "cm", active: true, created_at: t(60) },
    { id: "a2", name: "สมหญิง รักษ์ไทย (ข้อมูลจำลอง)", role: "dispatcher", login: "somying@example.test", phone: "080-000-0002", org: null, center_id: "cm", active: true, created_at: t(40) },
    { id: "a3", name: "วิชัย เวรกลางคืน (ข้อมูลจำลอง)", role: "dispatcher", login: "wichai@example.test", phone: null, org: null, center_id: "bp", active: false, created_at: t(30) },
    { id: "a4", name: "สุรชัย สุพรรณ (ข้อมูลจำลอง)", role: "dispatcher", login: "surachai@example.test", phone: "080-000-0003", org: null, center_id: "bp", active: true, created_at: t(25) },
    { id: "a5", name: "อรทัย ผักไห่ (ข้อมูลจำลอง)", role: "dispatcher", login: "orathai@example.test", phone: "080-000-0004", org: null, center_id: "ph", active: true, created_at: t(24) },
    { id: "l1", name: "ประเสริฐ หัวหน้าเรือ (ข้อมูลจำลอง)", role: "leader", login: "080-000-0011", phone: "080-000-0011", org: "กู้ภัยเทศบาลเมืองแม่โจ้", center_id: "cm", active: true, created_at: t(20) },
    { id: "l2", name: "มานะ ภูมิใจ (ข้อมูลจำลอง)", role: "leader", login: "080-000-0012", phone: "080-000-0012", org: "กู้ภัยสันทราย", center_id: "cm", active: true, created_at: t(19) },
    { id: "l3", name: "ธนา บางปลาม้า (ข้อมูลจำลอง)", role: "leader", login: "080-000-0013", phone: "080-000-0013", org: "กู้ภัยบางปลาม้า", center_id: "bp", active: true, created_at: t(18) },
    { id: "l4", name: "ชาญ ผักไห่ (ข้อมูลจำลอง)", role: "leader", login: "080-000-0014", phone: "080-000-0014", org: "อบต.ผักไห่", center_id: "ph", active: true, created_at: t(17) },
    { id: "m1", name: "อนุชา พายเรือ (ข้อมูลจำลอง)", role: "member", login: null, phone: "080-000-0021", org: "กู้ภัยเทศบาลเมืองแม่โจ้", center_id: "cm", active: true, created_at: t(15) },
    { id: "m2", name: "สุดา ช่วยคน (ข้อมูลจำลอง)", role: "member", login: null, phone: "080-000-0022", org: "กู้ภัยสันทราย", center_id: "cm", active: true, created_at: t(14) },
    { id: "m3", name: "บุญมี มีน้ำใจ (ข้อมูลจำลอง)", role: "member", login: null, phone: null, org: "กู้ภัยบางปลาม้า", center_id: "bp", active: false, created_at: t(10) },
  ];
  const find = (id: string) => {
    const u = users.find((x) => x.id === id);
    if (!u) throw new CommandError("NOT_FOUND", "not found", 404);
    return u;
  };
  return {
    access: async () => "ok",
    centers: async () => centers.map((c) => ({ ...c })),
    list: async () => users.map((u) => ({ ...u })),
    add: async (n) => {
      const phone = n.phone.trim() || null;
      if (phone && users.some((x) => x.phone?.replace(/\D/g, "") === phone.replace(/\D/g, ""))) throw new CommandError("PHONE_TAKEN", "phone taken", 409);
      if (n.role !== "dispatcher" && !n.team_id) throw new CommandError("VALIDATION", "team_id required", 400);
      const withPassword = n.role === "dispatcher" && !!n.email && !!n.password;
      const u: AdminUser = {
        id: `n${++seq}`,
        name: n.name.trim(),
        role: n.role,
        login: withPassword ? (n.email ?? "").trim() : null,
        phone,
        org: n.role === "dispatcher" ? null : unitName(n.team_id),
        center_id: n.center_id,
        active: true,
        created_at: new Date().toISOString(),
      };
      users.push(u);
      return withPassword
        ? { ...u, join_code: null, join_expires_at: null }
        : { ...u, join_code: String(100000 + ((seq * 7919) % 900000)), join_expires_at: new Date(Date.now() + 86_400_000).toISOString() };
    },
    update: async (id, patch) => {
      const u = find(id);
      if (patch.role && patch.role !== u.role) {
        // same rule as the API: only หัวหน้าหน่วย ↔ ลูกทีม
        if (patch.role === "dispatcher" || u.role === "dispatcher") throw new CommandError("ROLE_CHANGE", "role change not allowed", 400);
        u.role = patch.role;
      }
      if (patch.active !== undefined) u.active = patch.active;
      return { ...u };
    },
    remove: async (id) => {
      find(id);
      if (withHistory.has(id)) throw new CommandError("HAS_HISTORY", "has history", 409);
      users.splice(users.findIndex((x) => x.id === id), 1);
    },
  };
}
