import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { pageUrl } from '../integrations/links.js';
import { ApiError } from '../common/api-error.js';
import { assertCaseVisible } from '../common/case-access.js';
import { MAX_CASES_PER_REPORTER_PER_HOUR, mayReadReporter, redactCase } from '../common/case-scope.js';
import { ClassifyService } from '../integrations/classify.service.js';
import { GeocodeService } from '../integrations/geocode.service.js';
import type { PlaceParts } from '../integrations/longdo-address.js';
import { NotifyService } from '../integrations/notify.service.js';
import { RoutingService } from '../routing/routing.service.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type { Assignment, Case, CaseStatus, CaseUnit, Classification, HazardType, Member, Team, Update } from '../types.js';
import { pickSummary, scoreExplanation } from './case-summary.js';
import type { BackupDto, CreateCaseDto } from './cases.dto.js';

interface BackupDetailResult {
  backup_request: { id: string; case_id: string; needs: string[]; meet_lat: number | null; meet_lng: number | null };
  case: Case;
  suggested_teams: unknown[];
  skipped_closer: unknown[];
}

const HAZARD_FROM_CLASSIFY: Record<Classification['hazard'], HazardType> = {
  flood: 'flood',
  earthquake: 'earthquake',
  fire: 'wildfire',
  landslide: 'landslide',
  other: 'other',
};

@Injectable()
export class CasesService {
  private readonly log = new Logger(CasesService.name);

  constructor(
    private readonly supabase: SupabaseService,
    private readonly classifier: ClassifyService,
    private readonly notify: NotifyService,
    private readonly geocode: GeocodeService,
    private readonly routing: RoutingService,
    private readonly config: ConfigService,
  ) {}

  private get db() {
    return this.supabase.admin;
  }

  /** POST /api/cases — from the LINE webhook / LIFF backend. */
  async create(dto: CreateCaseDto): Promise<Case> {
    // Flood guard before the AI is called: one LINE user / phone can not fill the queue or the AI bill.
    const recent = await this.db.rpc('recent_cases_by_reporter', {
      p_line_uid: dto.line_user_id ?? null,
      p_contact: dto.reporter_contact ?? null,
    });
    if (recent.error) this.log.error(`recent_cases_by_reporter failed: ${recent.error.message}`); // never lose a real case
    else if (Number(recent.data) >= MAX_CASES_PER_REPORTER_PER_HOUR) {
      throw new ApiError('RATE_LIMITED', 'too many reports from this sender in the last hour');
    }
    // Address lookup runs next to classify, so it adds no wait. Both never throw.
    // The place lookup also gives province/district/subdistrict for the case code, so it runs even when the
    // reporter typed an address (their text is kept as the address).
    const [c, place] = await Promise.all([this.classifier.classify(dto.message), this.geocode.lookup(dto.lat, dto.lng)]);
    const foundAddress = place?.address ?? null;
    const address = dto.address ?? foundAddress;
    const vulnerable = [...new Set([...(dto.vulnerable ?? []), ...c.vulnerable])];
    // Layer 0 fallback (submission 3.3): if the text does not say which hazard, use the hazard declared for the area.
    let hazard = HAZARD_FROM_CLASSIFY[c.hazard];
    if (hazard === 'other') hazard = (await this.zoneHazardAt(dto.lat, dto.lng)) ?? 'other';

    const { data, error } = await this.db
      .from('cases')
      .insert({
        hazard_type: hazard,
        urgency: c.urgency,
        // Never a developer explanation as the title (Film 18 Nov, case 938465C7).
        summary: pickSummary(c.summary, dto.message),
        score_explanation: scoreExplanation(c),
        lat: dto.lat,
        lng: dto.lng,
        address,
        people_count: dto.people ?? c.people,
        vulnerable,
        reporter_type: dto.reporter_type ?? null,
        reporter_contact: dto.reporter_contact ?? null,
        reporter_line_uid: dto.line_user_id,
        credibility: 'medium', // has location + LINE id; staff can review
        raw_message: dto.message,
      })
      .select()
      .single<Case>();
    if (error) throw ApiError.fromDb(error);

    const src = await this.db.from('case_sources').insert({
      case_id: data.id,
      channel: 'line',
      raw_message: dto.message,
      line_user_id: dto.line_user_id,
    });
    if (src.error) {
      // Without its source message a case cannot be checked or un-merged later: remove it and fail.
      await this.db.from('cases').delete().eq('id', data.id);
      throw ApiError.fromDb(src.error);
    }

    const audit = await this.db
      .from('audit_log')
      // No phone number or address text here (PDPA): only where the address came from.
      .insert({
        action: 'create',
        case_id: data.id,
        details: { hazard: data.hazard_type, address_source: dto.address ? 'reporter' : foundAddress ? 'longdo' : null },
      });
    if (audit.error) this.log.error(`audit_log insert failed for case ${data.id}: ${audit.error.message}`);

    data.code = await this.assignCode(data.id, place?.parts ?? null);
    // R10.1: the LINE service sends this link to the reporter right away
    (data as Case & { track_url: string | null }).track_url = pageUrl(this.config.get<string>('TRACK_BASE_URL'), data.track_token);

    // Layer 2 (submission M4): suggest duplicates and screen. Suggestions only: a leader confirms any merge.
    // A failure here must never lose the case, so it is logged and the case is still returned.
    const dup = await this.db.rpc('suggest_duplicates', { p_case_id: data.id });
    if (dup.error) this.log.error(`suggest_duplicates failed for case ${data.id}: ${dup.error.message}`);
    const scr = await this.db.rpc('screen_case', { p_case_id: data.id });
    if (scr.error) this.log.error(`screen_case failed for case ${data.id}: ${scr.error.message}`);
    if (!scr.error && Array.isArray(scr.data) && scr.data.length > 0) {
      return { ...data, screening_status: 'pending', screening_reasons: scr.data, credibility: 'needs_review' };
    }
    return data;
  }

