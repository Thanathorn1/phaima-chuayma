import type { Member } from '../types.js';

/** What we need to know about a case to decide who may see it. */
export interface CaseScopeFacts {
  centre: string | null | undefined;
  /** teams on the case (case_units) or sent / offered the job (case_dispatches) */
  teams?: string[];
  needs_backup?: boolean;
  status?: string;
}

/**
 * Which cases a signed-in account may touch. Same rule as the database (_case_visible, migration 20261202010000):
 *  - the case is in the account's own centre, or
 *  - the account's unit is on the case / was sent the job, or
 *  - leaders and crew only: the case is asking for backup right now (so units of other centres can find and join it).
 * Fails closed: no centre and no unit on the case = not visible. No runtime imports here, so tests can load this file as is.
 */
export function caseVisibleTo(
  m: Pick<Member, 'role' | 'command_center_id'> & { team_id?: string | null },
  c: CaseScopeFacts | string | null | undefined,
): boolean {
  const f: CaseScopeFacts = typeof c === 'object' && c !== null ? c : { centre: c };
  if (m.command_center_id && f.centre && m.command_center_id === f.centre) return true;
  if (m.team_id && f.teams?.includes(m.team_id)) return true;
  if (m.role !== 'dispatcher' && f.needs_backup && (f.status === 'accepted' || f.status === 'in_progress')) return true;
  return false;
}

/**
 * A case as the API returns it in lists. `track_token` is the reporter's own key to the tracking page and never goes to
 * staff (whoever holds it can act as the reporter). Crew (role member) also get no phone / LINE id: the dispatcher and
 * unit leader make the calls.
 */
export function redactCase<T extends object>(c: T, m: Pick<Member, 'role'>): T {
  const out = { ...c } as Record<string, unknown>;
  delete out.track_token;
  if (m.role === 'member') {
    out.reporter_contact = null;
    out.reporter_line_uid = null;
  }
  return out as T;
}

/** Cases one LINE user / phone may open per hour before intake refuses more (review 2 Dec, finding 8). */
export const MAX_CASES_PER_REPORTER_PER_HOUR = 5;

/** true when the account may read the reporter's phone / LINE id / raw text of a visible case (not crew of other centres). */
export function mayReadReporter(m: Pick<Member, 'role' | 'command_center_id'> & { team_id?: string | null }, f: CaseScopeFacts): boolean {
  if (m.command_center_id && f.centre && m.command_center_id === f.centre) return true;
  return !!m.team_id && !!f.teams?.includes(m.team_id);
}
