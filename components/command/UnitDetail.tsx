"use client";
import { useState } from "react";
import { ChevronDown, ChevronLeft, History, ImageIcon } from "lucide-react";
import { chatTime } from "@/lib/chat-core";
import { caseTitle, equipTh, JOB_STATUS_TH, UNIT_KIND_TH, UNIT_STATUS_TH, type CommandCase, type Unit } from "@/lib/command";
import { OUTCOMES } from "@/lib/dispatch";
import { HAZARD_LABEL, VULNERABLE_LABEL } from "@/lib/labels";
import type { UnitHistoryLoader, UnitJobRow } from "@/lib/unit-history";
import type { HazardType } from "@/lib/types";
import { PhotoViewer } from "./PhotoViewer";
import "./command.css";
import "./panels.css";

const outcomeTh = (k: string | null) => (k ? OUTCOMES.find((o) => o.key === k)?.th ?? k : null);

/** One unit: how many people, how much equipment, the jobs it has now, and (on a button) every case it has worked on. */
export function UnitDetail({
  unit,
  loadHistory,
  openCaseIds,
  cases = [],
  onOpenCase,
  onBack,
}: {
  unit: Unit;
  loadHistory?: UnitHistoryLoader;
  /** ids of the cases that are still open, so their rows can open the case in the panel */
  openCaseIds: Set<string>;
  /** open cases, to say where a unit on a job is helping */
  cases?: CommandCase[];
  onOpenCase: (caseId: string) => void;
  onBack: () => void;
}) {
  const [history, setHistory] = useState<UnitJobRow[] | null>(null);
  const [shown, setShown] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [baseOpen, setBaseOpen] = useState(false);
  const [baseBig, setBaseBig] = useState(false);
  const cap = unit.capacity;

  async function toggleHistory() {
    if (shown) {
      setShown(false);
      return;
    }
    setShown(true);
    if (history || !loadHistory) return;
    setLoading(true);
    setErr("");
    try {
      setHistory(await loadHistory(unit.id));
    } catch {
      setErr("โหลดประวัติไม่สำเร็จ ลองใหม่อีกครั้ง");
      setShown(false);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="cc-panel" aria-labelledby="unit-h">
      <header className="cc-panel-h">
        <button type="button" className="cc-icon" onClick={onBack} aria-label="กลับไปรายชื่อหน่วย"><ChevronLeft size={20} /></button>
        <h2 id="unit-h">{unit.name}</h2>
        <span className={`cc-st s-${unit.status}`}>{UNIT_STATUS_TH[unit.status] ?? unit.status}</span>
      </header>
      <p className="cc-meta">
        {[unit.org_name, unit.kind ? UNIT_KIND_TH[unit.kind] ?? unit.kind : null, unit.zone].filter(Boolean).join(" · ") || "ไม่มีข้อมูลต้นสังกัด"}
        {unit.lat === null ? " · ยังไม่ปักฐาน" : ""}
      </p>

      <h3 className="cc-h3">ฐานของหน่วย</h3>
      {unit.base_photo_url ? (
        <>
          <button type="button" className={`cc-btn big ci-toggle${baseOpen ? " on" : ""}`} aria-expanded={baseOpen} aria-controls={`ud-base-${unit.id}`} onClick={() => setBaseOpen((o) => !o)}>
            <ImageIcon size={18} aria-hidden /> {baseOpen ? "ซ่อนรูปฐาน" : "ดูรูปฐาน"}
            <ChevronDown size={18} aria-hidden className="ci-chev" />
          </button>
          {baseOpen && (
            <figure className="ud-base ci" id={`ud-base-${unit.id}`}>
              <button type="button" className="ci-thumb" onClick={() => setBaseBig(true)} aria-label="ดูรูปฐานขนาดใหญ่">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
                <img src={unit.base_photo_url} alt={`รูปฐานของ ${unit.name}`} />
              </button>
              <figcaption>{unit.base_photo_at ? `หน่วยอัปเดตรูปเมื่อ ${chatTime(unit.base_photo_at)}` : "รูปที่หน่วยถ่ายไว้"} · แตะรูปเพื่อดูเต็มจอ</figcaption>
            </figure>
          )}
          {baseBig && <PhotoViewer src={unit.base_photo_url} alt={`รูปฐานของ ${unit.name}`} caption={unit.base_photo_at ? `${unit.name} · ${chatTime(unit.base_photo_at)}` : unit.name} onClose={() => setBaseBig(false)} />}
        </>
      ) : (
        <p className="cc-note">หน่วยยังไม่ได้ถ่ายรูปฐาน</p>
      )}

      <h3 className="cc-h3">กำลังคน</h3>
      {cap && cap.people_total !== null ? (
        <ul className="ud-stats" aria-label="กำลังคน">
          <li><b>{cap.people_total}</b><span>ทั้งหมด</span></li>
          <li><b>{cap.people_out}</b><span>ออกงาน</span></li>
          <li className="ok"><b>{cap.people_left ?? Math.max(0, cap.people_total - cap.people_out)}</b><span>เหลือ</span></li>
        </ul>
      ) : (
        <p className="cc-note">ยังไม่ระบุจำนวนคน</p>
      )}

      <h3 className="cc-h3">อุปกรณ์</h3>
      {cap && cap.equipment.length > 0 ? (
        <table className="ud-table">
          <thead><tr><th scope="col">รายการ</th><th scope="col">ทั้งหมด</th><th scope="col">ใช้อยู่</th><th scope="col">เหลือ</th></tr></thead>
          <tbody>
            {cap.equipment.map((e) => (
              <tr key={e.item} className={e.left <= 0 ? "none" : ""}>
                <th scope="row">{equipTh(e.item)}</th>
                <td>{e.total}</td>
                <td>{e.in_use}</td>
                <td><b>{e.left}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="cc-note">ยังไม่ระบุอุปกรณ์</p>
      )}

      <h3 className="cc-h3">กำลังทำเคสอยู่</h3>
      {unit.jobs.length === 0 && <p className="cc-note">ตอนนี้ไม่มีงาน</p>}
      <ul className="ud-jobs">
        {unit.jobs.map((j) => {
          // where the unit is helping: the case title and address, not only its code
          const c = cases.find((x) => x.id === j.case_id);
          const where = c?.address ?? (c && c.lat !== null && c.lng !== null ? `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}` : null);
          return (
            <li key={j.dispatch_id}>
              <span>
                <b>{c ? caseTitle(c, (h) => HAZARD_LABEL[h as HazardType] ?? h, (v) => VULNERABLE_LABEL[v] ?? v) : j.case_code ?? "เคส"}</b>
                <small className="ud-where">{where ?? "ไม่มีที่อยู่"}{c?.code ? ` · ${c.code}` : ""}</small>
                <small>{JOB_STATUS_TH[j.status] ?? j.status}{j.label ? ` · ${j.label}` : ""}</small>
              </span>
              {openCaseIds.has(j.case_id) && <button type="button" className="cc-btn" onClick={() => onOpenCase(j.case_id)}>เปิดเคส</button>}
            </li>
          );
        })}
      </ul>

      {loadHistory && (
        <>
          <button type="button" className={`cc-btn big${shown ? " on" : ""}`} aria-expanded={shown} onClick={toggleHistory} disabled={loading}>
            <History size={18} aria-hidden /> {loading ? "กำลังโหลด…" : shown ? "ซ่อนเคสที่ทำไปแล้ว" : "ดูเคสที่หน่วยนี้ทำไปบ้าง"}
          </button>
          {err && <p className="cc-err" role="alert">{err}</p>}
          {shown && history && (
            history.length === 0 ? (
              <p className="cc-note">หน่วยนี้ยังไม่เคยได้รับงาน</p>
            ) : (
              <ol className="ud-hist" aria-label="เคสที่หน่วยนี้ทำ">
                {history.map((h) => {
                  const c = h.case;
                  const canOpen = c ? openCaseIds.has(c.id) : false;
                  const inner = (
                    <>
                      <span className="ud-hist-t">{c?.summary ?? c?.code ?? "เคส"}</span>
                      <small>
                        {c?.code ? `${c.code} · ` : ""}
                        {c ? `${HAZARD_LABEL[c.hazard_type as HazardType] ?? c.hazard_type} · ` : ""}
                        {JOB_STATUS_TH[h.status] ?? h.status}
                        {outcomeTh(h.outcome) ? ` · ${outcomeTh(h.outcome)}` : ""}
                        {` · ${chatTime(h.completed_at ?? h.created_at)}`}
                      </small>
                    </>
                  );
                  return (
                    <li key={h.id}>
                      {canOpen ? <button type="button" className="ud-hist-row" onClick={() => onOpenCase(c!.id)}>{inner}</button> : <div className="ud-hist-row">{inner}</div>}
                    </li>
                  );
                })}
              </ol>
            )
          )}
        </>
      )}
    </section>
  );
}
