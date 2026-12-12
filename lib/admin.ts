import { createClient } from "@/utils/supabase/client";
import { CommandError } from "./command";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

/** Staff account groups on the admin page, in the order they are shown. Reporters (LINE / web) are not accounts here. */
export type AdminRole = "dispatcher" | "leader" | "member";

export const ADMIN_ROLES: AdminRole[] = ["dispatcher", "leader", "member"];

export const ADMIN_ROLE_TH: Record<AdminRole, { title: string; hint: string; one: string }> = {
  dispatcher: { title: "กอ.ปภ.", hint: "เจ้าหน้าที่ศูนย์ ดูและสั่งงานได้เฉพาะหน่วยและเคสในเขตของศูนย์ตัวเอง", one: "เจ้าหน้าที่ กอ.ปภ." },
  leader: { title: "หัวหน้าหน่วย", hint: "หัวหน้าหน่วยกู้ภัย รับงานและดูแลลูกทีม", one: "หัวหน้าหน่วย" },
  member: { title: "ลูกทีม", hint: "สมาชิกหน่วยกู้ภัย", one: "ลูกทีม" },
};

/** A command centre (กอ.ปภ.). A dispatcher only sees the units and cases of their own centre; the area decides which cases reach it (spec area-routing). */
export interface AdminCenter {
  id: string;
  name: string;
  /** the area it covers, e.g. "อ.บางปลาม้า จ.สุพรรณบุรี" */
  area_name: string | null;
  /** units (teams) under this centre; a leader / member account must pick one (team_id) */
  units?: AdminUnit[];
}

export interface AdminUnit {
  id: string;
  name: string;
}

export interface AdminUser {
  id: string;
  name: string;
  role: AdminRole;
  /** what the person signs in with (phone or email); a member who joined with a code may have none */
  login: string | null;
  phone: string | null;
  /** unit (team) for leader / member */
  org: string | null;
  /** the centre this account belongs to; null = not set yet */
  center_id: string | null;
  active: boolean;
  created_at?: string | null;
}

export interface NewAdminUser {
  name: string;
  phone: string;
  role: AdminRole;
  /** the centre the account is under */
  center_id: string;
  /** unit (team) for a leader / member; required by the API for those roles, not sent for a dispatcher */
  team_id?: string;
  /** dispatcher only: email + password makes the sign-in at once (no join code) */
  email?: string;
  password?: string;
}

/**
 * POST /admin/users answer (backend FRONTEND_GUIDE 8e): the new account plus a 6-digit join code.
 * The code is shown once, works for 24 h at /join; null when a password was sent and the sign-in already exists.
 */
export type AddedAdminUser = AdminUser & {
  join_code: string | null;
  join_expires_at?: string | null;
};

/** Role changes the API allows: only หัวหน้าหน่วย ↔ ลูกทีม. A กอ.ปภ. ↔ unit change is refused (400); add a new account instead. */
export function roleChoices(role: AdminRole): AdminRole[] {
  return role === "dispatcher" ? ["dispatcher"] : ["leader", "member"];
}

/** Body for POST /admin/users: phone is optional (left out when empty), team_id only for unit roles, email / password only for a dispatcher. */
export type AddBody = Omit<NewAdminUser, "phone"> & { phone?: string };

export function addBody(u: NewAdminUser): AddBody {
  const b: AddBody = { name: u.name.trim(), role: u.role, center_id: u.center_id };
  const phone = u.phone.trim();
  if (phone) b.phone = phone;
  if (u.role === "dispatcher") {
    const email = u.email?.trim();
    if (email) b.email = email;
    if (email && u.password) b.password = u.password;
  } else if (u.team_id) {
    b.team_id = u.team_id;
  }
  return b;
}

/** Whether the page is open to this account: only the dev team (super admin), never a กอ.ปภ. dispatcher. */
export type AdminAccess = "ok" | "denied";

/** What the page needs. The real one calls the API; /preview/admin plugs in a mock with the same shape. */
export type AdminSource = {
  /** "denied" for any account that is not a super admin (the server checks too) */
  access: () => Promise<AdminAccess>;
  centers: () => Promise<AdminCenter[]>;
  list: () => Promise<AdminUser[]>;
  add: (u: NewAdminUser) => Promise<AddedAdminUser>;
  update: (id: string, patch: { active?: boolean; role?: AdminRole }) => Promise<AdminUser>;
  remove: (id: string) => Promise<void>;
};

