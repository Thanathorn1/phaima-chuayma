import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiError } from '../common/api-error.js';
import { newMissionToken, pageUrl } from '../integrations/links.js';
import { NotifyService } from '../integrations/notify.service.js';
import { BUCKET, VIEW_SECONDS } from '../media/media-rules.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { hashJoinCode, newJoinCode } from '../team/join-code.js';
import { phoneLoginEmail } from '../team/phone-login.js';
import type { Case, Dispatch, Member, Outcome } from '../types.js';
import type {
  AcceptCaseDto,
  CompleteDto,
  CountsDto,
  CreateTeamDto,
  DeclineDto,
  DestinationDto,
  DispatchCaseDto,
  DispatchStatusDto,
  ListDispatchQuery,
  LocationDto,
  TakeJobDto,
} from './dispatch.dto.js';

const OPEN = ['requested', 'offered', 'accepted', 'en_route', 'on_scene', 'transporting', 'problem'];

/** a leader may not take a case by themselves: the กอ.ปภ. assigns it (Aum 21 Nov) */
export const selfPickOff = () => new ApiError('SELF_ACCEPT_OFF', 'กอ.ปภ. เป็นผู้มอบเคสให้หน่วย หน่วยรับเคสเองไม่ได้');

const OUTCOME_TH: Record<Outcome, string> = {
  rescued: 'ช่วยเหลือสำเร็จ',
  hospital: 'นำส่งโรงพยาบาลแล้ว',
  supplies: 'ส่งเสบียงแล้ว',
  evacuated: 'ส่งศูนย์พักพิงแล้ว',
  handed_over: 'ส่งต่อหน่วยอื่นแล้ว',
  not_found: 'ไม่พบผู้ประสบภัยที่จุดนี้',
  false_report: 'ปิดเรื่องแล้ว',
  other: 'จบการช่วยเหลือแล้ว',
};

type AcceptResult = {
  dispatch: Dispatch;
  case: Case;
  role: 'lead' | 'support';
  warnings: unknown[];
  label: string | null;
  capacity: unknown;
};
type Mission = { mission_token: string | null; mission_url: string | null };

/**
 * กอ.ปภ. command centre (.kiro/specs/command-center). Rules live in SQL functions (20261119040000 + 060000);
 * this layer validates input, calls them, makes mission links and tells the reporter in LINE.
 * Notifications never fail an action.
 */
@Injectable()
export class DispatchService {
  private readonly log = new Logger(DispatchService.name);
  private readonly trackBase: string | undefined;
  private readonly missionBase: string | undefined;

  constructor(
    private readonly supabase: SupabaseService,
    private readonly notify: NotifyService,
    config: ConfigService,
  ) {
    this.trackBase = config.get<string>('TRACK_BASE_URL') || undefined;
    this.missionBase = config.get<string>('MISSION_BASE_URL') || undefined;
  }

  private get db() {
    return this.supabase.admin;
  }

  // ─── centre ─────────────────────────────────────────────
  async overview(m: Member): Promise<unknown> {
    type Job = { dispatch_id: string; status: string; replaced_by?: string | null };
    const ov = await this.rpc<{ problems?: number; teams?: { id: string; base_photo_url?: string | null; base_photo_at?: string | null; jobs?: Job[] }[] }>('command_overview', { p_member_id: m.id });
    // DX 21 Nov: a problem job the centre already sent another unit for says who took over; `problems` counts only the
    // ones still waiting for the centre (the red badge)
    const problemJobs = (ov?.teams ?? []).flatMap((t) => t.jobs ?? []).filter((j) => j.status === 'problem');
    if (problemJobs.length) {
      const by = await this.replacements(problemJobs.map((j) => j.dispatch_id));
      for (const j of problemJobs) j.replaced_by = by.get(j.dispatch_id) ?? null;
      ov.problems = problemJobs.filter((j) => !j.replaced_by).length;
    }
    // the photo each unit took of its base (Film 21 Nov): short-lived signed links, only for units that have one
    const ids = (ov?.teams ?? []).map((t) => t.id);
    if (ids.length) {
      const { data } = await this.db.from('teams').select('id, base_photo_path, base_photo_at').in('id', ids).not('base_photo_path', 'is', null)
        .returns<{ id: string; base_photo_path: string; base_photo_at: string | null }[]>();
      if (data?.length) {
        const { data: signed } = await this.db.storage.from(BUCKET).createSignedUrls(data.map((r) => r.base_photo_path), VIEW_SECONDS);
        const url = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
        const byId = new Map(data.map((r) => [r.id, r]));
        for (const t of ov.teams ?? []) {
          const r = byId.get(t.id);
          t.base_photo_url = r ? url.get(r.base_photo_path) ?? null : null;
          t.base_photo_at = r?.base_photo_at ?? null;
        }
      }
    }
    return ov;
  }

