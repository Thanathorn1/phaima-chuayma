"use client";

import { useState } from "react";
import { AlertTriangle, Check, MapPin, Navigation } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { fmtTime, navUrl } from "@/lib/geo";
import { MEMBER_STEPS, VULNERABLE_LABEL } from "@/lib/labels";
import type { CaseFull, Me } from "@/lib/use-dashboard";
import { HazardTag, UrgencyBadge } from "./Badges";
import { caseTitle } from "./CaseCard";
import { LocationButton } from "./LocationButton";
import { UpdateSheet } from "./Sheets";

const STEP_BUTTON = ["ออกเดินทางแล้ว", "ถึงจุดเกิดเหตุแล้ว", "ช่วยออกมาแล้ว", "ส่งต่อแล้ว"] as const;

/**
 * "งานของฉัน" for team members (Figma 06). Each step is a case update with a standard note,
 * because the API has no per-person status field.
 */
export function MyTasks({
  cases,
  me,
  online,
  onChanged,
  notify,
}: {
  cases: CaseFull[];
  me: Me;
  online: boolean;
  onChanged: () => void;
  notify: (m: string, err?: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const mine = cases.filter((c) => c.case_assignments.some((a) => a.member_id === me.id));

  async function send(id: string, note: string, ok: string) {
    setBusy(true);
    try {
      await api.update(id, note);
      notify(ok);
      setReportFor(null);
      onChanged();
    } catch (e) {
      notify(e instanceof ApiError ? e.thai : "เกิดข้อผิดพลาด", true);
    } finally {
      setBusy(false);
    }
  }

  if (mine.length === 0) {
    return <div className="empty">ยังไม่มีงานที่หัวหน้ามอบให้</div>;
  }

  return (
    <div className="tasks">
      {mine.map((c) => {
        const assign = c.case_assignments.find((a) => a.member_id === me.id)!;
        const myUpdates = c.case_updates.filter((u) => u.member_id === me.id);
        const doneAt = (s: string) => myUpdates.find((u) => u.note === s)?.created_at;
        const next = MEMBER_STEPS.findIndex((s) => !doneAt(s));
        const vuln = c.vulnerable.map((v) => VULNERABLE_LABEL[v] ?? v).join(", ");
        return (
          <section key={c.id} className="task" aria-label={caseTitle(c)}>
            <div className="taskcard">
              <div className="row" style={{ flexWrap: "wrap" }}>
                <UrgencyBadge urgency={c.urgency} inline />
                <HazardTag hazard={c.hazard_type} size={15} />
                <span className="muted" style={{ marginLeft: "auto", fontSize: 14 }}>
                  มอบโดยหัวหน้า {fmtTime(assign.assigned_at)}
                </span>
              </div>
              <div style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.4 }}>
                {caseTitle(c)}
                {vuln && ` · ${vuln}`}
              </div>
              {c.address && (
                <div className="row muted" style={{ fontSize: 15 }}>
                  <MapPin size={16} aria-hidden />
                  {c.address}
                </div>
              )}
              {c.lat != null && c.lng != null && (
                <a className="btn sec" href={navUrl(c.lat, c.lng)} target="_blank" rel="noreferrer">
                  <Navigation size={18} aria-hidden />
                  นำทาง
                </a>
              )}
            </div>

            <div className="sh">สถานะของคุณ</div>
            <ol style={{ display: "flex", flexDirection: "column", gap: 10, listStyle: "none", padding: "0 4px" }}>
              {MEMBER_STEPS.map((s, i) => {
                const when = doneAt(s);
                const now = i === next;
                return (
                  <li
                    key={s}
                    className="row"
                    style={{ gap: 12, fontSize: 16, fontWeight: now ? 700 : 400, color: when ? "var(--ink2)" : now ? "var(--ink)" : "var(--ink3)" }}
                  >
                    <i
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 15,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontStyle: "normal",
                        fontSize: 14,
                        fontWeight: 700,
                        flex: "none",
                        background: when ? "var(--ok)" : "transparent",
                        color: when ? "#fff" : now ? "var(--brand)" : "var(--ink3)",
                        boxShadow: when ? "none" : `inset 0 0 0 ${now ? 3 : 2}px ${now ? "var(--brand)" : "var(--line2)"}`,
                      }}
                    >
                      {when ? <Check size={16} aria-hidden /> : i + 1}
                    </i>
                    {s}
                    {when ? ` · ${fmtTime(when)}` : ""}
                  </li>
                );
              })}
            </ol>

            <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
              {next >= 0 ? (
                <button className="btn pri big" disabled={busy || !online} onClick={() => send(c.id, MEMBER_STEPS[next], "บันทึกแล้ว")}>
                  <Check size={22} aria-hidden />
                  {STEP_BUTTON[next]}
                </button>
              ) : (
                <div className="tag mine" style={{ alignSelf: "flex-start" }}>
                  ครบทุกขั้นแล้ว
                </div>
              )}
              <div className="prow">
                <LocationButton caseId={c.id} online={online} onSent={onChanged} notify={notify} />
                <button className="btn sec" disabled={busy || !online} onClick={() => setReportFor(c.id)}>
                  <AlertTriangle size={18} aria-hidden />
                  รายงานปัญหา
                </button>
              </div>
            </div>
          </section>
        );
      })}
      {reportFor && (
        <UpdateSheet busy={busy} onClose={() => setReportFor(null)} onSubmit={(note) => send(reportFor, `รายงานปัญหา: ${note}`, "ส่งรายงานแล้ว")} />
      )}
    </div>
  );
}