export type NewUserField = "name" | "phone" | "email" | "password" | "center" | "team";

/**
 * Thai error per field for the add form; empty object = it can be sent. Phone: 9-10 digits (same as the API).
 * Leader / member: phone + unit required. Dispatcher: a phone, or an email + password (8-72, the sign-in is made at once).
 */
export function checkNewUser(u: NewAdminUser): Partial<Record<NewUserField, string>> {
  const e: Partial<Record<NewUserField, string>> = {};
  if (!u.center_id) e.center = "เลือกศูนย์";
  if (!u.name.trim()) e.name = "กรอกชื่อ";
  else if (u.name.trim().length > 80) e.name = "ชื่อยาวได้ไม่เกิน 80 ตัวอักษร";
  const p = u.phone.replace(/\D/g, "");
  if (p && !/^\d{9,10}$/.test(p)) e.phone = "เบอร์โทรต้องมี 9-10 หลัก";
  if (u.role !== "dispatcher") {
    if (!p) e.phone = "กรอกเบอร์โทร (ใช้เข้าระบบ)";
    if (u.center_id && !u.team_id) e.team = "เลือกหน่วย";
    return e;
  }
  const email = (u.email ?? "").trim();
  const pw = u.password ?? "";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "กรอกอีเมลให้ถูกต้อง";
  if (email && !pw) e.password = "ใส่รหัสผ่านคู่กับอีเมล";
  else if (pw && (pw.length < 8 || pw.length > 72)) e.password = "รหัสผ่าน 8-72 ตัว";
  if (pw && !email) e.email = "ใส่อีเมลคู่กับรหัสผ่าน";
  if (!p && !email && !pw) e.phone = "ใส่เบอร์โทร หรืออีเมล + รหัสผ่าน";
  return e;
}

/** Searches name, login, phone and unit; case-insensitive, phone digits compare without dashes. */
export function matchUser(u: AdminUser, q: string, centerId = ""): boolean {
  if (centerId && u.center_id !== centerId) return false;
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const digits = s.replace(/\D/g, "");
  if (digits.length >= 3 && [u.phone, u.login].some((v) => v?.replace(/\D/g, "").includes(digits))) return true;
  return [u.name, u.login, u.phone, u.org].some((v) => v?.toLowerCase().includes(s));
}

export function groupUsers(users: AdminUser[], q: string, centerId = ""): Record<AdminRole, AdminUser[]> {
  const out: Record<AdminRole, AdminUser[]> = { dispatcher: [], leader: [], member: [] };
  for (const u of users) if (matchUser(u, q, centerId)) out[u.role]?.push(u);
  for (const r of ADMIN_ROLES) out[r].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "th"));
  return out;
}

async function request<T>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T> {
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
    const code = json.code ?? (res.status === 401 ? "UNAUTHORIZED" : res.status === 404 ? "NOT_FOUND" : "ERROR");
    throw new CommandError(code, json.error ?? "เกิดข้อผิดพลาด", res.status);
  }
  return json as T;
}

/**
 * Real source, contract in backend/FRONTEND_GUIDE.md 8e. Super admin only, checked on the server (NOT_SUPER_ADMIN 403):
 * GET /admin/me, GET /admin/centers (with centers[].units), GET/POST /admin/users, PATCH/DELETE /admin/users/:id.
 */
export const adminApi: AdminSource = {
  access: async () => {
    try {
      const r = await request<{ super_admin: boolean }>("GET", "/admin/me");
      return r.super_admin ? "ok" : "denied";
    } catch (e) {
      // 403 = signed in but not a super admin. A missing endpoint (404) is shown by the page as an error instead.
      if (e instanceof CommandError && e.status === 403) return "denied";
      throw e;
    }
  },
  centers: async () => (await request<{ centers: AdminCenter[] }>("GET", "/admin/centers")).centers,
  list: async () => (await request<{ users: AdminUser[] }>("GET", "/admin/users")).users,
  add: (u) => request<AddedAdminUser>("POST", "/admin/users", addBody(u)),
  update: (id, patch) => request<AdminUser>("PATCH", `/admin/users/${encodeURIComponent(id)}`, patch),
  remove: async (id) => {
    await request<unknown>("DELETE", `/admin/users/${encodeURIComponent(id)}`);
  },
};
