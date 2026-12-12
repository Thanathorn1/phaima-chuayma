import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiError } from '../common/api-error.js';
import { ClassifyService } from '../integrations/classify.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type { Case } from '../types.js';
import type { DraftDto, FollowupDto } from './line.dto.js';
import { pickLatest, shapeLatest, type LatestCase, type LatestCaseRow } from './latest-case.js';

export interface Draft {
  line_user_id: string;
  texts: string[];
  lat: number | null;
  lng: number | null;
  address: string | null;
  reporter_type: 'self' | 'on_behalf' | null;
  pending_text: string | null;
  last_case_id: string | null;
  last_case_at: string | null;
  updated_at: string;
}

/** Drafts hold personal text (PDPA): deleted 24 h after the last change. */
const DRAFT_TTL_MS = 24 * 3600 * 1000;

/** LINE chat intake (.kiro/specs/line-chat-intake). Only the LINE service calls this (x-intake-key). */
@Injectable()
export class LineService {
  private readonly log = new Logger(LineService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly classifier: ClassifyService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.supabase.admin;
  }

  /**
   * Rich menu "ติดตามความช่วยเหลือ": the reporter's latest case and its tracking link. 404 NOT_FOUND when they have no
   * case, or the link of a closed case expired (7 days). Only the LINE service calls this (x-intake-key).
   */
  async latestCase(lineUserId: string): Promise<LatestCase> {
    const { data, error } = await this.db
      .from('cases')
      .select('code, status, hazard_type, created_at, closed_at, track_token')
      .eq('reporter_line_uid', lineUserId)
      .is('merged_into', null)
      .order('created_at', { ascending: false })
      .limit(5)
      .returns<LatestCaseRow[]>();
    if (error) throw ApiError.fromDb(error);
    const found = shapeLatest(pickLatest(data ?? []), Date.now(), this.config.get<string>('TRACK_BASE_URL') || undefined);
    if (!found) throw new ApiError('NOT_FOUND', 'no case to track');
    return found;
  }

  async getDraft(lineUserId: string): Promise<Draft> {
    const { data, error } = await this.db
      .from('line_drafts')
      .select('*')
      .eq('line_user_id', lineUserId)
      .gt('updated_at', new Date(Date.now() - DRAFT_TTL_MS).toISOString())
      .maybeSingle<Draft>();
    if (error) throw ApiError.fromDb(error);
    if (!data) throw new ApiError('NOT_FOUND', 'no draft for this LINE user');
    return data;
  }

  async putDraft(lineUserId: string, dto: DraftDto): Promise<Draft> {
    const { data, error } = await this.db
      .from('line_drafts')
      .upsert({
        line_user_id: lineUserId,
        texts: dto.texts ?? [],
        lat: dto.lat ?? null,
        lng: dto.lng ?? null,
        address: dto.address ?? null,
        reporter_type: dto.reporter_type ?? null,
        pending_text: dto.pending_text ?? null,
        last_case_id: dto.last_case_id ?? null,
        last_case_at: dto.last_case_at ?? null,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single<Draft>();
    if (error) {
      if (error.code === '23503') throw new ApiError('VALIDATION', 'last_case_id does not exist');
      throw ApiError.fromDb(error);
    }
    // spec: cleanup on each PUT (no pg_cron on the free plan)
    const old = await this.db.from('line_drafts').delete().lt('updated_at', new Date(Date.now() - DRAFT_TTL_MS).toISOString());
    if (old.error) this.log.error(`old draft cleanup failed: ${old.error.message}`);
    return data;
  }

  async deleteDraft(lineUserId: string): Promise<void> {
    const { error } = await this.db.from('line_drafts').delete().eq('line_user_id', lineUserId);
    if (error) throw ApiError.fromDb(error);
  }

  /** Add text / who-needs-help to the reporter's own open case. Classify runs again on the whole message. */
  async followup(caseId: string, dto: FollowupDto): Promise<Case> {
    const { data: c, error } = await this.db
      .from('cases')
      .select('raw_message')
      .eq('id', caseId)
      .maybeSingle<{ raw_message: string | null }>();
    if (error) throw ApiError.fromDb(error);
    if (!c) throw new ApiError('NOT_FOUND', 'case not found');

    let urgency: number | null = null;
    if (dto.text?.trim()) {
      const whole = [c.raw_message, dto.text].filter(Boolean).join('\n');
      urgency = (await this.classifier.classify(whole)).urgency; // never throws (keyword fallback)
    }
    // ownership, closed case and "urgency never goes down" are checked inside SQL, in one transaction
    const res = await this.db.rpc('add_case_followup', {
      p_case_id: caseId,
      p_line_user_id: dto.line_user_id,
      p_text: dto.text ?? null,
      p_reporter_type: dto.reporter_type ?? null,
      p_urgency: urgency,
    });
    if (res.error) throw ApiError.fromDb(res.error);
    return res.data as Case;
  }
}
