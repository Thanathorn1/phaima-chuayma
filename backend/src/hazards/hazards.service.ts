import { Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { assertCaseVisible } from '../common/case-access.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type { HazardProfile, HazardZone, Member, MergeSuggestion } from '../types.js';
import type { DeclareZoneDto, SuggestionStatus } from './hazards.dto.js';

@Injectable()
export class HazardsService {
  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.admin;
  }

  async profiles(): Promise<HazardProfile[]> {
    const { data, error } = await this.db.from('hazard_profiles').select('*').order('hazard_type');
    if (error) throw ApiError.fromDb(error);
    return data as HazardProfile[];
  }

  async activeZones(): Promise<HazardZone[]> {
    const { data, error } = await this.db
      .from('hazard_zones')
      .select('*')
      .is('ended_at', null)
      .order('declared_at', { ascending: false });
    if (error) throw ApiError.fromDb(error);
    return data as HazardZone[];
  }

  declareZone(m: Member, dto: DeclareZoneDto): Promise<HazardZone> {
    return this.rpc('declare_hazard_zone', {
      p_member_id: m.id,
      p_name: dto.name,
      p_hazard: dto.hazard_type,
      p_lat: dto.lat,
      p_lng: dto.lng,
      p_radius_m: dto.radius_m,
    });
  }

  endZone(zoneId: string, m: Member): Promise<HazardZone> {
    return this.rpc('end_hazard_zone', { p_zone_id: zoneId, p_member_id: m.id });
  }

  /** Each suggestion with both cases, so the review screen can show them side by side. */
  async suggestions(m: Member, status: SuggestionStatus, limit: number): Promise<MergeSuggestion[]> {
    let q = this.db
      .from('merge_suggestions')
      // Keep this one string literal: supabase-js parses the literal type, and `'a' + 'b'` widens to `string`
      // (TS2352 GenericStringError on Vercel build). !inner on case_a so a กอ.ปภ. gets only its own centre's pairs.
      .select(
        '*, case_a:cases!merge_suggestions_case_a_id_fkey!inner(id, created_at, status, hazard_type, urgency, summary, lat, lng, address, people_count, vulnerable, merged_into), case_b:cases!merge_suggestions_case_b_id_fkey(id, created_at, status, hazard_type, urgency, summary, lat, lng, address, people_count, vulnerable, merged_into)',
      )
      .eq('status', status)
      .order('created_at', { ascending: false })
      .limit(limit);
    // every role: own centre only; no centre = nothing (review 2 Dec, finding 4)
    q = q.eq('case_a.command_center_id', m.command_center_id ?? '00000000-0000-0000-0000-000000000000');
    const { data, error } = await q;
    if (error) throw ApiError.fromDb(error);
    return data as MergeSuggestion[];
  }

  async confirmMerge(id: string, m: Member): Promise<MergeSuggestion> {
    await this.assertSuggestionVisible(id, m);
    return this.rpc('confirm_merge', { p_suggestion_id: id, p_member_id: m.id });
  }

  async rejectMerge(id: string, m: Member): Promise<MergeSuggestion> {
    await this.assertSuggestionVisible(id, m);
    return this.rpc('reject_merge', { p_suggestion_id: id, p_member_id: m.id });
  }

  /** every role decides only on pairs it may see (SQL also checks the centre, 20261202010000) */
  private async assertSuggestionVisible(id: string, m: Member): Promise<void> {
    const { data, error } = await this.db.from('merge_suggestions').select('case_a_id').eq('id', id).maybeSingle<{ case_a_id: string }>();
    if (error) throw ApiError.fromDb(error);
    if (!data) throw new ApiError('NOT_FOUND', 'suggestion not found');
    await assertCaseVisible(this.supabase, m, data.case_a_id);
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.db.rpc(fn, args);
    if (error) throw ApiError.fromDb(error);
    return data as T;
  }
}
