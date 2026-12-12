/**
 * Case chat (Aum 21 Nov): one timeline per case of status changes, notes, photos and videos from the units, the
 * กอ.ปภ. and the reporter. API: backend/FRONTEND_GUIDE.md §8d (GET /api/cases/:id/chat, POST /api/cases/:id/media,
 * POST /api/media/:id/done). Pure: no React, no fetch, no "@/" imports, so `node --test lib/chat-core.test.mjs` runs it.
 */

export type ChatType = "status" | "note" | "photo" | "video";

export interface ChatItem {
  id: string;
  source: "update" | "media";
  type: ChatType;
  text: string | null;
  sender: string;
  by_reporter: boolean;
  team_name: string | null;
  member_id: string | null;
  /** signed link, valid ~10 minutes (reload the chat to get fresh ones) */
  url: string | null;
  content_type: string | null;
  at: string;
}

export const MB = 1024 * 1024;
/** Same limits as the backend (media-rules.ts). */
export const MAX_PHOTO_BYTES = 10 * MB;
export const MAX_VIDEO_BYTES = 25 * MB;
export const MAX_NOTE = 1000;
/** Photos are resized on the phone before upload: long side 1600 px, JPEG 0.8 ≈ 300 KB (also drops EXIF / GPS). */
export const PHOTO_MAX_SIDE = 1600;

const PHOTO = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const VIDEO = ["video/mp4", "video/quicktime", "video/webm", "video/3gpp"];

export type Pick =
  | { ok: true; kind: "photo" | "video"; type: string }
  | { ok: false; error: string };

/** What a picked file is, and whether it may be sent. Videos are not compressed, so their size is checked here. */
export function checkPick(type: string, size: number, name = ""): Pick {
  let t = (type || "").toLowerCase();
  // some Android browsers give no type for .mov / .3gp
  if (!t) t = /\.mov$/i.test(name) ? "video/quicktime" : /\.3gp$/i.test(name) ? "video/3gpp" : /\.mp4$/i.test(name) ? "video/mp4" : "";
  if (PHOTO.includes(t)) return size > MAX_PHOTO_BYTES * 3 ? { ok: false, error: "รูปใหญ่เกินไป" } : { ok: true, kind: "photo", type: t };
  if (VIDEO.includes(t)) {
    if (size > MAX_VIDEO_BYTES) return { ok: false, error: `วิดีโอใหญ่เกิน ${MAX_VIDEO_BYTES / MB} MB ถ่ายสั้น ๆ ไม่เกิน 30 วินาที` };
    return { ok: true, kind: "video", type: t };
  }
  return { ok: false, error: "ส่งได้เฉพาะรูปหรือวิดีโอ" };
}

/** Width and height that fit inside maxSide, keeping the shape. Never upscales. */
export function fitSize(w: number, h: number, maxSide = PHOTO_MAX_SIDE): { w: number; h: number } {
  if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
  const s = Math.min(1, maxSide / Math.max(w, h));
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

const ERROR_TH: Record<string, string> = {
  TOO_LARGE: "ไฟล์ใหญ่เกินไป",
  BAD_FILE_TYPE: "ไฟล์ชนิดนี้ส่งไม่ได้ ส่งได้เฉพาะรูปหรือวิดีโอ",
  MEDIA_LIMIT: "เคสนี้มีรูป/วิดีโอครบจำนวนแล้ว",
  NOT_UPLOADED: "ยังอัปโหลดไม่เสร็จ ลองอีกครั้ง",
  CASE_CLOSED: "เคสนี้ปิดแล้ว ส่งเพิ่มไม่ได้",
  NOT_IN_CASE: "หน่วยของคุณไม่ได้อยู่ในเคสนี้",
  STORAGE_UNAVAILABLE: "ที่เก็บไฟล์ขัดข้อง ลองใหม่อีกครั้ง",
  UNAUTHORIZED: "หมดเวลาเข้าสู่ระบบ กรุณาเข้าสู่ระบบใหม่",
  NOT_FOUND: "ไม่พบเคสนี้",
  VALIDATION: "ข้อมูลไม่ครบหรือไม่ถูกต้อง",
  NETWORK: "ส่งไม่สำเร็จ ตรวจสอบสัญญาณแล้วลองอีกครั้ง",
  UPLOAD: "อัปโหลดไฟล์ไม่สำเร็จ ตรวจสอบสัญญาณแล้วลองอีกครั้ง",
};
export const chatErrorTh = (code: string): string => ERROR_TH[code] ?? "ส่งไม่สำเร็จ ลองอีกครั้ง";

/** "14:05" today, "21 พ.ย. 14:05" on other days. */
export function chatTime(iso: string, now = Date.now()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hm = d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
  const day = (x: Date) => x.toLocaleDateString("th-TH", { timeZone: "Asia/Bangkok" });
  return day(d) === day(new Date(now)) ? hm : `${d.toLocaleDateString("th-TH", { day: "numeric", month: "short", timeZone: "Asia/Bangkok" })} ${hm}`;
}

/** Which side a bubble goes on: the signed-in person's own messages on the right. */
export function isMine(item: ChatItem, myMemberId: string | null): boolean {
  return Boolean(myMemberId) && item.member_id === myMemberId;
}

/** Ids of items not in the previous list (for a "new" highlight / scroll). */
export function newIds(prev: ChatItem[], next: ChatItem[]): string[] {
  const seen = new Set(prev.map((x) => x.id));
  return next.filter((x) => !seen.has(x.id)).map((x) => x.id);
}
