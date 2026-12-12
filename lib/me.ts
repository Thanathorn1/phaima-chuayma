import { createClient } from "@/utils/supabase/client";
import { fitSize } from "./chat-core";

/** Who is signed in, for the profile panel. */
export interface Me {
  name: string | null;
  role: string | null;
  /** what the person types to sign in: an email, or the phone number for unit accounts */
  login: string | null;
  /** the officer using this account (กอ.ปภ.), shown under the name; null = not set */
  staff_name?: string | null;
  /** contact phone (members.phone); not the sign-in */
  phone?: string | null;
  /** short-lived signed link to the profile photo, or null for the default icon */
  avatar_url?: string | null;
}

export type MeLoader = () => Promise<Me>;

/** What the person may change about themselves. */
export interface MePatch {
  name?: string;
  /** "" clears it */
  staff_name?: string;
  /** "" clears it */
  phone?: string;
}

/** Saves the own profile. A photo is uploaded first; the result is the profile as stored. */
export type MeSaver = (patch: MePatch, photo: Blob | null) => Promise<Me>;

export const ROLE_TH: Record<string, string> = {
  dispatcher: "เจ้าหน้าที่ กอ.ปภ.",
  leader: "หัวหน้าหน่วย",
  member: "ลูกทีม",
};

export const NAME_MAX = 80;

const PHONE_DOMAIN = "@phone.phaima.local";

/** Unit accounts are stored as <phone>@phone.phaima.local (lib/geo-link.ts): show only the phone number. */
export const loginLabel = (email: string | null | undefined): string | null =>
  email ? (email.endsWith(PHONE_DOMAIN) ? email.slice(0, -PHONE_DOMAIN.length) : email) : null;

/** Digits only, so "081-234 5678" and "0812345678" are the same number. */
export const phoneDigits = (s: string) => s.replace(/\D/g, "");

/** Thai error for the form, or "" when the input can be saved. Same rules as the API (UpdateMemberDto: 9-10 digits). */
export function checkProfile(name: string, phone: string, staff = ""): string {
  const n = name.trim();
  if (!n) return "กรอกชื่อ";
  if (n.length > NAME_MAX) return `ชื่อยาวได้ไม่เกิน ${NAME_MAX} ตัวอักษร`;
  if (staff.trim().length > NAME_MAX) return `ชื่อเจ้าหน้าที่ยาวได้ไม่เกิน ${NAME_MAX} ตัวอักษร`;
  const p = phoneDigits(phone);
  if (p && !/^\d{9,10}$/.test(p)) return "เบอร์โทรต้องมี 9-10 หลัก";
  return "";
}

/** Profile photo: square crop from the middle, 512 px, JPEG. The canvas keeps pixels only, so EXIF / GPS is dropped. */
export async function squarePhoto(file: File, side = 512): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const { w } = fitSize(s, s, side);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = w;
  canvas.getContext("2d")!.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, w, w);
  bmp.close();
  const out = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
  if (!out) throw new Error("photo");
  return out;
}

/*
 * API for the own profile. NOT IN THE BACKEND YET (ask อั้ม); until then GET falls back to Supabase and saving shows
 * MeError NOT_IMPLEMENTED. Proposed contract (same upload flow as the case chat, lib/case-chat.ts):
 *   GET   /api/me                → { name, role, login, staff_name, phone, avatar_url }
 *   PATCH /api/me  { name?, staff_name?, phone? }  ("" clears staff_name / phone; names 1-80 chars; phone 9-10 digits) → same as GET
 *   POST  /api/me/avatar { content_type: "image/jpeg", size_bytes }  → { upload: { method:"PUT", url, headers } }
 *   POST  /api/me/avatar/done    → same as GET (avatar_url is a signed link)
 * Needs a column members.avatar_path and a private Storage bucket. Writes go through the API only (D12).
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

export class MeError extends Error {
  constructor(public code: string, public status: number) {
    super(code);
  }
}

export function meErrorTh(e: unknown): string {
  const code = e instanceof MeError ? e.code : "";
  if (code === "NOT_IMPLEMENTED") return "ระบบยังบันทึกโปรไฟล์ไม่ได้ (รอ API จากทีมหลังบ้าน)";
  if (code === "NETWORK") return "ต่ออินเทอร์เน็ตไม่ได้ ลองอีกครั้ง";
  if (code === "UPLOAD") return "อัปโหลดรูปไม่สำเร็จ ลองอีกครั้ง";
  if (code === "UNAUTHORIZED") return "หมดเวลาเข้าระบบ เข้าสู่ระบบใหม่";
  return "บันทึกไม่สำเร็จ ลองอีกครั้ง";
}

async function call<T>(method: "GET" | "POST" | "PATCH", path: string, body?: unknown): Promise<T> {
  const { data } = await createClient().auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        Authorization: `Bearer ${data.session?.access_token ?? ""}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new MeError("NETWORK", 0);
  }
  const json = await res.json().catch(() => ({}));
  // the API answers an unknown route with 404 {code:"NOT_FOUND", error:"Cannot GET /api/me"}
  if (res.status === 404 && (!json.code || json.code === "NOT_FOUND")) throw new MeError("NOT_IMPLEMENTED", 404);
  if (!res.ok) throw new MeError(json.code ?? (res.status === 401 ? "UNAUTHORIZED" : "ERROR"), res.status);
  return json as T;
}

const fromApi = (m: Me): Me => ({ ...m, login: loginLabel(m.login) });

export const loadMe: MeLoader = async () => {
  try {
    return fromApi(await call<Me>("GET", "/me"));
  } catch (e) {
    if (!(e instanceof MeError) || e.code !== "NOT_IMPLEMENTED") throw e;
  }
  // until GET /api/me exists: name and role straight from Supabase (RLS)
  const sb = createClient();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return { name: null, role: null, login: null };
  const { data } = await sb.from("members").select("name, role").eq("auth_user_id", auth.user.id).maybeSingle<{ name: string | null; role: string | null }>();
  return { name: data?.name ?? null, role: data?.role ?? null, login: loginLabel(auth.user.email) };
};

export const saveMe: MeSaver = async (patch, photo) => {
  let me: Me | null = null;
  if (patch.name !== undefined || patch.staff_name !== undefined || patch.phone !== undefined) me = fromApi(await call<Me>("PATCH", "/me", patch));
  if (photo) {
    const start = await call<{ upload?: { url: string; headers: Record<string, string> } }>("POST", "/me/avatar", {
      content_type: "image/jpeg",
      size_bytes: photo.size,
    });
    if (!start.upload) throw new MeError("UPLOAD", 0);
    let put: Response;
    try {
      put = await fetch(start.upload.url, { method: "PUT", headers: start.upload.headers, body: photo });
    } catch {
      throw new MeError("UPLOAD", 0);
    }
    if (!put.ok) throw new MeError("UPLOAD", put.status);
    me = fromApi(await call<Me>("POST", "/me/avatar/done"));
  }
  return me ?? loadMe();
};
