"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, Check, ChevronLeft, Handshake, MapPin, MessageSquare, Navigation, Phone, Send, Users } from "lucide-react";
import { ApiError, api } from "@/lib/api";
import { checkCapability, missingText, type CapabilityCheck } from "@/lib/capability";
import { latestStatus, parseClose, parseStatus, statusText } from "@/lib/case-comms";
import { coordsText, reporterPhone } from "@/lib/case-text";
import { fmtDuration, fmtKm, fmtTime, haversineKm, navUrl, waitMinutes } from "@/lib/geo";
import { CREDIBILITY_LABEL, MEMBER_STEPS, VULNERABLE_LABEL, WAIT_TARGET_MIN } from "@/lib/labels";
import type { LiveShare } from "@/lib/live-share";
import { isLocationNote, memberProgress, stepText } from "@/lib/progress";
import type { Member, Team } from "@/lib/types";
import { acceptedAt, useIsWide, type CaseFull, type Me } from "@/lib/use-dashboard";
import { HazardTag, SosTag, UnverifiedTag, UrgencyBadge } from "./Badges";
import { caseTitle } from "./CaseCard";
import { LiveShareButton } from "./LiveShareButton";
import { LocationButton } from "./LocationButton";
import { CaseChatSheet } from "./chat/CaseChat";
import { AssignSheet, BackupSheet, CloseSheet, UpdateSheet } from "./Sheets";

const CaseMap = dynamic(() => import("./CaseMap"), { ssr: false });

type Sheet = null | "backup" | "close" | "assign" | "update";
type Action = "accept" | "join" | "backup" | "close" | "assign" | "update";

const STATUS_TH = { pending: "รอรับ", accepted: "รับแล้ว", in_progress: "กำลังช่วย", done: "ปิดแล้ว" } as const;
const BACKUP_PREFIX = "ขอกำลังเสริม";

type TimelineItem = { key: string; at: string | null; who: string; text: string; highlight?: boolean };

/**
 * Timeline from data the dashboard can read: case_updates plus team joins and assignments
 * (audit_log is not readable under RLS). Film test #7: the backup request shows up here too.
 */
function buildTimeline(c: CaseFull): TimelineItem[] {
  const teamName = new Map(c.case_units.map((u) => [u.team_id, u.team?.name ?? "ทีม"]));
  // Live location sharing sends many updates: keep only the newest one per person (older ones are still on the map history).
  const newestLoc = new Map<string, { id: string; at: string }>();
  for (const u of c.case_updates) {
    if (!isLocationNote(u.note)) continue;
    const prev = newestLoc.get(u.member_id);
    if (!prev || u.created_at > prev.at) newestLoc.set(u.member_id, { id: u.id, at: u.created_at });
  }
  const items: TimelineItem[] = [];
  for (const u of c.case_updates) {
    const loc = isLocationNote(u.note);
    if (loc && newestLoc.get(u.member_id)?.id !== u.id) continue;
    const st = parseStatus(u.note);
    const closing = parseClose(u.note);
    const who = `${u.member?.name ?? "สมาชิก"} · ${teamName.get(u.team_id) ?? "ทีม"}`;
    items.push({
      key: `u-${u.id}`,
      at: u.created_at,
      who,
      // location notes are shown on the map; keep the timeline readable
      text: loc ? "ส่งตำแหน่งล่าสุด (ดูบนแผนที่)" : st ? `สถานะ: ${statusText(st)}` : closing ? `จบงาน · ${closing}` : u.note,
      highlight: u.note.startsWith(BACKUP_PREFIX) || st?.kind === "issue" || closing != null,
    });
  }  for (const u of c.case_units) {
    items.push({
      key: `cu-${u.id}`,
      at: u.assigned_at,
      who: u.team?.name ?? "ทีม",
      text: u.role === "lead" ? "รับเคส (ทีมหลัก)" : "เข้าร่วมเป็นทีมเสริม",
    });
  }
  for (const a of c.case_assignments) {
    items.push({ key: `a-${a.id}`, at: a.assigned_at, who: "หัวหน้าทีม", text: `มอบงานให้ ${a.member?.name ?? "สมาชิก"}` });
  }
  if (c.closed_at) items.push({ key: "closed", at: c.closed_at, who: "หัวหน้าทีมหลัก", text: "ปิดเคส" });
  items.sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  // Backups sent before this version have no update row; pin the current request on top.
  if (c.needs_backup && c.backup_reason && !c.case_updates.some((u) => u.note.startsWith(BACKUP_PREFIX))) {
    items.unshift({ key: "backup", at: null, who: "ทีมหลัก", text: `${BACKUP_PREFIX} · ${c.backup_reason}`, highlight: true });
  }
  return items;
}

