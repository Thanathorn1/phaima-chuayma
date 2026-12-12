"use client";

import { useState } from "react";
import { Check, GitMerge, MapPin, Phone, X } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { caseTitle } from "@/lib/case-text";
import type { MergeSuggestionRow } from "@/lib/duplicates";
import { fmtTime } from "@/lib/geo";
import { Sheet } from "./Sheets";

type Side = NonNullable<MergeSuggestionRow["case_a"]>;

function CaseSide({ label, c }: { label: string; c: Side | null | undefined }) {
  if (!c) return <div className="dupside muted">ไม่พบข้อมูลเคส</div>;
  return (
    <div className="dupside">
      <span className="sh">{label}</span>
      <b className="duptitle">{caseTitle({ ...c, summary: c.summary ?? null, raw_message: c.raw_message ?? null, reporter_contact: c.reporter_contact ?? null })}</b>
      <span className="row">
        <MapPin size={16} aria-hidden />
        {c.address ?? (c.lat != null && c.lng != null ? `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}` : "ไม่ระบุตำแหน่ง")}
      </span>
      <span className="muted">
        แจ้งเมื่อ {fmtTime(c.created_at)} · {c.people_count != null ? `${c.people_count} คน` : "ไม่ทราบจำนวนคน"}
      </span>
      {c.reporter_contact && (
        <span className="row">
          <Phone size={16} aria-hidden />
          <span className="num">{c.reporter_contact}</span>
        </span>
      )}
    </div>
  );
}

/**
 * Staff decide whether two reports are the same household. The system only suggests: merging wrongly hides a family from
 * the queue (worse than a duplicate), so a person always confirms, and a merge can be undone from the merged case.
 */
export function DuplicateReview({
  rows,
  isLeader,
  online,
  error,
  onChanged,
  notify,
}: {
  rows: MergeSuggestionRow[];
  isLeader: boolean;
  online: boolean;
  error: string | null;
  onChanged: () => void;
  notify: (m: string, err?: boolean) => void;
}) {
  const [confirm, setConfirm] = useState<MergeSuggestionRow | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function decide(row: MergeSuggestionRow, kind: "merge" | "reject") {
    setBusy(row.id);
    try {
      await (kind === "merge" ? api.confirmMerge(row.id) : api.rejectMerge(row.id));
      notify(kind === "merge" ? "รวมเคสแล้ว (ยกเลิกการรวมได้จากเคสที่ถูกรวม)" : "บันทึกแล้ว: ไม่ใช่เคสเดียวกัน");
      setConfirm(null);
      onChanged();
    } catch (e) {
      notify(e instanceof ApiError ? e.thai : "ทำรายการไม่สำเร็จ", true);
      if (e instanceof ApiError && e.status === 409) onChanged();
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="dupview">
      <div className="dupintro">
        <b>ตรวจเคสซ้ำ · {rows.length} รายการ</b>
        <span className="muted">ระบบเสนอว่าเคสไหนอาจเป็นเหตุเดียวกัน ให้คนตัดสินเสมอ เพราะรวมผิดอันตรายกว่าไม่รวม</span>
      </div>
      {error && <div className="errbar">{error}</div>}
      {rows.length === 0 && <div className="empty">ไม่มีเคสที่ต้องตรวจ</div>}
      {rows.map((r) => (
        <article key={r.id} className="dupcard" aria-label="เคสที่อาจซ้ำกัน">
          <div className="dupfacts">
            {/* the backend may already list the distance among its reasons: do not say it twice */}
            {!r.match_reasons.some((m) => m.startsWith("ห่างกัน")) && <span className="tag">{r.distance_m != null ? `ห่างกัน ${r.distance_m} ม.` : "ไม่ทราบระยะ"}</span>}
            <span className="tag">ส่งห่างกัน {r.time_diff_min} นาที</span>
            {r.match_reasons.map((m) => (
              <span key={m} className="tag capwarn">
                {m}
              </span>
            ))}
          </div>
          <div className="dupsides">
            <CaseSide label="เคสเดิม (เก็บไว้)" c={r.case_a} />
            <CaseSide label="เคสใหม่ (จะรวมเข้าเคสเดิม)" c={r.case_b} />
          </div>
          {isLeader ? (
            <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
              <button className="btn sec big grow" disabled={!online || busy === r.id} onClick={() => decide(r, "reject")}>
                <X size={20} aria-hidden />
                ไม่ใช่เคสเดียวกัน
              </button>
              <button className="btn pri big grow" disabled={!online || busy === r.id} onClick={() => setConfirm(r)}>
                <GitMerge size={20} aria-hidden />
                รวมเป็นเคสเดียว
              </button>
            </div>
          ) : (
            <div className="muted">หัวหน้าทีมเป็นคนตัดสิน</div>
          )}
        </article>
      ))}

      {confirm && (
        <Sheet title="รวมเป็นเคสเดียว?" onClose={() => setConfirm(null)} sub="ตรวจให้แน่ใจว่าเป็นบ้านหรือครอบครัวเดียวกัน">
          <div className="dupsides">
            <CaseSide label="เคสเดิม (เก็บไว้)" c={confirm.case_a} />
            <CaseSide label="เคสใหม่ (จะรวมเข้าเคสเดิม)" c={confirm.case_b} />
          </div>
          <div className="row" style={{ alignItems: "flex-start" }}>
            <Check size={20} aria-hidden />
            <span>ข้อความต้นทางของทั้งสองเคสยังอยู่ครบ และยกเลิกการรวมได้ภายหลัง</span>
          </div>
          <button className="btn pri big" disabled={busy === confirm.id} onClick={() => decide(confirm, "merge")}>
            <GitMerge size={20} aria-hidden />
            {busy === confirm.id ? "กำลังรวมเคส…" : "ยืนยันรวมเคส"}
          </button>
          <button className="btn sec big" onClick={() => setConfirm(null)}>
            ยังไม่รวม
          </button>
        </Sheet>
      )}
    </div>
  );
}
