import type { HazardType } from "./types";

/** Urgency class from the design rules: 5 critical, 4 urgent, otherwise normal. Colour is never the only signal. */
export function urgencyInfo(urgency: number) {
  if (urgency >= 5) return { cls: "u5", word: "วิกฤต", shape: "circle" as const };
  if (urgency === 4) return { cls: "u4", word: "ด่วน", shape: "square" as const };
  if (urgency === 3) return { cls: "u3", word: "ปกติ", shape: "diamond" as const };
  // Design only defines 5/4/3. Levels 1-2 reuse the neutral style with a distinct word.
  return { cls: "u3", word: "ต่ำ", shape: "diamond" as const };
}

export const HAZARD_LABEL: Record<HazardType, string> = {
  flood: "น้ำท่วม",
  earthquake: "แผ่นดินไหว",
  wildfire: "ไฟป่า",
  landslide: "ดินถล่ม",
  storm: "พายุ",
  other: "อื่นๆ",
};

/** classify() returns these keys in `cases.vulnerable`. Unknown values are shown as-is. */
export const VULNERABLE_LABEL: Record<string, string> = {
  child: "เด็ก",
  elderly: "ผู้สูงอายุ",
  bedridden: "ติดเตียง",
  disabled: "ผู้พิการ",
  pregnant: "ตั้งครรภ์",
  infant: "ทารก",
};

export const CREDIBILITY_LABEL = { high: "สูง", medium: "กลาง", needs_review: "ยังไม่ยืนยัน" } as const;

/**
 * Equipment each hazard needs (04_NOON_frontend.md "งานใหม่จากฟิล์ม", defaults from AGENTS.md).
 * `all`: the team needs every item. `any`: one of them is enough.
 * Film's decision: any leader may still accept; this only drives a warning, never blocks the button.
 * `4x4` is listed next to `4wd` because seed_demo.sql uses `4x4` for team 5.
 */
export const REQUIRED_CAPABILITIES: Record<HazardType, { all?: string[]; any?: string[] }> = {
  flood: { all: ["boat"] },
  earthquake: { all: ["usar", "heavy_equipment"] },
  landslide: { any: ["4wd", "4x4", "foot_team"] },
  wildfire: { all: ["ambulance", "oxygen"] },
  storm: { all: ["crane", "electric_team"] },
  other: {},
};

/** Thai names for `teams.capabilities`. Unknown values are shown as-is. */
export const CAPABILITY_LABEL: Record<string, string> = {
  boat: "เรือ",
  stretcher: "เปล",
  usar: "USAR",
  heavy_equipment: "เครื่องจักรหนัก",
  "4wd": "รถ 4x4",
  "4x4": "รถ 4x4",
  foot_team: "ทีมเดินเท้า",
  ambulance: "รถพยาบาล",
  oxygen: "ออกซิเจน",
  crane: "รถเครน",
  electric_team: "ทีมไฟฟ้า",
};
export const capLabel = (c: string) => CAPABILITY_LABEL[c] ?? c;

/** Target waiting time in minutes. Design shows "เกินเป้า 30 นาที". Client-side constant (no API field). */
export const WAIT_TARGET_MIN = 30;

export const BACKUP_CHOICES = ["เรือเพิ่ม", "หน่วยแพทย์ / รถพยาบาล", "ทีม USAR / เครื่องตัด", "คนไม่พอ"] as const;

/** Standard notes for member progress. API has no per-person status, so each step is a case update. */
export const MEMBER_STEPS = ["ออกเดินทาง", "ถึงจุดเกิดเหตุ", "ช่วยผู้ประสบภัยออกมาแล้ว", "ส่งต่อ / ถึงที่ปลอดภัย"] as const;

export const ERROR_TH: Record<string, string> = {
  ALREADY_TAKEN: "หน่วยอื่นรับไปแล้ว",
  NOT_LEADER: "เฉพาะหัวหน้าทีมทำได้",
  NOT_LEAD_TEAM: "เฉพาะหัวหน้าทีมหลักของเคสนี้",
  NOT_IN_CASE: "ทีมของคุณไม่ได้อยู่ในเคสนี้",
  ALREADY_JOINED: "ทีมของคุณอยู่ในเคสนี้แล้ว",
  NO_BACKUP_REQUEST: "เคสนี้ไม่ได้ขอกำลังเสริมแล้ว",
  ALREADY_ASSIGNED: "มอบงานให้คนนี้ไปแล้ว",
  INVALID_STATE: "สถานะเคสเปลี่ยนไปแล้ว ลองรีเฟรช",
  NETWORK: "ส่งไม่สำเร็จ ตรวจสอบสัญญาณแล้วลองอีกครั้ง",
  NOT_IMPLEMENTED: "ยังไม่มี API นี้ (รออั้มทำ) หน้าจอพร้อมแล้ว",
};
