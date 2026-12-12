import type { SupabaseService } from '../supabase/supabase.service.js';
import type { Member } from '../types.js';
import { ApiError } from './api-error.js';
import { caseVisibleTo, type CaseScopeFacts } from './case-scope.js';

/** Loads what caseVisibleTo needs. null when the case does not exist. */
export async function caseScopeFacts(supabase: SupabaseService, caseId: string): Promise<CaseScopeFacts | null> {
  const { data, error } = await supabase.admin
    .from('cases')
    .select('command_center_id, needs_backup, status, case_units(team_id), case_dispatches(team_id)')
    .eq('id', caseId)
    .maybeSingle<{
      command_center_id: string | null;
      needs_backup: boolean;
      status: string;
      case_units: { team_id: string }[] | null;
      case_dispatches: { team_id: string }[] | null;
    }>();
  if (error) throw ApiError.fromDb(error);
  if (!data) return null;
  return {
    centre: data.command_center_id,
    needs_backup: data.needs_backup,
    status: data.status,
    teams: [...(data.case_units ?? []), ...(data.case_dispatches ?? [])].map((u) => u.team_id),
  };
}

/**
 * 404 NOT_FOUND when the caller may not see the case (same answer as a case that does not exist, so ids of other centres are
 * not confirmed). Every role is checked (security review 2 Dec, finding 3): own centre, unit on the case, or open backup call
 * for leaders / crew. The database policies (20261202010000) cover direct reads; this covers the API (service role).
 */
export async function assertCaseVisible(supabase: SupabaseService, m: Member, caseId: string): Promise<CaseScopeFacts> {
  const f = await caseScopeFacts(supabase, caseId);
  if (!f || !caseVisibleTo(m, f)) throw new ApiError('NOT_FOUND', 'case not found');
  return f;
}
