"use client";
import { useEffect, useMemo, useState } from "react";
import { FileDown } from "lucide-react";
import { CASE_STATUS_TH, CommandError, type CaseStatus } from "@/lib/command";
import { HAZARD_LABEL, urgencyInfo } from "@/lib/labels";
import { bangkokDate, lastDays, minutesTh, openBreakdown, outcomeTh, periodTh, stampTh, type ReportSummary, type SummaryFetcher } from "@/lib/report-summary";
import type { HazardType } from "@/lib/types";
import "./command.css";
import "./panels.css";

const PRESETS = [
  { key: "today", label: "วันนี้", days: 1 },
  { key: "7", label: "7 วันล่าสุด", days: 7 },
  { key: "30", label: "30 วันล่าสุด", days: 30 },
] as const;

const hazardTh = (h: string) => HAZARD_LABEL[h as HazardType] ?? h;
const byCount = (r: Record<string, number>) => Object.entries(r).sort((a, b) => b[1] - a[1]);

/**
 * Summary report: how many cases are left, how many were helped, and the breakdowns, for the dates picked.
 * "Left" is every case open right now (the API does not limit it by date); the other numbers follow the dates.
 */
export function SummaryReport({ loadSummary, reloadKey }: { loadSummary: SummaryFetcher; reloadKey: number }) {
  const [range, setRange] = useState(() => lastDays(1));
  const [data, setData] = useState<{ range: { from: string; to: string }; summary: ReportSummary } | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const { from, to } = range;
  const badRange = !from || !to || from > to;

  useEffect(() => {
    if (badRange) return;
    let alive = true;
    const t = setTimeout(() => {
      setBusy(true);
      loadSummary(from, to)
        .then((summary) => {
          if (!alive) return;
          setData({ range: { from, to }, summary });
          setErr("");
        })
        .catch((e) => alive && setErr(e instanceof CommandError ? e.thai : "โหลดรายงานไม่สำเร็จ"))
        .finally(() => alive && setBusy(false));
    }, 0);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [from, to, badRange, loadSummary, reloadKey]);

  const s = data?.summary ?? null;
  const open = useMemo(() => (s ? openBreakdown(s.open_cases) : null), [s]);
  const today = bangkokDate(new Date());
  const activePreset = PRESETS.find((p) => {
    const r = lastDays(p.days);
    return r.from === from && r.to === to;
  })?.key;

  async function exportWord() {
    if (!data) return;
    setExporting(true);
    try {
      const { downloadReportDocx } = await import("@/lib/report-docx");
      await downloadReportDocx(data.summary, data.range);
    } catch {
      setErr("สร้างไฟล์ Word ไม่สำเร็จ ลองใหม่อีกครั้ง");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="sr">
      <div className="sr-range" role="group" aria-label="ช่วงวันที่">
        {PRESETS.map((p) => (
          <button key={p.key} type="button" className="rp-chip" aria-pressed={activePreset === p.key} onClick={() => setRange(lastDays(p.days))}>{p.label}</button>
        ))}
        <label className="sr-date"><span>ตั้งแต่</span><input type="date" value={from} max={today} onChange={(e) => setRange({ from: e.target.value, to })} /></label>
        <label className="sr-date"><span>ถึง</span><input type="date" value={to} max={today} onChange={(e) => setRange({ from, to: e.target.value })} /></label>
        <button type="button" className="cc-btn primary sr-export" disabled={!data || busy || exporting} onClick={exportWord}>
          <FileDown size={18} aria-hidden /> {exporting ? "กำลังสร้างไฟล์…" : "ดาวน์โหลดเป็น Word"}
        </button>
      </div>

      {badRange && <p className="cc-err" role="alert">เลือกวันที่เริ่มต้นและวันที่สิ้นสุดให้ถูกต้อง (วันเริ่มต้องไม่เกินวันสิ้นสุด)</p>}
      {err && <p className="cc-err" role="alert">{err}</p>}
      {!s && !err && !badRange && <p className="cc-note">กำลังโหลดรายงาน…</p>}

      {s && open && (
        <div className={busy ? "sr-body busy" : "sr-body"} aria-busy={busy}>
          <p className="cc-meta">
            {s.center ? `${s.center} · ` : ""}ช่วงวันที่ {periodTh(data!.range.from, data!.range.to)}
          </p>

          <ul className="sr-cards" aria-label="สรุปจำนวนเคส">
            <li className={s.open_cases.length ? "left" : ""}>
              <span className="sr-label">เคสที่เหลือ</span>
              <b>{s.open_cases.length}</b>
              <small>รอหน่วย {open.waiting} · รอยืนยัน {open.offered} · กำลังช่วย {open.working}</small>
              <small className="sr-fine">นับทุกเคสที่ยังเปิดอยู่ตอนนี้</small>
            </li>
            <li className="done">
              <span className="sr-label">ช่วยเหลือแล้ว</span>
              <b>{s.totals.closed}</b>
              <small>ผู้ได้รับความช่วยเหลือ {s.totals.people_helped} คน</small>
            </li>
            <li>
              <span className="sr-label">ได้รับแจ้ง</span>
              <b>{s.totals.received}</b>
              <small>หน่วยรับงาน {s.totals.taken} · รวมเคสซ้ำ {s.totals.merged}</small>
            </li>
          </ul>

          <div className="sr-grid">
            <Block title="ตามประเภทภัย" head={["ภัย", "เคส"]} rows={byCount(s.by_hazard).map(([k, n]) => [hazardTh(k), String(n)])} />
            <Block
              title="ตามความด่วน"
              head={["ความด่วน", "เคส"]}
              rows={Object.entries(s.by_urgency).sort((a, z) => Number(z[0]) - Number(a[0])).map(([k, n]) => [`${k} ${urgencyInfo(Number(k)).word}`, String(n)])}
            />
            <Block title="ผลการช่วยเหลือ" head={["ผล", "เคส"]} rows={byCount(s.by_outcome).map(([k, n]) => [outcomeTh(k), String(n)])} />
          </div>

          <Block
            title="ผลงานรายหน่วย"
            head={["หน่วย", "รับงาน", "ปฏิเสธ", "ขัดข้อง", "เฉลี่ยรับงาน→ถึง"]}
            rows={s.by_unit.map((u) => [u.team, String(u.taken), String(u.declined), String(u.problems), minutesTh(u.avg_min_accept_to_arrive)])}
            wide
          />
          <Block
            title={`เคสที่ยังเปิดอยู่ (${s.open_cases.length})`}
            head={["เคส", "ภัย", "ความด่วน", "สถานะ", "หน่วย"]}
            rows={s.open_cases.map((c) => [c.code ?? "-", hazardTh(c.hazard_type), `${c.urgency} ${urgencyInfo(c.urgency).word}`, CASE_STATUS_TH[c.status as CaseStatus] ?? c.status, c.units.join(", ") || "-"])}
            wide
            text
          />
          <p className="cc-note small">พิมพ์โดย {s.printed_by ?? "-"} · สร้างเมื่อ {stampTh(s.generated_at)}</p>
        </div>
      )}
    </div>
  );
}

function Block({ title, head, rows, wide = false, text = false }: { title: string; head: string[]; rows: string[][]; wide?: boolean; text?: boolean }) {
  return (
    <section className={`sr-block${wide ? " wide" : ""}`}>
      <h2>{title}</h2>
      {rows.length === 0 ? (
        <p className="cc-note">ไม่มีข้อมูลในช่วงนี้</p>
      ) : (
        <div className="sr-scroll">
          <table className={`ud-table${text ? " text" : ""}`}>
            <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}</tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