/** Film's decision: warn above "รับเคสนี้", suggest a better team, never block the button. */
function CapWarning({ check }: { check: CapabilityCheck }) {
  const s = check.suggestion;
  return (
    <div className="capbox" role="note">
      <AlertTriangle size={20} aria-hidden />
      <div>
        <b>{missingText(check)} · ทีมคุณไม่มี</b>
        <div>
          {s
            ? `${s.full ? "ทีมที่เหมาะ" : "ทีมที่ใกล้เคียงสุด"}: ${s.team.name}${s.km != null ? ` · ${fmtKm(s.km)}` : ""}`
            : "ไม่มีทีมว่างที่มีอุปกรณ์นี้"}
          {" · ยังกดรับได้"}
        </div>
      </div>
    </div>
  );
}

export function CaseDetail({
  c,
  me,
  members,
  teams,
  now,
  online,
  backLabel,
  onBack,
  onChanged,
  onJoinedOrAccepted,
  notify,
  live,
}: {
  c: CaseFull;
  me: Me;
  members: Member[];
  teams: Team[];
  now: number;
  online: boolean;
  backLabel: string;
  onBack: () => void;
  onChanged: () => void;
  /** Called after accept/join so the page can switch to "เคสทีมเรา" and keep this case open. */
  onJoinedOrAccepted: () => void;
  notify: (msg: string, err?: boolean) => void;
  live: LiveShare;
}) {
  const wide = useIsWide();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [doing, setDoing] = useState<Action | null>(null);
  const busy = doing !== null;

  const isLeader = me.role === "leader";
  const teamInCase = c.case_units.some((u) => u.team_id === me.team_id);
  const isLead = c.lead_team_id === me.team_id;
  const isLeadLeader = isLead && isLeader;
  const canJoin = isLeader && !teamInCase && c.needs_backup && c.status !== "pending" && c.status !== "done";
  const ours = teamInCase && c.status !== "pending";
  const accepted = acceptedAt(c);
  const progress = memberProgress(c);
  const wait = waitMinutes(c.created_at, now);
  const sinceAccept = accepted ? waitMinutes(accepted, now) : null;
  const km = haversineKm(me.team, c);
  const driveMin = km == null ? null : Math.max(1, Math.round(((km * 1.4) / 30) * 60));
  const unitsSorted = [...c.case_units].sort((a, b) => (a.role === b.role ? 0 : a.role === "lead" ? -1 : 1));
  const teamMembers = members.filter((m) => m.team_id === me.team_id && m.role === "member");
  const source = c.beacon_user_id ? "สัญญาณ SOS" : c.reporter_line_uid ? "แจ้งทาง LINE" : "แจ้งผ่านระบบ";
  const vulnText = c.vulnerable.map((v) => VULNERABLE_LABEL[v] ?? v).join(", ");
  const cap = c.status === "pending" && isLeader ? checkCapability(c, me.team, teams) : null;
  const disabled = busy || !online;
  const hasPlace = c.lat != null && c.lng != null;
  const phone = reporterPhone(c);

  async function run(action: Action, fn: () => Promise<unknown>, ok: string, after?: () => void) {
    setDoing(action);
    try {
      await fn();
      notify(ok);
      setSheet(null);
      after?.();
      onChanged();
    } catch (e) {
      notify(e instanceof ApiError ? e.thai : "เกิดข้อผิดพลาด", true);
      // 409 means the state changed under us (e.g. another team took the case): reload.
      if (e instanceof ApiError && e.status === 409) onChanged();
    } finally {
      setDoing(null);
    }
  }

  const accept = () => run("accept", () => api.accept(c.id), "รับเคสแล้ว", onJoinedOrAccepted);
  const join = () => run("join", () => api.join(c.id), "เข้าร่วมเคสแล้ว", onJoinedOrAccepted);
  const backup = (note: string) =>
    run(
      "backup",
      async () => {
        await api.backup(c.id, note);
        // Film test #7: also record it as a case update so it appears in the timeline with a time.
        // Best effort: the backup itself already succeeded.
        await api.update(c.id, `${BACKUP_PREFIX} · ${note}`).catch(() => {});
      },
      "ส่งคำขอกำลังเสริมแล้ว",
    );

  // ---------- shared pieces ----------
  const statusTag = ours ? (
    isLead && c.status === "accepted" ? (
      <span className="tag mine">
        <Check size={15} aria-hidden />
        ทีมคุณรับแล้ว
      </span>
    ) : (
      <span className="tag mine">{isLead ? "ทีมเราเป็นหลัก" : "ทีมเราเสริม"} · กำลังช่วย</span>
    )
  ) : (
    <span className="tag">{STATUS_TH[c.status]}</span>
  );

  const curStatus = c.status !== "pending" ? latestStatus(c) : null;
  const header = (
    <div className="dhead">
      <button className="backlink" onClick={onBack}>
        <ChevronLeft size={18} aria-hidden />
        {backLabel}
      </button>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <UrgencyBadge urgency={c.urgency} inline />
        <HazardTag hazard={c.hazard_type} />
        {statusTag}
        {curStatus && (
          <span className={`tag st st-${curStatus.kind}`}>
            {statusText(curStatus)}
          </span>
        )}
        <SosTag c={c} />
        <UnverifiedTag c={c} />
        <span className="muted src" style={{ marginLeft: "auto", fontSize: 14 }}>
          {source} · {fmtTime(c.created_at)}
        </span>
      </div>
      <div className="dtitle">{caseTitle(c)}</div>
    </div>
  );

  const facts = (
    <div className="facts">
      {sinceAccept != null ? (
        <div className="fact">
          <small>รับแล้ว</small>
          <b className="num">{fmtDuration(sinceAccept)}</b>
          <span className="wsub">แจ้งเมื่อ {fmtTime(c.created_at)}</span>
        </div>
      ) : (
        <div className="fact">
          <small>รอแล้ว</small>
          <b className={`num${wait >= WAIT_TARGET_MIN ? " crit" : ""}`}>{fmtDuration(wait)}</b>
          <span className="wsub">{wait >= WAIT_TARGET_MIN ? `เกินเป้า ${WAIT_TARGET_MIN} นาที` : `เป้า ${WAIT_TARGET_MIN} นาที`}</span>
        </div>
      )}
      <div className="fact">
        <small>
          <span className="wide-only">ระยะจากทีม</span>
          <span className="phone-only">ระยะ</span>
        </small>
        <b className="num">{fmtKm(km)}</b>
        <span className="wsub">{driveMin ? `ขับรถ ~${driveMin} นาที` : "ไม่มีพิกัดทีม"}</span>
      </div>
      <div className="fact">
        <small>
          <span className="wide-only">จำนวนคน</span>
          <span className="phone-only">คน</span>
        </small>
        <b className="num">{c.people_count == null ? "–" : wide ? `${c.people_count} คน` : c.people_count}</b>
        {vulnText && <span>{vulnText}</span>}
      </div>
      <div className="fact">
        <small>ผู้แจ้ง</small>
        <b>{c.reporter_type === "self" ? "แจ้งเอง" : c.reporter_type === "on_behalf" ? "แจ้งแทน" : "–"}</b>
        <span className="wsub">{phone ? `โทร ${phone}` : `ความน่าเชื่อถือ: ${CREDIBILITY_LABEL[c.credibility]}`}</span>
      </div>
    </div>
  );

  const navBtn = (label: string, cls = "btn sec big") =>
    hasPlace ? (
      <a className={cls} href={navUrl(c.lat!, c.lng!)} target="_blank" rel="noreferrer">
        <Navigation size={20} aria-hidden />
        {label}
      </a>
    ) : null;

  /** Film test #1: the team that took the case must see where to go. */
  const place = (
    <div className="place">
      <div className="row" style={{ alignItems: "flex-start", gap: 10 }}>
        <MapPin size={20} aria-hidden style={{ marginTop: 2 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          {c.address ? (
            <>
              <div style={{ fontWeight: 600 }}>{c.address}</div>
              {hasPlace && (
                <div className="muted num" style={{ fontSize: 14 }}>
                  {coordsText(c)}
                </div>
              )}
            </>
          ) : (
            // LINE cases carry a pinned location, so show the coordinates without saying "not specified".
            <div className="num" style={{ fontWeight: 600 }}>
              {coordsText(c) ?? "ไม่ระบุตำแหน่ง"}
            </div>
          )}
        </div>
        {ours && navBtn("นำทาง", "btn pri")}
      </div>
      {ours && (
        <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
          <LocationButton caseId={c.id} online={online} onSent={onChanged} notify={notify} className="btn sec" />
          <LiveShareButton live={live} caseId={c.id} online={online} />
        </div>
      )}
      {hasPlace && (
        <div className="minimap">
          <CaseMap cases={[c]} teams={teams} myTeamId={me.team_id} selectedId={c.id} onSelect={() => {}} mini />
        </div>
      )}
    </div>
  );

  const infoBlocks = (
    <>
      {c.raw_message && (
        <div className="quote">
          <small>ข้อความจากผู้แจ้ง</small>&quot;{c.raw_message}&quot;
        </div>
      )}
      {c.beacon_user_id && (
        <div className="quote">
          <small>สัญญาณ SOS</small>
          แบตเตอรี่ผู้แจ้ง {c.beacon_battery ?? "–"}% · เห็นล่าสุด {fmtTime(c.beacon_last_seen_at)}
        </div>
      )}
    </>
  );

  const backupQuote = c.needs_backup && c.backup_reason && (
    <div className="quote" style={{ borderLeftColor: "var(--high)" }}>
      <small>ขอกำลังเสริม</small>
      {c.backup_reason}
    </div>
  );

  const unitsBlock = (
    <>
      <div className="sh">หน่วยในเคส</div>
      <div className="units">
        {unitsSorted.map((u) => (
          <div key={u.id} className="unit">
            <span className={`role${u.role === "lead" ? "" : " s"}`}>{u.role === "lead" ? "หลัก" : "เสริม"}</span>
            {u.team?.name ?? "ทีม"}
            <span className="eta">
              {u.completed_at ? `เสร็จ ${fmtTime(u.completed_at)}` : u.arrived_at ? `ถึงจุด ${fmtTime(u.arrived_at)}` : `เข้าเคส ${fmtTime(u.assigned_at)}`}
            </span>
          </div>
        ))}
        {!c.case_units.some((u) => u.role === "support") && (
          <div className="unit muted" style={{ borderStyle: "dashed" }}>
            ยังไม่มีทีมเสริม
          </div>
        )}
      </div>
      {progress.length > 0 && (
        <>
          {/* "ทีมอยู่ถึงไหนแล้ว": each person's last step and location (from case_updates) */}
          <div className="sh">ลูกทีมที่ออกปฏิบัติ · อยู่ถึงไหนแล้ว</div>
          <div className="units">
            {progress.map((p) => (
              <div key={p.memberId} className="unit">
                <Users size={18} aria-hidden />
                <span style={{ fontWeight: 600 }}>{p.name}</span>
                <span className={`tag${p.step >= 0 ? " mine" : ""}`}>
                  {p.step >= 0 ? `${p.step + 1}/${MEMBER_STEPS.length} ` : ""}
                  {stepText(p)}
                </span>
                <span className="eta">
                  {p.location ? (
                    <span className="row" style={{ gap: 4 }}>
                      <MapPin size={14} aria-hidden />
                      ตำแหน่ง {fmtTime(p.location.at)}
                    </span>
                  ) : p.stepAt ? (
                    fmtTime(p.stepAt)
                  ) : (
                    "ยังไม่ส่งตำแหน่ง"
                  )}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );

  const items = buildTimeline(c);
  const timeline = (
    <>
      <div className="sh">ความคืบหน้า</div>
      {items.length === 0 && <div className="muted">ยังไม่มีการอัปเดต</div>}
      <div className="tl">
        {items.map((it, i) => (
          <div key={it.key} className={`e${i === 0 || it.highlight ? " new" : ""}`}>
            <span className="dot" />
            <div>
              <small>
                {it.at ? fmtTime(it.at) : "ตอนนี้"} · {it.who}
              </small>
              {it.text}
            </div>
          </div>
        ))}
      </div>
    </>
  );

  // ---------- buttons ----------
  const callBtn = (label: string, cls = "btn sec big") =>
    phone ? (
      <a className={cls} href={`tel:${phone.replace(/[^\d+]/g, "")}`}>
        <Phone size={20} aria-hidden />
        {label}
      </a>
    ) : (
      <button className={cls} disabled title="ผู้แจ้งไม่ได้ให้เบอร์">
        <Phone size={20} aria-hidden />
        ไม่มีเบอร์
      </button>
    );
  const acceptBtn = (cls: string) => (
    <button className={cls} disabled={disabled} onClick={accept}>
      <Check size={22} aria-hidden />
      {doing === "accept" ? "กำลังรับเคส…" : "รับเคสนี้"}
    </button>
  );
  const joinBtn = (cls: string) => (
    <button className={cls} disabled={disabled} onClick={join}>
      <Handshake size={22} aria-hidden />
      {doing === "join" ? "กำลังเข้าร่วม…" : "เข้าร่วมเคสนี้"}
    </button>
  );
  const assignBtn = (cls = "btn sec big") => (
    <button className={cls} disabled={disabled} onClick={() => setSheet("assign")}>
      <Users size={20} aria-hidden />
      มอบงาน
    </button>
  );
  const updateBtn = (cls = "btn sec big") => (
    <button className={cls} disabled={disabled} onClick={() => setSheet("update")}>
      <Send size={20} aria-hidden />
      {/* one text node so the button's flex gap does not split the label */}
      <span>
        อัปเดต<span className="long">ความคืบหน้า</span>
      </span>
    </button>
  );
  const backupBtn = (cls = "btn pri big") => (
    <button className={cls} disabled={disabled || c.needs_backup} onClick={() => setSheet("backup")}>
      <Handshake size={22} aria-hidden />
      {c.needs_backup ? "ขอแล้ว" : "ขอกำลังเสริม"}
    </button>
  );
  const closeBtn = (cls = "btn sec big") => (
    <button className={cls} style={{ color: "var(--crit)" }} disabled={disabled} onClick={() => setSheet("close")}>
      ปิดเคส
    </button>
  );
  const offlineNote = !online && (
    <div className="muted" style={{ flex: "1 1 100%", fontWeight: 600 }}>
      ออฟไลน์ · ปุ่มที่ต้องใช้เน็ตถูกปิดไว้
    </div>
  );

  /** iPad action bar, pinned to the bottom (thumb reach). */
  const wideBar = (
    <div className="abar">
      {cap && <CapWarning check={cap} />}
      {c.status === "pending" && (
        <>
          {callBtn("โทรหาผู้แจ้ง")}
          {navBtn("นำทาง")}
          {isLeader ? (
            acceptBtn("btn pri big grow")
          ) : (
            <div className="muted grow" style={{ alignSelf: "center", flex: 1 }}>
              ลูกทีมดูได้ · หัวหน้าทีมเป็นคนกดรับเคส
            </div>
          )}
        </>
      )}
      {c.status !== "pending" && !teamInCase && (
        <>
          {navBtn("นำทาง")}
          {canJoin && joinBtn("btn pri big grow")}
          {!isLeader && c.needs_backup && (
            <div className="muted grow" style={{ alignSelf: "center", flex: 1 }}>
              ลูกทีมดูได้ · หัวหน้าทีมเป็นคนกดเข้าร่วม
            </div>
          )}
        </>
      )}
      {ours && (
        <>
          {isLeader && assignBtn()}
          {updateBtn("btn sec big grow")}
          {isLeadLeader && backupBtn("btn pri big grow")}
          {isLeadLeader && closeBtn()}
        </>
      )}
      {offlineNote}
    </div>
  );

  /** Phone buttons sit inside the content. */
  const phoneActions = (
    <div className="pactions">
      {cap && <CapWarning check={cap} />}
      {!isLeader && (c.status === "pending" || (c.needs_backup && !teamInCase)) && (
        <div className="notice">ลูกทีมดูได้ · หัวหน้าทีมเป็นคน{c.status === "pending" ? "กดรับเคส" : "กดเข้าร่วม"}</div>
      )}
      {c.status === "pending" && (
        <>
          {isLeader && acceptBtn("btn pri big")}
          <div className="prow">
            {callBtn("โทร", "btn sec")}
            {navBtn("นำทาง", "btn sec")}
          </div>
        </>
      )}
      {c.status !== "pending" && !teamInCase && (
        <>
          {canJoin && joinBtn("btn pri big")}
          {navBtn("นำทาง", "btn sec")}
        </>
      )}
      {ours && (
        <>
          {navBtn("นำทางไปจุดเกิดเหตุ", "btn pri big")}
          <div className="prow">
            {callBtn("โทร", "btn sec")}
            {isLeader && assignBtn("btn sec")}
          </div>
          <div className="prow">
            {updateBtn("btn sec")}
            {isLeadLeader && backupBtn("btn sec")}
          </div>
          {isLeadLeader && closeBtn("btn sec")}
        </>
      )}
      {offlineNote}
    </div>
  );

  // Case chat (Aum 21 Nov): photos / videos / notes from the reporter and the units, replaces the road-camera box.
  const chatBlock = (
    <>
      <button type="button" className="btn sec big" onClick={() => setChatOpen(true)}>
        <MessageSquare size={22} aria-hidden />
        แชทเคส · รูป วิดีโอ รายงาน
      </button>
      {chatOpen && <CaseChatSheet caseId={c.id} title={caseTitle(c)} onClose={() => setChatOpen(false)} canSend={ours} />}
    </>
  );

  let body: React.ReactNode;
  if (wide && ours) {
    // "เคสทีมเรา" on iPad: where to go on the left, progress on the right.
    body = (
      <div className="twocol">
        <div>
          {header}
          {backupQuote}
          {facts}
          {place}
          {chatBlock}
          {infoBlocks}
          {unitsBlock}
        </div>
        <div className="tlcol">{timeline}</div>
      </div>
    );
  } else if (wide) {
    body = (
      <>
        {header}
        {facts}
        {place}
        {chatBlock}
        {infoBlocks}
        {backupQuote}
        {c.case_units.length > 0 && (
          <div className="twocol">
            <div>{unitsBlock}</div>
            <div>{timeline}</div>
          </div>
        )}
      </>
    );
  } else {
    // phone
    body = (
      <>
        {header}
        {facts}
        {ours && backupQuote}
        {place}
        {chatBlock}
        {infoBlocks}
        {phoneActions}
        {ours && (
          <>
            {unitsBlock}
            {timeline}
          </>
        )}
      </>
    );
  }

  return (
    <div className={`detail${wide ? "" : " has-list"}`}>
      <div className="dscroll">{body}</div>
      {wide && wideBar}

      {sheet === "backup" && <BackupSheet busy={doing === "backup"} onClose={() => setSheet(null)} onSubmit={backup} />}
      {sheet === "close" && (
        <CloseSheet
          c={c}
          myTeamId={me.team_id}
          busy={doing === "close"}
          onClose={() => setSheet(null)}
          onConfirm={(report) =>
            run(
              "close",
              async () => {
                // The report goes first: if it cannot be saved the case stays open, so nothing is lost.
                await api.update(c.id, report);
                await api.close(c.id);
              },
              "จบงานและปิดเคสแล้ว",
              onBack,
            )
          }
        />
      )}
      {sheet === "assign" && (
        <AssignSheet
          c={c}
          people={teamMembers}
          busy={doing === "assign"}
          onClose={() => setSheet(null)}
          onPick={(id) => run("assign", () => api.assign(c.id, id), "มอบงานแล้ว")}
        />
      )}
      {sheet === "update" && (
        <UpdateSheet
          busy={doing === "update"}
          onClose={() => setSheet(null)}
          onSubmit={(note) => run("update", () => api.update(c.id, note), "ส่งอัปเดตแล้ว")}
        />
      )}
    </div>
  );
}