  /** R2 register a unit + leader. The leader's join code is returned ONCE; no password goes to the centre. */
  async registerUnit(m: Member, dto: CreateTeamDto) {
    for (let attempt = 1; ; attempt++) {
      const code = newJoinCode();
      try {
        const res = await this.rpc<{ team: unknown; leader: Member; join_expires_at: string; capacity: unknown }>('register_unit', {
          p_dispatcher_id: m.id,
          p_name: dto.name,
          p_org_name: dto.org_name ?? null,
          p_zone: dto.zone ?? null,
          p_kind: dto.kind ?? 'rescue',
          p_people_total: dto.people_total ?? null,
          p_equipment: dto.equipment ?? [],
          p_capabilities: dto.capabilities ?? [],
          p_lat: dto.lat ?? null,
          p_lng: dto.lng ?? null,
          p_leader_name: dto.leader_name,
          p_leader_phone: dto.leader_phone ?? null,
          p_code_hash: hashJoinCode(code),
        });
        if (dto.leader_password && dto.leader_phone) {
          const login = await this.makeLeaderLogin(dto.leader_phone, dto.leader_password, hashJoinCode(code));
          // login made: the code is used up; failed: the unit exists anyway and the leader can still use /join
          if (login.ok) return { ...res, join_code: null, leader_login: { phone: dto.leader_phone } };
          return { ...res, join_code: code, leader_login: null, warning: login.reason };
        }
        return { ...res, join_code: code };
      } catch (err) {
        if (!(err instanceof ApiError && err.code === 'CODE_COLLISION' && attempt < 3)) throw err;
      }
    }
  }

  /**
   * Film 21 Nov: the centre sets the leader's first password → create the Auth user (phone login address) and redeem
   * the invite right away, the same two steps /api/join does. Never throws: the unit is already registered.
   */
  private async makeLeaderLogin(phone: string, password: string, codeHash: string): Promise<{ ok: true } | { ok: false; reason: string }> {
    const created = await this.db.auth.admin.createUser({ email: phoneLoginEmail(phone), password, email_confirm: true });
    if (created.error || !created.data.user) {
      const msg = created.error?.message ?? '';
      if (/already|registered|exists/i.test(msg)) return { ok: false, reason: 'PHONE_TAKEN' };
      if (/password/i.test(msg)) return { ok: false, reason: 'WEAK_PASSWORD' };
      this.log.error(`leader login not created: ${msg}`);
      return { ok: false, reason: 'LOGIN_FAILED' };
    }
    const userId = created.data.user.id;
    try {
      await this.rpc('redeem_invite', { p_code_hash: codeHash, p_auth_user_id: userId });
      return { ok: true };
    } catch (err) {
      const del = await this.db.auth.admin.deleteUser(userId);
      if (del.error) this.log.error(`orphan auth user ${userId} not removed: ${del.error.message}`);
      this.log.error(`redeem_invite after register failed: ${(err as Error).message}`);
      return { ok: false, reason: 'LOGIN_FAILED' };
    }
  }

  /** R6a.5/6 +/− people and equipment with a reason (dispatcher: any unit of the centre · leader: own unit) */
  setCounts(m: Member, teamId: string, dto: CountsDto): Promise<unknown> {
    return this.rpc('set_team_counts', {
      p_member_id: m.id,
      p_team_id: teamId,
      p_people_total: dto.people_total ?? null,
      p_equipment: dto.equipment ?? [],
      p_reason: dto.reason,
      p_note: dto.note ?? null,
    });
  }

  setSelfAccept(m: Member, allowed: boolean): Promise<unknown> {
    return this.rpc('set_self_accept', { p_operator_id: m.id, p_allowed: allowed });
  }

