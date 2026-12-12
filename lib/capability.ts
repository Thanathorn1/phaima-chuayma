import { haversineKm } from "./geo";
import { REQUIRED_CAPABILITIES, capLabel } from "./labels";
import type { Case, Team } from "./types";

export type CapabilityCheck = {
  /** Items the team lacks. For an `any` rule this is the whole list (the team has none of them). */
  missing: string[];
  /** true when the rule is "one of these" rather than "all of these" */
  anyOf: boolean;
  /** Nearest available team that has the full set, or the closest partial match when nobody has it. */
  suggestion: { team: Team; km: number | null; full: boolean } | null;
};

function lacks(caps: string[], hazard: Case["hazard_type"]) {
  const rule = REQUIRED_CAPABILITIES[hazard] ?? {};
  if (rule.any?.length) return rule.any.some((c) => caps.includes(c)) ? [] : rule.any;
  return (rule.all ?? []).filter((c) => !caps.includes(c));
}

/**
 * Does `team` have the equipment this case's hazard needs? Returns null when it does.
 * Film's decision (17 Nov): warn and suggest a better team, never block accepting.
 */
export function checkCapability(c: Case, team: Team, teams: Team[]): CapabilityCheck | null {
  const missing = lacks(team.capabilities, c.hazard_type);
  if (missing.length === 0) return null;
  const rule = REQUIRED_CAPABILITIES[c.hazard_type] ?? {};
  const required = rule.any?.length ? rule.any.length : (rule.all ?? []).length;

  const candidates = teams
    .filter((t) => t.id !== team.id && t.status === "available")
    .map((t) => ({ team: t, km: haversineKm(t, c), gap: lacks(t.capabilities, c.hazard_type).length }))
    // full match first, then fewer missing items, then nearest
    .sort((a, b) => a.gap - b.gap || (a.km ?? Infinity) - (b.km ?? Infinity));
  const best = candidates[0];
  const suggestion =
    best && (best.gap === 0 || best.gap < required) ? { team: best.team, km: best.km, full: best.gap === 0 } : null;

  return { missing, anyOf: Boolean(rule.any?.length), suggestion };
}

export function missingText(check: CapabilityCheck) {
  const names = check.missing.map(capLabel);
  return check.anyOf ? `ต้องใช้ ${names.join(" หรือ ")}` : `ต้องใช้ ${names.join(", ")}`;
}
