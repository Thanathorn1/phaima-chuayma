// Thai -> English for the whole dashboard, without touching the pages: Thai stays the source text in the code, and
// when someone taps EN the text on screen is swapped using the dictionary in ./en.ts (same idea as line/public/i18n.js).
// A string with no entry simply stays Thai. Find the missing ones with: node scripts/i18n-missing.cjs
import { EXACT, TEMPLATES } from "./en";

export type Lang = "th" | "en";
/** same key and ?lang= as the LINE pages (line/public/i18n.js), so one choice follows the person */
export const LANG_KEY = "phaimaLang";

const TH = /[฀-๿]/;
export const hasThai = (s: string) => TH.test(s);

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** `{}` in the Thai = a value filled in at runtime; the English says where it goes with {0}, {1}, … */
const COMPILED: { re: RegExp; en: string; lit: number }[] = TEMPLATES.map(([th, en]) => ({
  re: new RegExp("^" + th.split("{}").map(esc).join("([\\s\\S]+?)") + "$"),
  en,
  lit: th.replace(/\{\}/g, "").length,
}))
  // the most specific (most fixed text) first
  .sort((a, b) => b.lit - a.lit);

const MONTHS: [string, string][] = [
  ["มกราคม", "January"], ["กุมภาพันธ์", "February"], ["มีนาคม", "March"], ["เมษายน", "April"],
  ["พฤษภาคม", "May"], ["มิถุนายน", "June"], ["กรกฎาคม", "July"], ["สิงหาคม", "August"],
  ["กันยายน", "September"], ["ตุลาคม", "October"], ["พฤศจิกายน", "November"], ["ธันวาคม", "December"],
  ["ม.ค.", "Jan"], ["ก.พ.", "Feb"], ["มี.ค.", "Mar"], ["เม.ย.", "Apr"], ["พ.ค.", "May"], ["มิ.ย.", "Jun"],
  ["ก.ค.", "Jul"], ["ส.ค.", "Aug"], ["ก.ย.", "Sep"], ["ต.ค.", "Oct"], ["พ.ย.", "Nov"], ["ธ.ค.", "Dec"],
];
const MONTH_RE = new RegExp(`(\\d{1,2}) (${MONTHS.map(([m]) => esc(m)).join("|")})(?: (?:พ\\.ศ\\. )?(\\d{4}|\\d{2}))?`, "g");
const MONTH_EN = new Map(MONTHS);

/** dates the browser wrote in Thai (toLocaleString("th-TH")): Buddhist year -> AD, Thai month -> English */
function dates(s: string): string {
  return s
    .replace(MONTH_RE, (_m, d: string, mon: string, y?: string) => {
      let year = "";
      if (y) {
        const n = Number(y);
        year = " " + (y.length === 4 ? (n > 2400 ? n - 543 : n) : (n + 2500 - 543) % 100).toString().padStart(2, "0");
      }
      return `${d} ${MONTH_EN.get(mon)}${year}`;
    })
    .replace(/(\d{1,2}[:.]\d{2}) ?น\./g, "$1");
}

const memo = new Map<string, string>();

/** English for one piece of Thai text; Thai stays when there is no entry. */
export function toEnglish(text: string): string {
  if (!hasThai(text)) return text;
  const hit = memo.get(text);
  if (hit !== undefined) return hit;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
  const out = m[1] + core(m[2]) + m[3];
  if (memo.size > 5000) memo.clear();
  memo.set(text, out);
  return out;
}

function core(s: string, depth = 0): string {
  if (!hasThai(s)) return s;
  const exact = EXACT[s] ?? EXACT[s.replace(/\s+/g, " ")];
  if (exact !== undefined) return exact;
  // a piece that starts or ends with the " · " joiner (text split across React nodes): translate the rest
  const joint = /^(·\s*)([\s\S]+)$/.exec(s) ?? /^([\s\S]+?)(\s*·)$/.exec(s);
  if (joint) {
    return s.startsWith("·") ? joint[1] + core(joint[2], depth) : core(joint[1], depth) + joint[2];
  }
  // a template wins only when it leaves no Thai; otherwise try the parts first and keep it as a fallback
  let fallback: string | null = null;
  if (depth < 3) {
    for (const t of COMPILED) {
      const m = t.re.exec(s);
      if (!m) continue;
      const en = t.en.replace(/\{(\d+)\}/g, (_x, i: string) => core(m[Number(i) + 1] ?? "", depth + 1));
      if (!hasThai(en)) return en;
      fallback ??= en;
    }
    // lines and " · " parts one by one (lists joined in code)
    for (const sep of ["\n", " · ", " – ", ": ", ", "]) {
      if (s.includes(sep)) {
        const parts = s.split(sep);
        const en = parts.map((p) => toEnglishPart(p, depth + 1));
        if (en.some((p, i) => p !== parts[i])) return en.join(sep);
      }
    }
  }
  return fallback ?? dates(s);
}

function toEnglishPart(p: string, depth: number): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(p)!;
  return m[1] + core(m[2], depth) + m[3];
}