  /** R1.4 tap a unit = offer the case; the unit has 3 minutes to answer (respond_by) */
  async dispatchCase(m: Member, caseId: string, dto: DispatchCaseDto): Promise<Dispatch> {
    const d = await this.rpc<Dispatch>('dispatch_case', {
      p_operator_id: m.id,
      p_case_id: caseId,
      p_team_id: dto.team_id,
      p_note: dto.note ?? null,
    });
    // LINE quota (Film 20 Nov): the reporter gets 2 pushes per case only, "unit accepted" (+ tracking link) and "done".
    // Being dispatched / on the way / on scene / transporting show on the /track/ page instead.
    return d;
  }

  async approve(m: Member, dispatchId: string): Promise<AcceptResult & Mission> {
    const res = await this.rpc<AcceptResult>('approve_request', { p_operator_id: m.id, p_dispatch_id: dispatchId });
    return this.afterAccept(res, res.dispatch.accepted_by ?? m.id);
  }

  cancel(m: Member, dispatchId: string, reason?: string): Promise<Dispatch> {
    return this.rpc<Dispatch>('cancel_dispatch', { p_operator_id: m.id, p_dispatch_id: dispatchId, p_reason: reason ?? null });
  }

  // ─── unit ───────────────────────────────────────────────
  /**
   * POST /cases/:id/accept: confirms the centre's offer of this case to the leader's unit. Aum 21 Nov: a leader never
   * takes a case by themselves, only the กอ.ปภ. assigns, so with no offer this is refused (even while self_accept_allowed).
   */
  async selfAccept(m: Member, caseId: string, dto: AcceptCaseDto) {
    await this.mustBeOffered(m, caseId);
    const res = await this.rpc<AcceptResult>('accept_case', {
      p_case_id: caseId,
      p_member_id: m.id,
      p_people: dto.people ?? null,
      p_equipment: dto.equipment ?? [],
    });
    const done = await this.afterAccept(res, m.id);
    // old body/response kept: the Case itself, plus the job
    return { ...res.case, dispatch: done.dispatch, role: done.role, label: done.label, capacity: done.capacity,
             mission_token: done.mission_token, mission_url: done.mission_url };
  }

  /** option B (a unit asks for a case) is off (Aum 21 Nov): only the กอ.ปภ. assigns. The SQL would auto-approve it. */
  async request(_m: Member, _caseId: string, _dto: TakeJobDto): Promise<never> {
    throw selfPickOff();
  }

  /** the leader's unit holds an 'offered' job on this case from the centre, or SELF_ACCEPT_OFF */
  async mustBeOffered(m: Member, caseId: string): Promise<void> {
    if (!m.team_id) throw selfPickOff();
    const { data, error } = await this.db.from('case_dispatches').select('id')
      .eq('case_id', caseId).eq('team_id', m.team_id).eq('status', 'offered').limit(1);
    if (error) throw new ApiError('INTERNAL', 'database error');
    if (!data?.length) throw selfPickOff();
  }

  async accept(m: Member, dispatchId: string, dto: TakeJobDto): Promise<AcceptResult & Mission> {
    const res = await this.rpc<AcceptResult>('accept_dispatch', {
      p_leader_id: m.id,
      p_dispatch_id: dispatchId,
      p_people: dto.people,
      p_equipment: dto.equipment ?? [],
    });
    return this.afterAccept(res, m.id);
  }

  /** people + equipment for an accepted job before leaving (capacity checked in SQL set_dispatch_crew) */
  setCrew(m: Member, dispatchId: string, dto: TakeJobDto): Promise<{ dispatch: Dispatch; label: string | null; capacity: unknown }> {
    return this.rpc('set_dispatch_crew', {
      p_leader_id: m.id,
      p_dispatch_id: dispatchId,
      p_people: dto.people,
      p_equipment: dto.equipment ?? [],
    });
  }

  decline(m: Member, dispatchId: string, dto: DeclineDto): Promise<Dispatch> {
    return this.rpc<Dispatch>('decline_dispatch', {
      p_leader_id: m.id,
      p_dispatch_id: dispatchId,
      p_code: dto.reason,
      p_note: dto.note ?? null,
    });
  }

