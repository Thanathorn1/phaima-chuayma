"use client";

import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Building2, MapPin, Search, Truck, X } from "lucide-react";
import { HAZARD_LABEL, urgencyInfo, VULNERABLE_LABEL } from "@/lib/labels";
import { CASE_STATUS_TH, caseTitle, UNIT_STATUS_TH, type CommandCase, type Unit } from "@/lib/command";
import type { PinRef } from "@/lib/pin-popup";
import { PROVINCES } from "@/lib/th-provinces";
import type { HazardType } from "@/lib/types";

/** What a suggestion does when picked: move the map to `points` and open `open`'s card. */
export type SearchPick = { kind: "case" | "unit" | "area" | "province"; id: string; points: [number, number][]; open?: PinRef };

type Hit = SearchPick & { title: string; sub: string; score: number; urgency?: number };

const GROUPS: { kind: Hit["kind"]; th: string; max: number }[] = [
  { kind: "case", th: "เคส", max: 5 },
  { kind: "unit", th: "หน่วย", max: 4 },
  { kind: "area", th: "อำเภอ / ตำบล (มีเคส)", max: 3 },
  { kind: "province", th: "จังหวัด", max: 3 },
];

/** lower case, no spaces, no "จังหวัด / จ. / อำเภอ / อ. / ตำบล / ต." in front, so "จ.สุพรรณ" finds สุพรรณบุรี */
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/^(จังหวัด|จ\.|อำเภอ|อ\.|ตำบล|ต\.|เขต|แขวง)/, "");

/** a match in the main field counts a little more; no match stays 0 */
const main = (s: number) => (s > 0 ? s + 1 : 0);

/** 3 = starts with, 2 = a word starts with, 1 = anywhere, 0 = no match */
function score(q: string, text: string | null | undefined): number {
  if (!text) return 0;
  const t = norm(text);
  if (!t) return 0;
  if (t.startsWith(q)) return 3;
  const i = t.indexOf(q);
  if (i < 0) return 0;
  return /[·,\s(]/.test(text.charAt(i - 1)) ? 2 : 1;
}

const hz = (h: string) => HAZARD_LABEL[h as HazardType] ?? h;
const vu = (v: string) => VULNERABLE_LABEL[v] ?? v;

/** Case codes read "จังหวัด · อำเภอ · ตำบล · 001": the place names, without the running number. */
const codeParts = (code: string | null) => (code ?? "").split("·").map((s) => s.trim()).filter((s) => s && !/^\d+$/.test(s));

function search(qRaw: string, cases: CommandCase[], units: Unit[]): Hit[] {
  const q = norm(qRaw);
  if (!q) return [];
  const hits: Hit[] = [];
  const pt = (lat: number | null, lng: number | null): [number, number][] => (lat !== null && lng !== null ? [[lat, lng]] : []);

  for (const c of cases) {
    const title = caseTitle(c, hz, vu);
    const helpers = units.filter((u) => u.jobs.some((j) => j.case_id === c.id)).map((u) => u.name);
    // the case's own words first (code, title), then what was reported, then who is on it
    const s = Math.max(
      main(score(q, c.code)),
      main(score(q, title)),
      score(q, c.summary),
      score(q, c.raw_message),
      score(q, c.address),
      score(q, hz(c.hazard_type)),
      ...(c.vulnerable ?? []).map((v) => score(q, vu(v))),
      score(q, CASE_STATUS_TH[c.status]),
      ...helpers.map((n) => score(q, n)),
    );
    if (s > 0) {
      const where = c.code ?? c.address ?? "";
      hits.push({ kind: "case", id: c.id, title, sub: `${where}${where ? " · " : ""}${CASE_STATUS_TH[c.status] ?? c.status}`, points: pt(c.lat, c.lng), open: { kind: "case", id: c.id }, score: s + c.urgency / 10, urgency: c.urgency });
    }
  }

  for (const u of units) {
    const s = Math.max(main(score(q, u.name)), score(q, u.org_name), score(q, u.zone), score(q, u.kind), score(q, UNIT_STATUS_TH[u.status]));
    if (s > 0) {
      const pts: [number, number][] = [...pt(u.lat, u.lng), ...u.jobs.filter((j) => j.position).map((j) => [j.position!.lat, j.position!.lng] as [number, number])];
      const jobs = u.jobs.filter((j) => !["completed", "declined", "cancelled"].includes(j.status)).length;
      hits.push({ kind: "unit", id: u.id, title: u.name, sub: `${UNIT_STATUS_TH[u.status] ?? u.status}${u.capacity?.label ? ` · ${u.capacity.label}` : ""}${jobs ? ` · ${jobs} งาน` : ""}`, points: pts, open: { kind: "unit", id: u.id }, score: s });
    }
  }

  // อำเภอ / ตำบล: the names in the case codes (2nd and 3rd part), with the cases there
  const provinceNames = new Set(PROVINCES.map((p) => p.th));
  const areas = new Map<string, { name: string; level: "อ." | "ต."; province: string; pts: [number, number][]; n: number }>();
  for (const c of cases) {
    const [prov, amphoe, tambon] = codeParts(c.code);
    for (const [name, level] of [[amphoe, "อ."], [tambon, "ต."]] as const) {
      if (!name || provinceNames.has(name)) continue;
      const key = `${level}${name}|${prov}`;
      const a = areas.get(key) ?? { name, level, province: prov ?? "", pts: [], n: 0 };
      a.n++;
      a.pts.push(...pt(c.lat, c.lng));
      areas.set(key, a);
    }
  }
  for (const [key, a] of areas) {
    const s = score(q, a.name);
    if (s > 0 && a.pts.length) hits.push({ kind: "area", id: key, title: `${a.level} ${a.name}`, sub: `${a.n} เคส${a.province ? ` · จ.${a.province}` : ""}`, points: a.pts, score: s });
  }

  for (const p of PROVINCES) {
    const s = Math.max(score(q, p.th), score(q, p.en));
    if (s > 0) {
      const n = cases.filter((c) => codeParts(c.code)[0] === p.th).length;
      const [south, west, north, east] = p.bbox;
      hits.push({ kind: "province", id: p.th, title: `จ.${p.th}`, sub: `${p.en}${n ? ` · ${n} เคส` : ""}`, points: [[south, west], [north, east]], score: s + (n ? 0.5 : 0) });
    }
  }

  return GROUPS.flatMap((g) =>
    hits
      .filter((h) => h.kind === g.kind)
      .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "th"))
      .slice(0, g.max),
  );
}

