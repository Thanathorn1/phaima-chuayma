import { Baby, BedDouble, CircleHelp, Flame, Mountain, Radio, User, Waves, Wind, Activity } from "lucide-react";
import type { Case, HazardType } from "@/lib/types";
import { HAZARD_LABEL, VULNERABLE_LABEL, urgencyInfo } from "@/lib/labels";

const HAZARD_ICON = {
  flood: Waves,
  earthquake: Activity,
  wildfire: Flame,
  landslide: Mountain,
  storm: Wind,
  other: CircleHelp,
} as const;

/** Number + word, never colour alone. */
export function UrgencyBadge({ urgency, inline = false }: { urgency: number; inline?: boolean }) {
  const u = urgencyInfo(urgency);
  return (
    <div className={`urg ${u.cls}${inline ? " inline" : ""}`} aria-label={`ความด่วน ${urgency} ${u.word}`}>
      <b className="num">{urgency}</b>
      <span>{u.word}</span>
    </div>
  );
}

export function HazardTag({ hazard, size = 16 }: { hazard: HazardType; size?: number }) {
  const Icon = HAZARD_ICON[hazard];
  return (
    <span className="tag">
      <Icon size={size} aria-hidden />
      {HAZARD_LABEL[hazard]}
    </span>
  );
}

const VULN_ICON: Record<string, typeof Baby> = { child: Baby, infant: Baby, bedridden: BedDouble, elderly: User };

/** `cases.vulnerable` is text[] with no counts, so we show the kind only. See the gap list in the report. */
export function VulnerableTags({ items, size = 16 }: { items: string[]; size?: number }) {
  return (
    <>
      {items.map((v) => {
        const Icon = VULN_ICON[v] ?? User;
        return (
          <span key={v} className="tag warn">
            <Icon size={size} aria-hidden />
            {VULNERABLE_LABEL[v] ?? v}
          </span>
        );
      })}
    </>
  );
}

export function SosTag({ c }: { c: Case }) {
  if (!c.beacon_user_id) return null;
  return (
    <span className="tag solid">
      <Radio size={16} aria-hidden />
      SOS
    </span>
  );
}

export function UnverifiedTag({ c }: { c: Case }) {
  if (c.credibility !== "needs_review") return null;
  return <span className="tag">ยังไม่ยืนยัน</span>;
}