  async setStatus(m: Member, dispatchId: string, dto: DispatchStatusDto): Promise<Dispatch> {
    const d = await this.rpc<Dispatch>('set_dispatch_status', {
      p_member_id: m.id,
      p_dispatch_id: dispatchId,
      p_status: dto.status,
      p_note: dto.note ?? null,
    });
    // No LINE push per step (Film 20 Nov, quota): en_route / on_scene / transporting show live on /track/.
    return d;
  }

  async complete(m: Member, dispatchId: string, dto: CompleteDto) {
    const res = await this.rpc<{ dispatch: Dispatch; case: Case; case_closed: boolean }>('complete_dispatch', {
      p_leader_id: m.id,
      p_dispatch_id: dispatchId,
      p_outcome: dto.outcome,
      p_destination_id: dto.destination_id ?? null,
      p_destination: dto.destination ?? null,
      p_destination_lat: dto.destination_lat ?? null,
      p_destination_lng: dto.destination_lng ?? null,
      p_people_helped: dto.people_helped ?? null,
      p_note: dto.note ?? null,
    });
    if (res.case_closed && res.case.outcome !== 'false_report') {
      const team = await this.teamName(res.dispatch.team_id);
      const where = res.case.destination ? ` (${res.case.destination})` : '';
      const outcome = res.case.outcome ?? dto.outcome;
      await this.notify.notifyVictim(res.case.reporter_line_uid, `หน่วย ${team} ${OUTCOME_TH[outcome]}${where} ขอให้ปลอดภัย`);
    }
    return res;
  }

  /** R4 GPS, every 10–15 s while on the case */
  location(m: Member, dispatchId: string, dto: LocationDto): Promise<unknown> {
    return this.rpc('report_location', {
      p_member_id: m.id,
      p_dispatch_id: dispatchId,
      p_lat: dto.lat,
      p_lng: dto.lng,
      p_accuracy_m: dto.accuracy_m ?? null,
      p_heading: dto.heading ?? null,
    });
  }

  /** R3.8 revoke + remake the mission link (old link stops working) */
  async renewMission(m: Member, dispatchId: string): Promise<Mission> {
    return this.makeMission(m.id, dispatchId);
  }

  /** centre sees every job of its centre; a unit sees its own */
  async list(m: Member, q: ListDispatchQuery): Promise<unknown[]> {
    let query = this.db
      .from('case_dispatches')
      // raw_message = what the reporter typed (the unit shows it under the summary). !inner so the กอ.ปภ. can be limited to its centre.
      .select('*, case:cases!inner(id, code, summary, raw_message, status, hazard_type, urgency, lat, lng, address, command_center_id), team:teams(id, name, kind, status)')
      .order('updated_at', { ascending: false })
      .limit(300);
    if (m.role !== 'dispatcher') query = query.eq('team_id', m.team_id);
    // a กอ.ปภ. sees the jobs of its own centre only (it used to see every centre's jobs)
    else if (!m.command_center_id) return []; // a กอ.ปภ. with no centre sees nothing, never every centre (review 2 Dec)
    else query = query.eq('case.command_center_id', m.command_center_id);
    if (q.status) query = query.eq('status', q.status);
    if (q.state === 'open') query = query.in('status', OPEN);
    if (q.case_id) query = query.eq('case_id', q.case_id);
    const { data, error } = await query;
    if (error) throw ApiError.fromDb(error);
    const rows = data as Record<string, unknown>[];
    // a problem job another unit took over: the name of that unit (the stuck unit is told to end its job)
    const replaced = rows.filter((r) => r.status === 'problem' && r.replaced_by_dispatch_id).map((r) => r.id as string);
    const by = replaced.length ? await this.replacements(replaced) : new Map<string, string>();
    // the stored mission value is only a hash: never send it out
    return rows.map(({ mission_token_hash: _h, ...rest }) => ({ ...rest, replaced_by: by.get(rest.id as string) ?? null }));
  }