/** The typed text in bold inside a suggestion, so it is clear why it matched. */
function Marked({ text, q }: { text: string; q: string }) {
  const t = q.trim();
  const i = t ? text.toLowerCase().indexOf(t.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + t.length)}</mark>
      {text.slice(i + t.length)}
    </>
  );
}

const ICON = { case: MapPin, unit: Truck, area: MapPin, province: Building2 } as const;

/**
 * Search bar of /command, like Google: type and suggestions appear under the box, grouped into cases, units, the
 * อำเภอ / ตำบล that have cases, and the 77 provinces (lib/th-provinces.ts). Picking one moves the map there (a
 * province fits the whole province) and opens the case / unit card. Arrow keys + Enter work, Escape closes.
 */
export function CommandSearch({ cases, units, onPick }: { cases: CommandCase[]; units: Unit[]; onPick: (p: SearchPick) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLInputElement>(null);
  const listId = useId();
  const hits = useMemo(() => search(q, cases, units), [q, cases, units]);
  const showHint = open && !q.trim();
  const showList = open && !!q.trim();

  function pick(h: Hit) {
    onPick({ kind: h.kind, id: h.id, points: h.points, open: h.open });
    setQ(h.title);
    setOpen(false);
    box.current?.blur();
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!hits.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % hits.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a - 1 + hits.length) % hits.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      pick(hits[Math.min(active, hits.length - 1)]);
    }
  }

  return (
    <div className="cs" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOpen(false)}>
      <div className="cs-box">
        <Search size={20} aria-hidden />
        <input
          ref={box}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && hits[active] ? `${listId}-${active}` : undefined}
          aria-label="ค้นหาเคส หน่วย อำเภอ หรือจังหวัด"
          placeholder="ค้นหาเคส หน่วย อำเภอ จังหวัด…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          autoComplete="off"
          enterKeyHint="search"
        />
        {q && (
          <button
            type="button"
            className="cs-clear"
            aria-label="ล้างคำค้นหา"
            onClick={() => {
              setQ("");
              setActive(0);
              box.current?.focus();
            }}
          >
            <X size={18} aria-hidden />
          </button>
        )}
      </div>

      {showHint && (
        <div className="cs-pop cs-hint" role="note">
          <b>พิมพ์เพื่อค้นหา แล้วแผนที่จะเลื่อนไปให้</b>
          <span>รหัสเคส หรือสิ่งที่ผู้แจ้งเขียน (เช่น ติดเตียง, น้ำถึงอก)</span>
          <span>ชื่อหน่วย หรือสถานะ (เช่น กู้ภัย, พร้อม, ขัดข้อง)</span>
          <span>อำเภอ ตำบล หรือจังหวัด (เช่น บางปลาม้า, สุพรรณบุรี)</span>
        </div>
      )}

      {showList && (
        <ul className="cs-pop cs-list" id={listId} role="listbox" aria-label="ผลการค้นหา">
          {/* one string, so the TH/EN switch (lib/i18n) can match it as a whole */}
          {hits.length === 0 && <li className="cs-none">{`ไม่พบ “${q.trim()}” ลองพิมพ์ชื่ออำเภอ จังหวัด หรือชื่อหน่วย`}</li>}
          {hits.map((h, i) => {
            const g = GROUPS.find((x) => x.kind === h.kind)!;
            // hits come grouped (see search()): a header above the first one of each group
            const head = i === 0 || hits[i - 1].kind !== h.kind ? <li className="cs-group" role="presentation" key={`g-${g.kind}`}>{g.th}</li> : null;
            const Icon = ICON[h.kind];
            const u = h.urgency != null ? urgencyInfo(h.urgency) : null;
            return [
              head,
              <li
                key={`${h.kind}-${h.id}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={`cs-opt${i === active ? " on" : ""}`}
                // mousedown, not click: picking must happen before the input's blur closes the list
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(h);
                }}
                onMouseEnter={() => setActive(i)}
              >
                {u ? <span className={`cc-tag ${u.cls}`}>{u.word}</span> : <Icon size={18} aria-hidden />}
                <span className="cs-txt">
                  <b><Marked text={h.title} q={q} /></b>
                  <small><Marked text={h.sub} q={q} /></small>
                </span>
              </li>,
            ];
          })}
        </ul>
      )}
    </div>
  );
}
