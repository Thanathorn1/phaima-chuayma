"use client";

import { useState } from "react";
import { MapPin, Phone, UserPlus } from "lucide-react";
import { ApiError, api, type NewMember } from "@/lib/api";
import { fmtTime } from "@/lib/geo";
import { capLabel } from "@/lib/labels";
import { memberProgress, stepText, type MemberProgress } from "@/lib/progress";
import type { Member } from "@/lib/types";
import type { CaseFull, Me } from "@/lib/use-dashboard";
import { caseTitle } from "./CaseCard";
import { Sheet } from "./Sheets";

const TEAM_STATUS_TH = { available: "ว่าง", busy: "ติดภารกิจ", offline: "ออฟไลน์" } as const;

/**
 * "จัดการทีม" (requested by the team, 17 Nov): who is on our team, what each person is doing
 * right now (step + last location from case_updates), and a form to add a member.
 * Reading works with today's API. Adding a member needs `POST /api/team/members` from อั้ม
 * (see lib/api.ts); until then the form shows a clear "not yet" message instead of failing silently.
 */
export function TeamPanel({
  me,
  members,
  cases,
  onClose,
  notify,
}: {
  me: Me;
  members: Member[];
  cases: CaseFull[];
  onClose: () => void;
  notify: (m: string, err?: boolean) => void;
}) {
  const isLeader = me.role === "leader";
  const mine = members.filter((m) => m.team_id === me.team_id).sort((a, b) => (a.role === b.role ? a.name.localeCompare(b.name) : a.role === "leader" ? -1 : 1));
  const [adding, setAdding] = useState(false);

  // Current work per member: the newest open case they are assigned to.
  const work = new Map<string, { c: CaseFull; p: MemberProgress }>();
  for (const c of cases) {
    for (const p of memberProgress(c)) {
      if (p.teamId !== me.team_id) continue;
      const prev = work.get(p.memberId);
      if (!prev || c.created_at > prev.c.created_at) work.set(p.memberId, { c, p });
    }
  }

  return (
    <Sheet title="ทีมของเรา" onClose={onClose} sub={`${me.team.name} · ${TEAM_STATUS_TH[me.team.status]}`}>
      {me.team.capabilities.length > 0 && (
        <div className="row" style={{ flexWrap: "wrap" }}>
          {me.team.capabilities.map((c) => (
            <span key={c} className="tag">
              {capLabel(c)}
            </span>
          ))}
        </div>
      )}

      <div className="sh">สมาชิก {mine.length} คน</div>
      <div className="units">
        {mine.map((m) => {
          const w = work.get(m.id);
          return (
            <div key={m.id} className="mrow">
              <span className={`role${m.role === "leader" ? "" : " s"}`} style={{ fontSize: 13, fontWeight: 700, padding: "3px 7px", borderRadius: 5, background: m.role === "leader" ? "var(--ink)" : "transparent", color: m.role === "leader" ? "#fff" : "var(--ink)", boxShadow: m.role === "leader" ? "none" : "inset 0 0 0 1.5px var(--ink)" }}>
                {m.role === "leader" ? "หัวหน้า" : "ลูกทีม"}
              </span>
              <span className="mname">
                {m.name}
                {m.id === me.id && " (คุณ)"}
              </span>
              <div className="mside">
                {w ? (
                  <>
                    <div style={{ color: "var(--ink)", fontWeight: 600 }}>{stepText(w.p)}</div>
                    <div>{caseTitle(w.c)}</div>
                    {w.p.location && (
                      <div className="row" style={{ justifyContent: "flex-end", gap: 4 }}>
                        <MapPin size={14} aria-hidden />
                        ส่งตำแหน่ง {fmtTime(w.p.location.at)}
                      </div>
                    )}
                  </>
                ) : (
                  <div>ว่าง · ยังไม่มีงาน</div>
                )}
              </div>
              {m.phone && m.id !== me.id && (
                <a className="btn sec" href={`tel:${m.phone.replace(/[^\d+]/g, "")}`} aria-label={`โทรหา ${m.name}`} style={{ padding: "0 14px" }}>
                  <Phone size={18} aria-hidden />
                </a>
              )}
            </div>
          );
        })}
      </div>

      {isLeader && !adding && (
        <button className="btn sec big" onClick={() => setAdding(true)}>
          <UserPlus size={22} aria-hidden />
          เพิ่มลูกทีม
        </button>
      )}
      {isLeader && adding && <AddMemberForm onDone={() => setAdding(false)} notify={notify} />}
    </Sheet>
  );
}

function AddMemberForm({ onDone, notify }: { onDone: () => void; notify: (m: string, err?: boolean) => void }) {
  const [f, setF] = useState<NewMember>({ name: "", phone: "", email: "", role: "member" });
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const valid = f.name.trim().length > 0 && /^\S+@\S+\.\S+$/.test(f.email.trim());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    try {
      await api.addMember({ ...f, name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim() });
      notify(`เพิ่ม ${f.name.trim()} แล้ว · ระบบส่งอีเมลเชิญให้ตั้งรหัสผ่าน`);
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.code === "NOT_IMPLEMENTED") setPending(true);
      else notify(err instanceof ApiError ? err.thai : "เพิ่มไม่สำเร็จ", true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="sh">เพิ่มลูกทีม</div>
      <label className="field">
        <span className="sh">ชื่อ</span>
        <input className="input" required maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      </label>
      <label className="field">
        <span className="sh">อีเมล (ใช้ล็อกอิน)</span>
        <input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
      </label>
      <label className="field">
        <span className="sh">เบอร์โทร</span>
        <input className="input" type="tel" inputMode="tel" maxLength={20} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      </label>
      <div className="field">
        <span className="sh">บทบาท</span>
        <div className="seg2">
          {(["member", "leader"] as const).map((r) => (
            <button key={r} type="button" className="choice" aria-pressed={f.role === r} onClick={() => setF({ ...f, role: r })}>
              {r === "member" ? "ลูกทีม" : "หัวหน้าทีม"}
            </button>
          ))}
        </div>
      </div>
      {pending && (
        <div className="notice" role="status">
          ยังเพิ่มลูกทีมจากหน้านี้ไม่ได้ เพราะ backend ยังไม่มี <code>POST /api/team/members</code> (ต้องสร้างบัญชีล็อกอินด้วย service role)
          ระหว่างนี้ให้อั้มเพิ่มใน Supabase ให้ก่อน
        </div>
      )}
      <div className="row" style={{ gap: 12 }}>
        <button type="button" className="btn sec big" style={{ flex: 1 }} onClick={onDone}>
          ยกเลิก
        </button>
        <button type="submit" className="btn pri big" style={{ flex: 2 }} disabled={!valid || busy}>
          <UserPlus size={22} aria-hidden />
          {busy ? "กำลังเพิ่ม…" : "เพิ่มลูกทีม"}
        </button>
      </div>
    </form>
  );
}
