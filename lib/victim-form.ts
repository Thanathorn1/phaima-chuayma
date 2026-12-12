/**
 * Victim-side request form (design prototype under /preview/victim, see .kiro/specs/field-feedback).
 * The aim is "tap, do not type": every field is a button, and speech or pasted text fills them in.
 * The message sent to the backend keeps the LINE format ("เบอร์ติดต่อ: ...") that the dashboard already reads.
 */

export type HazardId = "flood" | "earthquake" | "landslide" | "wildfire" | "storm";
export const HAZARD_OPTIONS: { id: HazardId; label: string }[] = [
  { id: "flood", label: "น้ำท่วม" },
  { id: "earthquake", label: "แผ่นดินไหว / ตึกถล่ม" },
  { id: "landslide", label: "ดินถล่ม" },
  { id: "wildfire", label: "ไฟป่า / ควัน" },
  { id: "storm", label: "พายุ" },
];

export type NeedId = "trapped" | "injured" | "evacuate" | "food" | "medicine" | "danger";
export const NEED_OPTIONS: { id: NeedId; label: string }[] = [
  { id: "trapped", label: "ติดอยู่ ออกเองไม่ได้" },
  { id: "injured", label: "เจ็บป่วย / บาดเจ็บ" },
  { id: "evacuate", label: "ต้องการอพยพ" },
  { id: "food", label: "อาหาร / น้ำดื่ม" },
  { id: "medicine", label: "ยา / อุปกรณ์การแพทย์" },
  { id: "danger", label: "ไฟฟ้า / สายไฟอันตราย" },
];

export type WhoId = "child" | "elderly" | "bedridden" | "disabled" | "pregnant";
export const WHO_OPTIONS: { id: WhoId; label: string }[] = [
  { id: "child", label: "เด็ก" },
  { id: "elderly", label: "ผู้สูงอายุ" },
  { id: "bedridden", label: "ติดเตียง" },
  { id: "disabled", label: "ผู้พิการ" },
  { id: "pregnant", label: "ตั้งครรภ์" },
];

export type WaterId = "ankle" | "knee" | "waist" | "chest" | "roof";
export const WATER_OPTIONS: { id: WaterId; label: string }[] = [
  { id: "ankle", label: "ข้อเท้า" },
  { id: "knee", label: "เข่า" },
  { id: "waist", label: "เอว" },
  { id: "chest", label: "อก" },
  { id: "roof", label: "มิดหลังคา" },
];

export type FormState = {
  reporter: "self" | "on_behalf";
  hazard: HazardId;
  needs: NeedId[];
  people: number;
  who: WhoId[];
  water: WaterId | null;
  rising: boolean;
  /** earthquake: can the people be heard? */
  heard: boolean;
  phone: string;
  text: string;
  pin: { lat: number; lng: number } | null;
};

export const EMPTY_FORM: FormState = {
  reporter: "self",
  hazard: "flood",
  needs: [],
  people: 1,
  who: [],
  water: null,
  rising: false,
  heard: false,
  phone: "",
  text: "",
  pin: null,
};

const label = <T extends { id: string; label: string }>(opts: T[], id: string) => opts.find((o) => o.id === id)?.label ?? id;

const phoneOk = (p: string) => /^0\d{8,9}$/.test(p.replace(/[\s-]/g, ""));
export const validPhone = (p: string) => phoneOk(p);

/** What is still missing before the request can be sent. Empty list = ready. */
export function missingFields(f: FormState): string[] {
  const out: string[] = [];
  if (f.needs.length === 0 && !f.text.trim()) out.push("เลือกสิ่งที่ต้องการ หรือพิมพ์/พูดสั้น ๆ");
  if (!f.pin && !validPhone(f.phone)) out.push("ปักหมุดตำแหน่ง หรือใส่เบอร์โทรอย่างน้อยหนึ่งอย่าง");
  return out;
}

/** One-line summary of the choices, shown above the send button. */
export function summarize(f: FormState): string {
  const parts = [label(HAZARD_OPTIONS, f.hazard)];
  if (f.needs.length) parts.push(f.needs.map((n) => label(NEED_OPTIONS, n)).join(", "));
  parts.push(`${f.people} คน`);
  if (f.who.length) parts.push(f.who.map((w) => label(WHO_OPTIONS, w)).join(", "));
  return parts.join(" · ");
}

/** The message text that goes to the backend (same shape the LINE bot sends). */
export function composeMessage(f: FormState): string {
  const lines: string[] = [];
  const head = [label(HAZARD_OPTIONS, f.hazard)];
  if (f.needs.length) head.push(f.needs.map((n) => label(NEED_OPTIONS, n)).join(", "));
  lines.push(head.join(" · "));
  const who = f.who.length ? ` (${f.who.map((w) => label(WHO_OPTIONS, w)).join(", ")})` : "";
  lines.push(`มี ${f.people} คน${who}`);
  if (f.hazard === "flood" && f.water) lines.push(`น้ำสูงระดับ${label(WATER_OPTIONS, f.water)}${f.rising ? " กำลังเพิ่มขึ้น" : ""}`);
  if (f.hazard === "earthquake" && f.heard) lines.push("ได้ยินเสียงตอบรับจากผู้ติดอยู่");
  if (f.reporter === "on_behalf") lines.push("แจ้งแทนผู้ประสบภัย");
  if (f.text.trim()) lines.push(f.text.trim());
  if (validPhone(f.phone)) lines.push(`เบอร์ติดต่อ: ${f.phone.replace(/[\s-]/g, "")}`);
  return lines.join("\n");
}

// ---------- fill the form from words (speech or pasted text) ----------

const has = (s: string, words: string[]) => words.some((w) => s.includes(w));

