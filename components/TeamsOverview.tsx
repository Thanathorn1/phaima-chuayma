"use client";

import { useMemo, useState } from "react";
import { MapPin, Phone, Truck } from "lucide-react";
import { latestStatus, statusText } from "@/lib/case-comms";
import { caseTitle } from "@/lib/case-text";
import { fmtKm, fmtTime, haversineKm } from "@/lib/geo";
import { capLabel } from "@/lib/labels";
import type { Team, TeamStatus } from "@/lib/types";
import type { CaseFull, Me } from "@/lib/use-dashboard";

const STATUS_TEXT: Record<TeamStatus, string> = { available: "พร้อมรับเคส", busy: "กำลังปฏิบัติ", offline: "ออฟไลน์" };
const STATUS_RANK: Record<TeamStatus, number> = { available: 0, busy: 1, offline: 2 };

type Filter = "all" | TeamStatus;

/**
 * "ทีมทั้งหมด": where every team is, whether it is free, what equipment it has, and what it is doing now
 * (its newest status report on a case). Read from `teams` and `case_updates`, so it works with today's API.
 */
export function TeamsOverview({ me, teams, cases, now }: { me: Me; teams: Team[]; cases: CaseFull[]; now: number }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [equip, setEquip] = useState<string | null>(null);

  const rows = useMemo(() => {
    return teams.map((t) => {
      const mine = cases.filter((c) => c.status !== "done" && c.case_units.some((u) => u.team_id === t.id));
      let last: { s: ReturnType<typeof latestStatus>; c: CaseFull } | null = null;
      for (const c of mine) {
        const s = latestStatus(c, t.id);
        if (s && (!last || s.at > (last.s?.at ?? ""))) last = { s, c };
      }
      return { t, mine, last, km: t.id === me.team_id ? 0 : haversineKm(me.team, t) };
    });
  }, [teams, cases, me.team, me.team_id]);

  const allCaps = useMemo(() => [...new Set(teams.flatMap((t) => t.capabilities))].sort(), [teams]);
  const count = (s: TeamStatus) => teams.filter((t) => t.status === s).length;

  const shown = rows
    .filter((r) => (filter === "all" || r.t.status === filter) && (!equip || r.t.capabilities.includes(equip)))
    .sort((a, b) => (a.t.id === me.team_id ? -1 : b.t.id === me.team_id ? 1 : STATUS_RANK[a.t.status] - STATUS_RANK[b.t.status] || (a.km ?? 1e9) - (b.km ?? 1e9)));

  return (
    <div className="teamsview">
      <div className="teamsum" role="group" aria-label="สรุปสถานะทีม">
        {(["all", "available", "busy", "offline"] as const).map((f) => (
          <button key={f} className="chipf" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === "all" ? "ทุกทีม" : STATUS_TEXT[f]} <span className="num">{f === "all" ? teams.length : count(f)}</span>
          </button>
        ))}
      </div>
      {allCaps.length > 0 && (
        <div className="teamsum" role="group" aria-label="กรองตามอุปกรณ์">
          <span className="sh" style={{ alignSelf: "center" }}>
            อุปกรณ์
          </span>
          {allCaps.map((c) => (
            <button key={c} className="chipf" aria-pressed={equip === c} onClick={() => setEquip(equip === c ? null : c)}>
              {capLabel(c)}
            </button>
          ))}
        </div>
      )}
      {shown.length === 0 && <div className="empty">ไม่มีทีมที่ตรงกับตัวกรอง</div>}
      <div className="teamgrid">
        {shown.map(({ t, mine, last, km }) => (
          <article key={t.id} className={`teamcard${t.id === me.team_id ? " me" : ""}`}>
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ minWidth: 0 }}>
                <b className="teamname">
                  {t.name}
                  {t.id === me.team_id && " (ทีมเรา)"}
                </b>
                {t.zone && <div className="muted">{t.zone}</div>}
              </div>
              <span className={`tag tstat ts-${t.status}`}>{STATUS_TEXT[t.status]}</span>
            </div>
            <div className="chiprow" aria-label="อุปกรณ์และยานพาหนะ">
              <Truck size={16} aria-hidden />
              {t.capabilities.length ? t.capabilities.map((c) => (
                <span key={c} className="tag">
                  {capLabel(c)}
                </span>
              )) : <span className="muted">ยังไม่ระบุอุปกรณ์</span>}
            </div>
            <div className="row" style={{ alignItems: "flex-start" }}>
              <MapPin size={16} aria-hidden style={{ marginTop: 3 }} />
              <span>
                {t.lat != null && t.lng != null ? (
                  <>
                    <span className="num">
                      {t.lat.toFixed(4)}, {t.lng.toFixed(4)}
                    </span>
                    {t.id !== me.team_id && km != null && <span className="muted"> · ห่างจากเรา {fmtKm(km)}</span>}
                  </>
                ) : (
                  <span className="muted">ยังไม่ระบุตำแหน่งฐาน</span>
                )}
              </span>
            </div>
            <div className="teamnow">
              {mine.length === 0 ? (
                <span className="muted">ไม่มีเคสที่ทำอยู่</span>
              ) : (
                <>
                  <b>กำลังทำ {mine.length} เคส</b>
                  <span className="muted">{caseTitle(mine[0])}</span>
                </>
              )}
              {last?.s && (
                <span className={`tag st st-${last.s.kind}`} style={{ alignSelf: "flex-start" }}>
                  {statusText(last.s)} · {fmtTime(last.s.at)}
                </span>
              )}
            </div>
            {t.phone && (
              <a className="btn sec" href={`tel:${t.phone.replace(/[^\d+]/g, "")}`}>
                <Phone size={18} aria-hidden />
                โทรหาทีม
              </a>
            )}
          </article>
        ))}
      </div>
      <span className="muted" style={{ fontSize: 14 }}>
        อัปเดต {fmtTime(new Date(now))}
      </span>
    </div>
  );
}