  /** จังหวัด · จุดสังเกต · อำเภอ · ตำบล · 017. Never fails the case: on error the case just has no code yet. */
  async assignCode(caseId: string, parts: PlaceParts | null): Promise<string | null> {
    const { data, error } = await this.db.rpc('assign_case_code', {
      p_case_id: caseId,
      p_province: parts?.province ?? null,
      p_landmark: parts?.landmark ?? null,
      p_district: parts?.district ?? null,
      p_subdistrict: parts?.subdistrict ?? null,
    });
    if (error) {
      this.log.error(`assign_case_code failed for case ${caseId}: ${error.message}`);
      return null;
    }
    return data as string;
  }

  /** "รอตรวจสอบ" queue: suspicious cases scoped to the caller's centre. */
  async screening(m: Member): Promise<Case[]> {
    let q = this.db
      .from('cases')
      .select('*')
      .eq('screening_status', 'pending')
      .is('merged_into', null)
      .order('created_at', { ascending: true })
      .limit(500);
    if (!m.command_center_id) return []; // fail closed (review 2 Dec, finding 6)
    q = q.eq('command_center_id', m.command_center_id);
    const { data, error } = await q;
    if (error) throw ApiError.fromDb(error);
    return (data ?? []).map((c) => redactCase(c as Case, m));
  }

  async clearScreening(caseId: string, m: Member): Promise<Case> {
    await assertCaseVisible(this.supabase, m, caseId);
    return this.rpc<Case>('clear_screening', { p_case_id: caseId, p_member_id: m.id });
  }

