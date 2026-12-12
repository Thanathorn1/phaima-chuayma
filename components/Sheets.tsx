"use client";

import { useState } from "react";
import { AlertTriangle, Check, Lock, Send, Users, X } from "lucide-react";
import { CLOSE_PREFIX, OUTCOMES, OUTCOME_PLACE, QUICK_PHRASES, STATUS_KINDS, STATUS_ORDER, closeNote, statusNote, type Outcome, type StatusKind } from "@/lib/case-comms";
import { BACKUP_CHOICES } from "@/lib/labels";
import type { Member } from "@/lib/types";
import type { CaseFull } from "@/lib/use-dashboard";

export function Sheet({
  title,
  onClose,
  children,
  sub,
  hideXOnPhone = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  sub?: string;
  /** Figma 07: the phone close sheet has a grab handle and "ยังไม่ปิด" instead of an X. */
  hideXOnPhone?: boolean;
}) {
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" aria-hidden />
        <div className="row" style={{ minHeight: 56 }}>
          <div style={{ fontSize: 24, fontWeight: 700 }}>{title}</div>
          <button onClick={onClose} aria-label="ปิด" className={`xbtn${hideXOnPhone ? " hide-phone" : ""}`}>
            <X size={26} aria-hidden />
          </button>
        </div>
        {sub && (
          <div className="muted" style={{ marginTop: -8 }}>
            {sub}
          </div>
        )}
        {children}
      </div>
    </>
  );
}