/**
 * Simple keyword reading. It only ever suggests: the person sees what was filled in and can change it.
 * (A real build should call the classify service; this keeps the prototype working with no network.)
 */
export function extractFromText(raw: string): { patch: Partial<FormState>; filled: string[] } {
  const s = raw.replace(/\s+/g, " ").trim();
  const patch: Partial<FormState> = {};
  const filled: string[] = [];
  if (!s) return { patch, filled };

  if (has(s, ["แผ่นดินไหว", "ตึกถล่ม", "ตึกร้าว", "ใต้ซาก", "อาคารถล่ม"])) patch.hazard = "earthquake";
  else if (has(s, ["ดินถล่ม", "ดินสไลด์", "โคลนถล่ม"])) patch.hazard = "landslide";
  else if (has(s, ["ไฟป่า", "ควันไฟ", "ไฟลาม"])) patch.hazard = "wildfire";
  else if (has(s, ["พายุ", "ลมแรง", "หลังคาปลิว"])) patch.hazard = "storm";
  else if (has(s, ["น้ำท่วม", "น้ำขึ้น", "น้ำเข้า", "น้ำสูง", "น้ำล้อม"])) patch.hazard = "flood";
  if (patch.hazard) filled.push(label(HAZARD_OPTIONS, patch.hazard));

  const needs: NeedId[] = [];
  if (has(s, ["ติดอยู่", "ออกไม่ได้", "ออกเองไม่ได้", "บนหลังคา", "ติดใต้"])) needs.push("trapped");
  if (has(s, ["เจ็บ", "บาดเจ็บ", "ป่วย", "เลือดออก", "หมดสติ", "หายใจไม่"])) needs.push("injured");
  if (has(s, ["อพยพ", "ย้ายออก", "ขอย้าย"])) needs.push("evacuate");
  if (has(s, ["หิว", "อาหาร", "น้ำดื่ม", "ข้าวสาร"])) needs.push("food");
  if (has(s, ["ยา", "ออกซิเจน", "ฉีดยา", "ล้างไต"]) && !has(s, ["ยาย"])) needs.push("medicine");
  if (has(s, ["ไฟช็อต", "ไฟรั่ว", "สายไฟ", "ไฟฟ้าดูด"])) needs.push("danger");
  if (needs.length) {
    patch.needs = needs;
    filled.push(...needs.map((n) => label(NEED_OPTIONS, n)));
  }

  const who: WhoId[] = [];
  if (has(s, ["เด็ก", "ทารก", "ขวบ", "ลูก"])) who.push("child");
  if (has(s, ["ผู้สูงอายุ", "ยาย", "คนแก่", "คุณตา", "คุณยาย"])) who.push("elderly");
  if (has(s, ["ติดเตียง", "นอนติดเตียง"])) who.push("bedridden");
  if (has(s, ["พิการ", "รถเข็น"])) who.push("disabled");
  if (has(s, ["ตั้งครรภ์", "ท้องแก่", "ท้อง "])) who.push("pregnant");
  if (who.length) {
    patch.who = who;
    filled.push(...who.map((w) => label(WHO_OPTIONS, w)));
  }

  // The water level mentioned LAST wins, so saying a new level later corrects an earlier one.
  const levels: [WaterId, string[]][] = [
    ["roof", ["มิดหลังคา", "ท่วมหลังคา", "ถึงหลังคา"]],
    ["chest", ["ระดับอก", "ถึงอก", "น้ำอก"]],
    ["waist", ["ระดับเอว", "ถึงเอว"]],
    ["knee", ["ถึงเข่า", "ระดับเข่า"]],
    ["ankle", ["ข้อเท้า"]],
  ];
  let bestAt = -1;
  for (const [id, words] of levels) {
    const at = Math.max(...words.map((w) => s.lastIndexOf(w)));
    if (at > bestAt) {
      bestAt = at;
      patch.water = id;
    }
  }
  if (patch.water) filled.push(`น้ำระดับ${label(WATER_OPTIONS, patch.water)}`);
  if (has(s, ["กำลังขึ้น", "เพิ่มขึ้น", "สูงขึ้น", "ขึ้นเร็ว"])) {
    patch.rising = true;
    filled.push("น้ำกำลังเพิ่มขึ้น");
  }

  const nums = [...s.matchAll(/(\d{1,3})\s*(?:คน|ชีวิต)/g)].map((m) => Number(m[1])).filter((n) => n > 0 && n < 200);
  if (nums.length) {
    patch.people = Math.max(...nums);
    filled.push(`${patch.people} คน`);
  }
  const ph = s.match(/0\d{1,2}[-\s]?\d{3}[-\s]?\d{3,4}/);
  if (ph && validPhone(ph[0])) {
    patch.phone = ph[0].replace(/[\s-]/g, "");
    filled.push(`เบอร์ ${patch.phone}`);
  }
  return { patch, filled };
}

// ---------- optional photos ----------

export const MAX_PHOTOS = 3;
export type Photo = { id: string; url: string; bytes: number };

/**
 * Shrinks a photo to at most 1280 px and re-encodes it as JPEG. Re-encoding drops the EXIF block (camera, GPS) so a
 * photo cannot leak a location the person did not choose to share. Photos are always optional.
 */
export async function shrinkPhoto(file: File): Promise<Photo> {
  if (!file.type.startsWith("image/")) throw new Error("เลือกได้เฉพาะไฟล์รูปภาพ");
  if (file.size > 15 * 1024 * 1024) throw new Error("รูปใหญ่เกินไป (เกิน 15 MB)");
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob: Blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("ย่อรูปไม่สำเร็จ"))), "image/jpeg", 0.72));
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, url: URL.createObjectURL(blob), bytes: blob.size };
}
