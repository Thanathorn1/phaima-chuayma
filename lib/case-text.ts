import type { Case } from "./types";

type TextCase = Pick<Case, "summary" | "raw_message" | "reporter_contact" | "address" | "lat" | "lng">;

/** Debug text from the classifier ("keyword", "urgency 4", "gemini ...") must not be shown as a title. */
const DEBUG_SUMMARY = /urgency|keyword|gemini/i;

const firstLine = (s: string | null) => s?.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? null;

/** Title: the summary, unless it is debug text. Then the first line of what the reporter wrote. */
export function caseTitle(c: TextCase): string {
  const summary = c.summary?.trim();
  if (summary && !DEBUG_SUMMARY.test(summary)) return summary;
  return firstLine(c.raw_message) ?? "ไม่มีรายละเอียด";
}

/** Phone: reporter_contact, or the "เบอร์ติดต่อ: 0xxxxxxxxx" line of the LINE message while the API lacks the field. */
export function reporterPhone(c: TextCase): string | null {
  if (c.reporter_contact?.trim()) return c.reporter_contact.trim();
  const m = c.raw_message?.match(/เบอร์ติดต่อ\s*[:：]\s*([+\d][\d\s-]{6,})/);
  return m ? m[1].trim() : null;
}

export const hasCoords = (c: TextCase) => c.lat != null && c.lng != null;
export const coordsText = (c: TextCase) => (hasCoords(c) ? `${c.lat!.toFixed(5)}, ${c.lng!.toFixed(5)}` : null);

/** One-line place for lists: address, else coordinates, else a plain "no location". */
export const caseWhere = (c: TextCase) => c.address ?? (hasCoords(c) ? `${c.lat!.toFixed(4)}, ${c.lng!.toFixed(4)}` : "ไม่ระบุตำแหน่ง");