  /**
   * dispatch id → name of the unit sent to take over from it, only while that unit's job is live (not declined /
   * cancelled). Same rule as the SQL _live_replacement.
   */
  private async replacements(dispatchIds: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const { data, error } = await this.db.from('case_dispatches').select('id, replaced_by_dispatch_id').in('id', dispatchIds)
      .not('replaced_by_dispatch_id', 'is', null).returns<{ id: string; replaced_by_dispatch_id: string }[]>();
    if (error) {
      this.log.error(`replacements: ${error.message}`);
      return out;
    }
    if (!data?.length) return out;
    const { data: repl } = await this.db.from('case_dispatches').select('id, status, team:teams(name)')
      .in('id', data.map((r) => r.replaced_by_dispatch_id)).not('status', 'in', '(declined,cancelled)')
      .returns<{ id: string; status: string; team: { name: string } | null }[]>();
    const name = new Map((repl ?? []).map((r) => [r.id, r.team?.name ?? 'หน่วยอื่น']));
    for (const r of data) {
      const n = name.get(r.replaced_by_dispatch_id);
      if (n) out.set(r.id, n);
    }
    return out;
  }

  // ─── destinations (R6b) + report (R7a) ──────────────────
  destinations(m: Member): Promise<unknown> {
    return this.rpc('list_destinations', { p_member_id: m.id });
  }

  upsertDestination(m: Member, id: string | null, dto: DestinationDto): Promise<unknown> {
    return this.rpc('upsert_destination', {
      p_dispatcher_id: m.id,
      p_id: id,
      p_name: dto.name ?? null,
      p_kind: dto.kind ?? null,
      p_lat: dto.lat ?? null,
      p_lng: dto.lng ?? null,
      p_phone: dto.phone ?? null,
      p_capacity: dto.capacity ?? null,
      p_status: dto.status ?? null,
      p_status_note: dto.status_note ?? null,
    });
  }

  report(m: Member, from: Date, to: Date, teamId?: string, hazard?: string): Promise<unknown> {
    return this.rpc('report_summary', {
      p_member_id: m.id,
      p_from: from.toISOString(),
      p_to: to.toISOString(),
      p_team_id: teamId ?? null,
      p_hazard: hazard ?? null,
    });
  }

  // ─── helpers ────────────────────────────────────────────
  /** R3.9 after "ยืนยันรับเคส": mission link for the leader + LINE to the reporter with the tracking button */
  private async afterAccept(res: AcceptResult, memberId: string): Promise<AcceptResult & Mission> {
    let mission: Mission = { mission_token: null, mission_url: null };
    try {
      mission = await this.makeMission(memberId, res.dispatch.id);
    } catch (err) {
      this.log.error(`mission link for dispatch ${res.dispatch.id} failed: ${(err as Error).message}`);
    }
    // Push 1 of 2 to the reporter (Film 20 Nov): only when the lead unit accepts, with the tracking button.
    // A support unit joining later shows on /track/ (no extra push).
    if (res.role === 'lead') {
      const team = await this.teamName(res.dispatch.team_id);
      await this.notify.notifyVictim(res.case.reporter_line_uid, `หน่วย ${team} รับเรื่องแล้ว กำลังไปหาคุณ · กดดูว่าหน่วยถึงไหนแล้ว`, this.trackButton(res.case));
    }
    const { mission_token_hash: _h, ...dispatch } = res.dispatch as Dispatch & { mission_token_hash?: string };
    return { ...res, dispatch: dispatch as Dispatch, ...mission };
  }

  private async makeMission(memberId: string, dispatchId: string): Promise<Mission> {
    const { token, hash } = newMissionToken();
    await this.rpc('set_mission_link', { p_member_id: memberId, p_dispatch_id: dispatchId, p_token_hash: hash });
    return { mission_token: token, mission_url: pageUrl(this.missionBase, token) };
  }

  private trackButton(c: Pick<Case, 'track_token'> | null) {
    const url = pageUrl(this.trackBase, c?.track_token);
    return url ? { label: 'ดูว่าหน่วยถึงไหนแล้ว', url } : null;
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

  private async caseOf(caseId: string): Promise<Pick<Case, 'reporter_line_uid' | 'track_token'> | null> {
    const { data } = await this.db
      .from('cases')
      .select('reporter_line_uid, track_token')
      .eq('id', caseId)
      .maybeSingle<Pick<Case, 'reporter_line_uid' | 'track_token'>>();
    return data ?? null;
  }
}
