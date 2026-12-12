import { buildMock } from "./mock";
import type { CaseFull } from "./use-dashboard";

/** Dev-only mock for /preview/closed: three closed cases (two by our team 3, one by team 4), built on lib/mock.ts. Made-up data. */
export function buildClosedMock(now = Date.now()) {
  const base = buildMock(now, "leader");
  const ago = (min: number) => new Date(now - min * 60000).toISOString();
  const [team3, team4] = base.teams;
  const src = (id: string) => base.cases.find((c) => c.id === id)!;
  const done = (c: CaseFull, id: string, openedAgo: number, closedAgo: number, lead: typeof team3, support?: typeof team3): CaseFull => ({
    ...c, id, status: "done", created_at: ago(openedAgo), closed_at: ago(closedAgo), updated_at: ago(closedAgo), needs_backup: false, lead_team_id: lead.id,
    case_units: [
      { id: `${id}-l`, case_id: id, team_id: lead.id, role: "lead", joined_by: null, assigned_at: ago(openedAgo - 6), arrived_at: ago(openedAgo - 25), completed_at: ago(closedAgo), team: lead },
      ...(support ? [{ id: `${id}-s`, case_id: id, team_id: support.id, role: "support" as const, joined_by: null, assigned_at: ago(openedAgo - 30), arrived_at: ago(openedAgo - 48), completed_at: ago(closedAgo), team: support }] : []),
    ],
    case_assignments: [],
    case_updates: [
      { id: `${id}-u1`, case_id: id, member_id: "m3m", team_id: lead.id, note: "ถึงจุดเกิดเหตุ", created_at: ago(openedAgo - 26), member: { name: "สมาชิกทีม 3" } },
      { id: `${id}-u2`, case_id: id, member_id: "m3m", team_id: lead.id, note: "ช่วยผู้ประสบภัยออกมาแล้ว", created_at: ago(closedAgo + 12), member: { name: "สมาชิกทีม 3" } },
    ],
  });
  const cases = [
    done(src("c6"), "d1", 190, 70, team3, team4),
    done(src("c3"), "d2", 60 * 26, 60 * 24, team3),
    done(src("c7"), "d3", 300, 120, team4),
  ];
  return { me: base.me, cases, loading: false, error: null as string | null, refresh: () => {} };
}
