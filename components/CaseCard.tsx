import { AlertTriangle, MapPin } from "lucide-react";
import { checkCapability, missingText } from "@/lib/capability";
import { latestStatus, statusText } from "@/lib/case-comms";
import { caseTitle, caseWhere } from "@/lib/case-text";
import { fmtKm, haversineKm, shortDuration, waitMinutes } from "@/lib/geo";
import { WAIT_TARGET_MIN } from "@/lib/labels";
import type { Team } from "@/lib/types";
import { acceptedAt, type CaseFull } from "@/lib/use-dashboard";
import { HazardTag, SosTag, UnverifiedTag, UrgencyBadge, VulnerableTags } from "./Badges";

// Kept here so existing imports keep working; the logic lives in lib/case-text.ts.
export { caseTitle, caseWhere };

export function CaseCard({
  c,
  team,
  teams,
  now,
  selected,
  isNew = false,
  onSelect,
}: {
  c: CaseFull;
  team: Team | null;
  teams: Team[];
  now: number;
  selected: boolean;
  /** Arrived recently and not opened yet: pinned to the top of the queue. */
  isNew?: boolean;
  onSelect: () => void;
}) {
  const accepted = acceptedAt(c);
  // Film test #5: once accepted, count from acceptance ("รับแล้ว X") instead of "นาทีที่รอ".
  const min = waitMinutes(accepted ?? c.created_at, now);
  const d = shortDuration(min);
  const late = !accepted && min >= WAIT_TARGET_MIN;
  const km = team ? haversineKm(team, c) : null;
  const cap = team && c.status === "pending" ? checkCapability(c, team, teams) : null;
  const st = c.status !== "pending" ? latestStatus(c) : null;

  return (
    <button className={`q${selected ? " sel" : ""}${isNew ? " fresh" : ""}`} onClick={onSelect} aria-current={selected}>
      <UrgencyBadge urgency={c.urgency} />
      <div className="mid">
        <div className="row" style={{ flexWrap: "wrap" }}>
          {isNew && <span className="tag newtag">ใหม่</span>}
          <SosTag c={c} />
          {!c.beacon_user_id && <HazardTag hazard={c.hazard_type} />}
          <VulnerableTags items={c.vulnerable} />
          <span className="wide-only" style={{ display: "contents" }}>
            <UnverifiedTag c={c} />
          </span>
          {st && (
            <span className={`tag st st-${st.kind}`} title={st.text || undefined}>
              {statusText(st)}
            </span>
          )}
          {cap && (
            <span className="tag capwarn">
              <AlertTriangle size={15} aria-hidden />
              {missingText(cap)} · ทีมคุณไม่มี
            </span>
          )}
        </div>
        <div className="t">{caseTitle(c)}</div>
        <div className="p">
          <MapPin size={15} aria-hidden />
          {caseWhere(c)}
        </div>
      </div>
      <div className="r">
        <div className={`w num${late ? " late" : ""}`}>{d.value}</div>
        <small>{accepted ? `${d.unit}หลังรับ` : `${d.unit}ที่รอ`}</small>
        <div className="d num">{fmtKm(km)}</div>
      </div>
    </button>
  );
}
