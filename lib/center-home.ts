import { PROVINCES, type Province } from "./th-provinces";

/** Where the command map opens for a centre: its province (or its own pin for an อำเภอ-level centre). */
export type CenterHome = {
  /** the centre id: the last map view is remembered per centre, so a กอ. never opens on another centre's view */
  key: string;
  province: Province | null;
  /** the centre's own pin, when it set one */
  point: [number, number] | null;
  /** an อำเภอ-level centre (area starts with "อ."): open on its pin, not the whole province */
  amphoe: boolean;
};

type CenterInfo = { id: string; name: string; area_name?: string | null; lat?: number | null; lng?: number | null };

/** "อ.บางปลาม้า จ.สุพรรณบุรี", "จังหวัดเชียงใหม่ (นำร่อง)" -> the province row; null when no province is named. */
export function provinceOf(...texts: (string | null | undefined)[]): Province | null {
  for (const t of texts) {
    if (!t) continue;
    // the name right after "จ." / "จังหวัด" wins; a bare name inside the text is the fallback (longest first: "นครราชสีมา" before shorter ones)
    const m = t.match(/(?:จ\.|จังหวัด)\s*([^\s()]+)/);
    if (m) {
      const hit = PROVINCES.find((p) => p.th === m[1]) ?? PROVINCES.find((p) => m[1].startsWith(p.th));
      if (hit) return hit;
    }
  }
  for (const t of texts) {
    if (!t) continue;
    const hit = [...PROVINCES].sort((a, b) => b.th.length - a.th.length).find((p) => t.includes(p.th));
    if (hit) return hit;
  }
  return null;
}

export function centerHome(c: CenterInfo | null | undefined): CenterHome | null {
  if (!c) return null;
  const province = provinceOf(c.area_name, c.name);
  const point: [number, number] | null = c.lat != null && c.lng != null ? [c.lat, c.lng] : null;
  if (!province && !point) return null;
  return { key: c.id, province, point, amphoe: /^\s*อ\./.test(c.area_name ?? "") };
}