/** "ขอกำลังเสริม": tap choices, merged into one `backup_note` string (API has a single text field). */
export function BackupSheet({ onClose, onSubmit, busy }: { onClose: () => void; onSubmit: (note: string) => void; busy: boolean }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [extra, setExtra] = useState("");
  const toggle = (c: string) => setPicked((p) => (p.includes(c) ? p.filter((x) => x !== c) : [...p, c]));
  const note = [picked.length ? `ต้องการ: ${picked.join(", ")}` : "", extra.trim()].filter(Boolean).join(" · ");
  return (
    <Sheet title="ขอกำลังเสริม" onClose={onClose} sub="ทุกทีมที่ยังไม่อยู่ในเคสนี้จะเห็นคำขอทันที">
      <div className="sh">ต้องการอะไร (เลือกได้หลายข้อ)</div>
      <div className="choices">
        {BACKUP_CHOICES.map((c) => (
          <button key={c} className="choice" aria-pressed={picked.includes(c)} onClick={() => toggle(c)}>
            {picked.includes(c) && <Check size={20} aria-hidden />}
            {c}
          </button>
        ))}
      </div>
      <input
        className="input"
        placeholder="รายละเอียดเพิ่ม (ไม่บังคับ) เช่น น้ำไหลแรง"
        maxLength={300}
        value={extra}
        onChange={(e) => setExtra(e.target.value)}
      />
      <div className="row" style={{ gap: 12 }}>
        <button className="btn sec big" style={{ flex: 1 }} onClick={onClose}>
          ยกเลิก
        </button>
        <button className="btn pri big" style={{ flex: 2 }} disabled={!note || busy} onClick={() => onSubmit(note)}>
          <Send size={22} aria-hidden />
          {busy ? "กำลังส่งคำขอ…" : "ส่งคำขอ"}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * Closing cannot be undone, so it always needs this confirmation (design rule). It also asks for the closing report
 * (what happened to the people: rescued, taken to hospital, supplies delivered...). The report is saved as a case update
 * before the case is closed, so it is never lost.
 */
export function CloseSheet({
  c,
  myTeamId,
  onClose,
  onConfirm,
  busy,
}: {
  c: CaseFull;
  myTeamId: string;
  onClose: () => void;
  onConfirm: (reportNote: string) => void;
  busy: boolean;
}) {
  const unfinished = c.case_units.filter((u) => u.team_id !== myTeamId && !u.completed_at);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [place, setPlace] = useState("");
  const [people, setPeople] = useState<number>(c.people_count ?? 1);
  const [note, setNote] = useState("");
  const extra = outcome ? OUTCOME_PLACE[outcome] : undefined;
  const needsPlace = outcome === "hospital" || outcome === "supplies";
  const noPeople = outcome === "supplies" || outcome === "notfound";
  const ready = outcome != null && (!needsPlace || place.trim().length > 0);
  return (
    <Sheet title="จบงาน · ปิดเคส" onClose={onClose} hideXOnPhone>
      <div className="sh">ผลการช่วยเหลือ (เลือก 1 ข้อ)</div>
      <div className="choices">
        {(Object.keys(OUTCOMES) as Outcome[]).map((o) => (
          <button key={o} className="choice" aria-pressed={outcome === o} onClick={() => setOutcome(o)}>
            {outcome === o && <Check size={20} aria-hidden />}
            {OUTCOMES[o]}
          </button>
        ))}
      </div>
      {extra && (
        <label className="field">
          <span className="sh">
            {extra.label}
            {needsPlace ? "" : " (ไม่บังคับ)"}
          </span>
          <input className="input" value={place} maxLength={120} placeholder={extra.placeholder} onChange={(e) => setPlace(e.target.value)} />
        </label>
      )}
      {outcome && !noPeople && (
        <div className="field">
          <span className="sh">จำนวนผู้ที่ได้รับความช่วยเหลือ</span>
          <div className="stepper">
            <button type="button" className="btn sec" aria-label="ลดจำนวนคน" onClick={() => setPeople((n) => Math.max(0, n - 1))}>
              −
            </button>
            <b className="num">{people}</b>
            <button type="button" className="btn sec" aria-label="เพิ่มจำนวนคน" onClick={() => setPeople((n) => Math.min(999, n + 1))}>
              +
            </button>
            <span className="muted">คน</span>
          </div>
        </div>
      )}
      <input className="input" placeholder="หมายเหตุ (ไม่บังคับ)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      <div style={{ display: "flex", flexDirection: "column", gap: 10, lineHeight: 1.45 }}>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <Check size={20} aria-hidden />
          <span>รายงานนี้จะถูกบันทึกในเคส ({CLOSE_PREFIX.replace(":", "")}) แล้วเคสจะออกจากคิวของทุกทีม พร้อมบันทึกใน audit log</span>
        </div>
        <div className="row" style={{ alignItems: "flex-start" }}>
          <Check size={20} aria-hidden />
          {/* Film test #6: notifyVictim() is still a stub, so do not claim the message was sent. */}
          <span>จะแจ้งผู้แจ้งทาง LINE ว่า &quot;ปิดเคสแล้ว ขอให้ปลอดภัย&quot; (เมื่อเชื่อม LINE แล้ว)</span>
        </div>
        {unfinished.map((u) => (
          <div key={u.id} className="row" style={{ alignItems: "flex-start", color: "var(--crit)", fontWeight: 600 }}>
            <AlertTriangle size={20} aria-hidden />
            <span>{u.team?.name ?? "ทีมเสริม"} (ทีมเสริม) ยังไม่ได้กดเสร็จ</span>
          </div>
        ))}
      </div>
      <button
        className="btn dan big"
        disabled={busy || !ready}
        onClick={() => outcome && onConfirm(closeNote({ outcome, place: extra ? place : undefined, people: noPeople ? null : people, note }))}
      >
        <Lock size={20} aria-hidden />
        {busy ? "กำลังปิดเคส…" : "ยืนยันจบงาน"}
      </button>
      {!ready && <div className="muted" style={{ marginTop: -6 }}>{outcome ? `กรอก${extra?.label ?? ""}ก่อนปิดเคส` : "เลือกผลการช่วยเหลือก่อนปิดเคส"}</div>}
      <button className="btn sec big" onClick={onClose}>
        ยังไม่ปิด
      </button>
    </Sheet>
  );
}
export function AssignSheet({
  c,
  people,
  onClose,
  onPick,
  busy,
}: {
  c: CaseFull;
  people: Member[];
  onClose: () => void;
  onPick: (memberId: string) => void;
  busy: boolean;
}) {
  const assigned = new Set(c.case_assignments.map((a) => a.member_id));
  return (
    <Sheet title="มอบงาน" onClose={onClose} sub="เลือกลูกทีมที่จะออกปฏิบัติ">
      {people.length === 0 && <div className="muted">ไม่มีลูกทีมในหน่วยนี้</div>}
      <div className="units">
        {people.map((m) => (
          <button
            key={m.id}
            className="choice"
            disabled={assigned.has(m.id) || busy}
            onClick={() => onPick(m.id)}
            style={{ width: "100%" }}
          >
            <Users size={20} aria-hidden />
            {m.name}
            {assigned.has(m.id) && <span className="muted" style={{ marginLeft: "auto", fontSize: 14 }}>มอบแล้ว</span>}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

/**
 * "แจ้งสถานะ": the team tells the command centre what is happening (Standby / กำลังช่วย / ขัดข้อง) with tap-to-fill phrases,
 * or sends a free note. Saved as a case update, so everyone on the case and the leaders see it in the timeline.
 */
export function UpdateSheet({ onClose, onSubmit, busy }: { onClose: () => void; onSubmit: (note: string) => void; busy: boolean }) {
  const [kind, setKind] = useState<StatusKind | null>(null);
  const [text, setText] = useState("");
  const phrases = kind ? QUICK_PHRASES[kind] : [];
  const note = kind ? statusNote(kind, text) : text.trim();
  return (
    <Sheet title="แจ้งสถานะการช่วยเหลือ" onClose={onClose} sub="ส่งถึงทุกคนในเคส รวมทั้งหัวหน้าทีม">
      <div className="choices three">
        {STATUS_ORDER.map((k) => (
          <button key={k} className={`choice st-${k}`} aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}>
            {kind === k && <Check size={20} aria-hidden />}
            {STATUS_KINDS[k].label}
          </button>
        ))}
      </div>
      {phrases.length > 0 && (
        <div className="phrases" aria-label="ข้อความด่วน">
          {phrases.map((p) => (
            <button key={p} type="button" className="chipf" aria-pressed={text === p} onClick={() => setText(text === p ? "" : p)}>
              {p}
            </button>
          ))}
        </div>
      )}
      <textarea
        className="input"
        rows={3}
        maxLength={2000}
        placeholder={kind ? "รายละเอียดเพิ่ม (ไม่บังคับ)" : "เช่น ถึงจุดแล้ว เห็นผู้ประสบภัย 4 คนบนหลังคา"}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button className="btn pri big" disabled={!note || busy} onClick={() => onSubmit(note)}>
        <Send size={22} aria-hidden />
        {busy ? "กำลังส่ง…" : "ส่งสถานะ"}
      </button>
    </Sheet>
  );
}