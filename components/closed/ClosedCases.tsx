"use client";
/**
 * "เคสที่ปิดแล้ว" (Donnie, 19 Nov): every closed case, or only the ones our team worked on (lead or support).
 * Read-only. Reuses the dashboard's own classes (shell, topbar, seg, queue, q, detail, facts, tl) so it looks like the rest of the app.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, MapPin, Users } from "lucide-react";
import { HazardTag, UrgencyBadge, VulnerableTags } from "@/components/Badges";
import { caseTitle, caseWhere } from "@/components/CaseCard";
import { fmtDuration, fmtTime } from "@/lib/geo";
import { closedAt, closedTimeline, fmtClosed, isOurs, leadTeam, openMinutes, splitClosed, supportTeams, type ClosedScope } from "@/lib/closed";
import type { Me } from "@/lib/use-dashboard";
import { useIsWide, useNow, type CaseFull } from "@/lib/use-dashboard";

const SCOPE_LABEL: Record<ClosedScope, string> = { all: "ปิดแล้วทั้งหมด", ours: "ทีมเราปิดแล้ว" };

export function ClosedCases({ data, initialScope = "all", backHref = "/" }: { data: { me: Me | null; cases: CaseFull[]; loading: boolean; error: string | null; refresh: () => void | Promise<void> }; initialScope?: ClosedScope; backHref?: string }) {
  const { me, cases, loading, error, refresh } = data;
  const wide = useIsWide();
  const now = useNow(60000);
  const [scope, setScope] = useState<ClosedScope>(initialScope);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const lists = useMemo(() => splitClosed(cases, me), [cases, me]);
  const list = lists[scope];
  const shown = list.find((c) => c.id === selectedId) ?? (wide ? (list[0] ?? null) : null);
  const scopes = (["all", "ours"] as const).map((id) => ({ id, label: SCOPE_LABEL[id], count: lists[id].length }));

  const tabs = (phone = false) => (
    <nav className="seg" role="tablist" aria-label="เคสที่ปิดแล้ว" style={phone ? { display: "flex", width: "100%", boxSizing: "border-box" } : undefined}>
      {scopes.map((s) => (
        <button key={s.id} role="tab" style={phone ? { flex: 1, minWidth: 0, fontSize: 15, padding: "0 8px" } : undefined} aria-selected={scope === s.id} onClick={() => { setScope(s.id); setSelectedId(null); }}>
          {s.id === "ours" ? <Users size={20} aria-hidden /> : <CheckCircle2 size={20} aria-hidden />}
          {phone ? (s.id === "ours" ? "ทีมเรา" : "ทั้งหมด") : s.label}
          <span className="cnt n">{s.count}</span>
        </button>
      ))}
    </nav>
  );

  return (
    <div className="shell" data-detail={String(Boolean(shown))}>
      <header className="topbar">
        <Link href={backHref} className="btn sec" style={{ padding: "0 14px", fontSize: 16 }}>
          <ArrowLeft size={20} aria-hidden />
          กลับแดชบอร์ด
        </Link>
        <div className="who">
          <b>เคสที่ปิดแล้ว</b>
          <span>{me ? me.team.name : "…"}</span>
        </div>
        {tabs()}
      </header>
      <header className="phead">
        <Link href={backHref} aria-label="กลับแดชบอร์ด" className="xbtn">
          <ArrowLeft size={22} aria-hidden />
        </Link>
        <div className="ptxt">
          <div className="who2">{me?.team.name ?? ""}</div>
          <h1>เคสที่ปิดแล้ว</h1>
        </div>
      </header>
      {error && (
        <div className="errbar" role="alert">
          โหลดข้อมูลไม่สำเร็จ: {error}
          <button className="tag" style={{ marginLeft: 12 }} onClick={() => void refresh()}>ลองใหม่</button>
        </div>
      )}
      <div className="main">
        {loading ? (
          <div className="empty" style={{ width: "100%" }}>กำลังโหลด…</div>
        ) : (
          <>
            <aside className="queue" aria-label="รายการเคสที่ปิดแล้ว">
              {!wide && <div style={{ padding: "8px 12px 0" }}>{tabs(true)}</div>}
              <div className="qhead">
                <b>{SCOPE_LABEL[scope]} {list.length} เคส</b>
                <span>ปิดล่าสุดก่อน</span>
              </div>
              {list.length === 0 && <div className="empty">{scope === "ours" ? "ทีมคุณยังไม่มีเคสที่ปิดแล้ว" : "ยังไม่มีเคสที่ปิดแล้ว"}</div>}
              {list.map((c) => (
                <ClosedRow key={c.id} c={c} ours={isOurs(c, me?.team_id)} now={now} selected={c.id === shown?.id} onSelect={() => setSelectedId(c.id)} />
              ))}
            </aside>
            {shown ? (
              <ClosedDetail c={shown} ours={isOurs(shown, me?.team_id)} now={now} onBack={() => setSelectedId(null)} />
            ) : (
              <div className="detail has-list">
                <div className="empty" style={{ margin: "auto" }}>เลือกเคสจากรายการด้านซ้ายเพื่อดูว่าเกิดอะไรขึ้น</div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function ClosedRow({ c, ours, now, selected, onSelect }: { c: CaseFull; ours: boolean; now: number; selected: boolean; onSelect: () => void }) {
  const lead = leadTeam(c);
  return (
    <button className={`q${selected ? " sel" : ""}`} onClick={onSelect} aria-current={selected}>
      <UrgencyBadge urgency={c.urgency} />
      <div className="mid">
        <div className="row" style={{ flexWrap: "wrap" }}>
          <HazardTag hazard={c.hazard_type} />
          <VulnerableTags items={c.vulnerable} />
          {ours && <span className="tag mine">ทีมเรา</span>}
        </div>
        <div className="t">{caseTitle(c)}</div>
        <div className="p">
          <MapPin size={15} aria-hidden />
          {caseWhere(c)}
        </div>
        <div className="p">
          <CheckCircle2 size={15} aria-hidden />
          {lead ? `${lead.name} ปิดเคส` : "ปิดเคสแล้ว"} · {fmtClosed(closedAt(c), now)}
        </div>
      </div>
      <div className="r">
        <div className="w num">{fmtDuration(openMinutes(c)).split(" ")[0]}</div>
        <small>{fmtDuration(openMinutes(c)).split(" ").slice(1).join(" ")} ทั้งเคส</small>
      </div>
    </button>
  );
}

function ClosedDetail({ c, ours, now, onBack }: { c: CaseFull; ours: boolean; now: number; onBack: () => void }) {
  const lead = leadTeam(c), support = supportTeams(c), items = closedTimeline(c);
  return (
    <div className="detail has-list">
      <div className="dscroll">
        <div className="dhead">
          <button className="backlink" onClick={onBack}>
            <ArrowLeft size={18} aria-hidden />
            รายการเคสที่ปิดแล้ว
          </button>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <UrgencyBadge urgency={c.urgency} inline />
            <HazardTag hazard={c.hazard_type} />
            <span className="tag">
              <CheckCircle2 size={16} aria-hidden />
              ปิดแล้ว
            </span>
            {ours && <span className="tag mine">ทีมเรา</span>}
            <span className="muted src" style={{ marginLeft: "auto", fontSize: 14 }}>ปิดเมื่อ {fmtClosed(closedAt(c), now)}</span>
          </div>
          <div className="dtitle">{caseTitle(c)}</div>
        </div>
        <div className="facts">
          <div className="fact">
            <small>ใช้เวลาทั้งเคส</small>
            <b className="num">{fmtDuration(openMinutes(c))}</b>
            <span className="wsub">แจ้ง {fmtTime(c.created_at)} · ปิด {fmtTime(closedAt(c))}</span>
          </div>
          <div className="fact">
            <small>ทีมหลัก</small>
            <b>{lead?.name ?? "–"}</b>
            <span className="wsub">{support.length ? `ทีมเสริม: ${support.map((t) => t.name).join(", ")}` : "ไม่มีทีมเสริม"}</span>
          </div>
          <div className="fact">
            <small>จำนวนคน</small>
            <b className="num">{c.people_count == null ? "–" : `${c.people_count} คน`}</b>
          </div>
        </div>
        <div className="place">
          <div className="row" style={{ alignItems: "flex-start", gap: 10 }}>
            <MapPin size={20} aria-hidden style={{ marginTop: 2 }} />
            <div style={{ fontWeight: 600 }}>{c.address ?? caseWhere(c)}</div>
          </div>
        </div>
        {c.raw_message && (
          <div className="quote">
            <small>ข้อความจากผู้แจ้ง</small>&quot;{c.raw_message}&quot;
          </div>
        )}
        <div className="sh">สิ่งที่เกิดขึ้น · จากแจ้งเหตุถึงปิดเคส</div>
        <div className="tl">
          {items.map((it, i) => (
            <div key={it.key} className={`e${i === items.length - 1 ? " new" : ""}`}>
              <span className="dot" />
              <div>
                <small>
                  {fmtTime(it.at)} · {it.who}
                </small>
                {it.text}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