  /**
   * GET /api/cases/:id/merged: the reports merged into this case, oldest first, so a team reads every report of one place.
   * The main case already shows the combined people / vulnerable / urgency (migration 20261202000000). No contact details.
   */
  async mergedReports(caseId: string, m: Member): Promise<unknown[]> {
    const facts = await assertCaseVisible(this.supabase, m, caseId);
    const { data, error } = await this.db
      .from('cases')
      .select('id, code, created_at, merged_at, summary, raw_message, people_count, vulnerable, urgency, lat, lng, address, reporter_type')
      .eq('merged_into', caseId)
      .order('created_at', { ascending: true })
      .limit(100);
    if (error) throw ApiError.fromDb(error);
    // a unit of another centre that only answers a backup call gets the summary, not the reporter's own words
    const own = mayReadReporter(m, facts);
    return (data ?? []).map((r) => (own ? r : { ...r, raw_message: null }));
  }

  async unmerge(caseId: string, m: Member): Promise<Case> {
    await assertCaseVisible(this.supabase, m, caseId);
    return this.rpc<Case>('unmerge_case', { p_case_id: caseId, p_member_id: m.id });
  }

  private async zoneHazardAt(lat: number, lng: number): Promise<HazardType | null> {
    const { data, error } = await this.db.rpc('zone_hazard_at', { p_lat: lat, p_lng: lng });
    if (error) {
      this.log.error(`zone_hazard_at failed: ${error.message}`);
      return null;
    }
    return (data as HazardType | null) ?? null;
  }

  /** GET /api/cases?status= — most urgent first, with the teams on each case.
   * Dispatchers see only their own centre's cases (server-side filter, AGENTS.md security rule).
   * Team members see only cases their team is involved in (via RLS on case_units).
   */
  async list(m: Member, status?: CaseStatus): Promise<(Case & { case_units: (CaseUnit & { team: Pick<Team, 'id' | 'name'> })[] })[]> {
    let q = this.db
      .from('cases')
      .select('*, case_units(*, team:teams(id, name))')
      .is('merged_into', null)
      .order('urgency', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(500);
    if (status) q = q.eq('status', status);
    // Every role: own centre only. No centre = nothing, never every centre (review 2 Dec, finding 6).
    if (!m.command_center_id) return [];
    q = q.eq('command_center_id', m.command_center_id);
    const { data, error } = await q;
    if (error) throw ApiError.fromDb(error);
    return (data ?? []).map((c) => redactCase(c as Case, m)) as never;
  }

  /** Old body `{backup_note}` → Case. New detailed body (leader-tools R3) → request + suggested teams. */
  async backup(caseId: string, m: Member, dto: BackupDto): Promise<unknown> {
    if (dto.needs === undefined) {
      return this.rpc<Case>('request_backup', { p_case_id: caseId, p_member_id: m.id, p_note: dto.backup_note });
    }
    const meet = dto.meet_lat !== undefined && dto.meet_lng !== undefined;
    const res = await this.rpc<BackupDetailResult>('request_backup_detail', {
      p_case_id: caseId,
      p_member_id: m.id,
      p_needs: dto.needs,
      p_count: dto.count ?? null,
      p_reason: dto.reason ?? null,
      p_urgency: dto.urgency ?? null,
      p_meet_lat: meet ? dto.meet_lat : null,
      p_meet_lng: meet ? dto.meet_lng : null,
      p_note: dto.note ?? dto.backup_note ?? null,
    });
    return this.rankBackupByRoad(res);
  }

  /**
   * SQL suggests by straight line. Re-rank by road travel time to the meeting point (same rules: has every needed
   * capability, available, not already on the case). If routing gives nothing usable, keep the SQL suggestions.
   * The request is already saved: a routing problem never fails it.
   */
  private async rankBackupByRoad(res: BackupDetailResult): Promise<BackupDetailResult & { ranked_by: string }> {
    const r = res.backup_request;
    if (r.meet_lat === null || r.meet_lng === null) return { ...res, ranked_by: 'straight_line' };
    try {
      const units = await this.db.from('case_units').select('team_id').eq('case_id', r.case_id).returns<{ team_id: string }[]>();
      const ranked = await this.routing.rankTeams(
        { lat: r.meet_lat, lng: r.meet_lng },
        { needs: r.needs, onlyAvailable: true, excludeTeamIds: (units.data ?? []).map((u) => u.team_id) },
      );
      const ok = ranked.filter((t) => t.missing.length === 0).slice(0, 3);
      if (ok.length === 0 || ok.every((t) => t.distance_source === 'straight')) return { ...res, ranked_by: 'straight_line' };
      const need = r.needs.filter((n) => n !== 'other');
      return {
        ...res,
        ranked_by: 'road_time',
        suggested_teams: ok.map((t) => ({
          team: t.team,
          distance_km: t.distance_km,
          duration_min: t.duration_min,
          distance_source: t.distance_source,
          reason: [
            need.length ? `มี ${need.join(', ')}` : null,
            'ว่าง',
            t.distance_source === 'road'
              ? `ประมาณ ${t.duration_min ?? '?'} นาที (${t.distance_km} กม. ตามถนน)`
              : `ห่าง ${t.distance_km} กม. (เส้นตรง)`,
          ]
            .filter(Boolean)
            .join(' · '),
        })),
      };
    } catch (err) {
      this.log.error(`road ranking for backup ${r.id} failed: ${(err as Error).message}`);
      return { ...res, ranked_by: 'straight_line' };
    }
  }

  /** GET /api/backup-requests — leaders; distance is from the caller's team. */
  listBackupRequests(m: Member, status?: string): Promise<unknown[]> {
    return this.rpc<unknown[]>('list_backup_requests', { p_member_id: m.id, p_status: status ?? null });
  }

  /** POST /api/backup-requests/:id/accept — another team's leader; the team joins as support. */
  async acceptBackupRequest(requestId: string, m: Member): Promise<unknown> {
    const r = await this.rpc<{ case_id: string }>('accept_backup_request', { p_request_id: requestId, p_member_id: m.id });
    await this.notify.notifyVictim(await this.reporterOf(r.case_id), `มีหน่วย ${await this.teamName(m.team_id)} มาช่วยเพิ่ม`);
    return r;
  }

  setBackupStatus(requestId: string, m: Member, status: string): Promise<unknown> {
    return this.rpc('set_backup_status', { p_request_id: requestId, p_member_id: m.id, p_status: status });
  }

  /** a unit adding itself to a case is off (Aum 21 Nov): the กอ.ปภ. assigns every unit, even a second one */
  async join(_caseId: string, _m: Member): Promise<CaseUnit> {
    throw new ApiError('SELF_ACCEPT_OFF', 'กอ.ปภ. เป็นผู้มอบเคสให้หน่วย หน่วยรับเคสเองไม่ได้');
  }

  assign(caseId: string, leader: Member, memberId: string): Promise<Assignment> {
    return this.rpc<Assignment>('assign_member', { p_case_id: caseId, p_leader_id: leader.id, p_member_id: memberId });
  }

  addUpdate(caseId: string, m: Member, note: string): Promise<Update> {
    return this.rpc<Update>('add_case_update', { p_case_id: caseId, p_member_id: m.id, p_note: note });
  }

  async close(caseId: string, m: Member): Promise<Case> {
    const c = await this.rpc<Case>('close_case', { p_case_id: caseId, p_member_id: m.id });
    await this.notify.notifyVictim(c.reporter_line_uid, 'ปิดเคสแล้ว ขอให้ปลอดภัย');
    return c;
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.db.rpc(fn, args);
    if (error) throw ApiError.fromDb(error);
    return data as T;
  }

  private async teamName(teamId: string): Promise<string> {
    const { data } = await this.db.from('teams').select('name').eq('id', teamId).maybeSingle<{ name: string }>();
    return data?.name ?? 'กู้ภัย';
  }

  private async reporterOf(caseId: string): Promise<string | null> {
    const { data } = await this.db
      .from('cases')
      .select('reporter_line_uid')
      .eq('id', caseId)
      .maybeSingle<{ reporter_line_uid: string | null }>();
    return data?.reporter_line_uid ?? null;
  }
}
