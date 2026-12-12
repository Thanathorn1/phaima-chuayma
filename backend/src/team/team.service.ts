import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type { Member, Team } from '../types.js';
import { hashJoinCode, legacyJoinCodeHash, newJoinCode } from './join-code.js';
import { BUCKET, checkFile, VIEW_SECONDS } from '../media/media-rules.js';
import { basePhotoFolder, basePhotoPath, isOwnBasePhotoPath } from './base-photo.js';

/** a base photo follows the case photo rules (≤ 10 MB, jpeg/png/webp/heic/heif) */
const checkBasePhoto = (type: string | undefined, size: number | undefined) => checkFile('photo', type, size);
import type { SetEquipmentDto } from '../dispatch/dispatch.dto.js';
import type { AddMemberDto, JoinDto, UpdateMemberDto, UpdateTeamDto } from './team.dto.js';

/** What the API shows about a member. Never auth_user_id; phone only to the own team's leader (PDPA). */
export interface MemberView {
  id: string;
  team_id: string;
  name: string;
  code: string | null;
  role: Member['role'];
  active: boolean;
  has_login: boolean;
  created_at: string;
  phone?: string | null;
  /** leader only: an unused join code is waiting until this time */
  join_expires_at?: string | null;
}

function view(m: Member, forLeader: boolean, joinExpiresAt?: string | null): MemberView {
  const v: MemberView = {
    id: m.id,
    team_id: m.team_id,
    name: m.name,
    code: m.code,
    role: m.role,
    active: m.active,
    has_login: m.auth_user_id !== null,
    created_at: m.created_at,
  };
  if (forLeader) {
    v.phone = m.phone;
    v.join_expires_at = joinExpiresAt ?? null;
  }
  return v;
}

/** A banned auth user cannot sign in at all; ~100 years = until the leader turns them back on. */
const BAN_FOREVER = '876000h';

@Injectable()
export class TeamService {
  private readonly log = new Logger(TeamService.name);

  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.admin;
  }

  /** GET /api/team — the caller's own team, with the stock list and what is left. */
  async get(me: Member): Promise<Team & { members: MemberView[]; equipment: unknown; base_photo_url: string | null }> {
    const isLeader = me.role === 'leader';
    const [team, members, equipment] = await Promise.all([
      this.db.from('teams').select('*').eq('id', me.team_id).single<Team>(),
      this.db.from('members').select('*').eq('team_id', me.team_id).order('created_at').returns<Member[]>(),
      this.db.rpc('team_equipment_status', { p_member_id: me.id }),
    ]);
    if (team.error) throw ApiError.fromDb(team.error);
    if (members.error) throw ApiError.fromDb(members.error);
    if (equipment.error) throw ApiError.fromDb(equipment.error);

    const pending = new Map<string, string>();
    if (isLeader && members.data.length > 0) {
      const inv = await this.db
        .from('member_invites')
        .select('member_id, expires_at')
        .in('member_id', members.data.map((m) => m.id))
        .is('used_at', null)
        .is('revoked_at', null)
        .gt('expires_at', new Date().toISOString())
        .returns<{ member_id: string; expires_at: string }[]>();
      if (inv.error) throw ApiError.fromDb(inv.error);
      for (const i of inv.data) pending.set(i.member_id, i.expires_at);
    }
    return {
      ...team.data,
      base_photo_url: await this.signBasePhoto(team.data.base_photo_path ?? null),
      equipment: equipment.data,
      members: members.data.map((m) => view(m, isLeader, pending.get(m.id))),
    };
  }

  // ─── base photo (Film 21 Nov): the leader photographs the base, the กอ.ปภ. sees it in the unit panel ───

  /** POST /api/team/base-photo — leader only. Signed upload link (PUT) for a photo of the base. */
  async startBasePhoto(me: Member, dto: { content_type?: string; size_bytes?: number }) {
    if (me.role !== 'leader') throw new ApiError('NOT_LEADER', 'only team leaders can do this');
    const file = checkBasePhoto(dto.content_type, dto.size_bytes);
    if (!file.ok) throw new ApiError(file.code, file.message);
    const path = basePhotoPath(me.team_id, randomUUID(), file.ext);
    const { data, error } = await this.db.storage.from(BUCKET).createSignedUploadUrl(path);
    if (error || !data) {
      this.log.warn(`base photo upload link failed: ${error?.message?.slice(0, 80)}`);
      throw new ApiError('STORAGE_UNAVAILABLE', 'file storage is not available right now');
    }
    return {
      path,
      upload: { method: 'PUT', url: data.signedUrl, headers: { 'content-type': dto.content_type!.toLowerCase() }, expires_in: 7200 },
    };
  }

  /** POST /api/team/base-photo/done {path} — checks the file is there and is a photo, then makes it the base photo. */
  async finishBasePhoto(me: Member, path: unknown): Promise<{ base_photo_url: string | null; base_photo_at: string }> {
    if (me.role !== 'leader') throw new ApiError('NOT_LEADER', 'only team leaders can do this');
    if (!isOwnBasePhotoPath(me.team_id, path)) throw new ApiError('VALIDATION', 'path is not an upload of this team');
    const name = path.split('/')[1];
    const { data: objs, error: lErr } = await this.db.storage.from(BUCKET).list(basePhotoFolder(me.team_id), { search: name, limit: 5 });
    if (lErr) throw new ApiError('STORAGE_UNAVAILABLE', 'file storage is not available right now');
    const obj = objs?.find((o) => o.name === name);
    if (!obj) throw new ApiError('NOT_UPLOADED', 'the file has not been uploaded yet');
    const size = Number(obj.metadata?.size ?? 0);
    const type = String(obj.metadata?.mimetype ?? '').toLowerCase();
    const check = checkBasePhoto(type, size);
    if (!check.ok) {
      await this.db.storage.from(BUCKET).remove([path]);
      throw new ApiError(check.code, check.message);
    }
    const { data: old } = await this.db.from('teams').select('base_photo_path').eq('id', me.team_id).maybeSingle<{ base_photo_path: string | null }>();
    const at = new Date().toISOString();
    const { error } = await this.db.from('teams').update({ base_photo_path: path, base_photo_at: at }).eq('id', me.team_id);
    if (error) throw ApiError.fromDb(error);
    // the old photo is no longer shown anywhere
    if (old?.base_photo_path && old.base_photo_path !== path) await this.db.storage.from(BUCKET).remove([old.base_photo_path]);
    return { base_photo_url: await this.signBasePhoto(path), base_photo_at: at };
  }

  private async signBasePhoto(path: string | null): Promise<string | null> {
    if (!path) return null;
    const { data } = await this.db.storage.from(BUCKET).createSignedUrl(path, VIEW_SECONDS);
    return data?.signedUrl ?? null;
  }

  /** PUT /api/team/equipment — leader replaces the stock list */
  setEquipment(me: Member, dto: SetEquipmentDto): Promise<unknown> {
    return this.rpc('set_team_equipment', { p_leader_id: me.id, p_items: dto.items });
  }

  /** POST /api/team/withdraw — leader, not while a job is open */
  withdraw(me: Member): Promise<Team> {
    return this.rpc<Team>('withdraw_team', { p_leader_id: me.id });
  }

  /** PATCH /api/team — leader, own team only (checked in SQL). Returns the team + warnings (R1.4, never blocks). */
  async update(me: Member, dto: UpdateTeamDto): Promise<Team & { warnings: unknown[] }> {
    const setLocation = dto.lat !== undefined && dto.lng !== undefined;
    const res = await this.rpc<{ team: Team; warnings: unknown[] }>('update_team', {
      p_leader_id: me.id,
      p_status: dto.status ?? null,
      p_capabilities: dto.capabilities ?? null,
      p_set_location: setLocation,
      p_lat: setLocation ? dto.lat : null,
      p_lng: setLocation ? dto.lng : null,
    });
    return { ...res.team, warnings: res.warnings };
  }

  /** POST /api/team/members — returns the join code ONCE. No password ever goes to the leader. */
  async addMember(me: Member, dto: AddMemberDto) {
    for (let attempt = 1; ; attempt++) {
      const code = newJoinCode();
      try {
        const res = await this.rpc<{ member: Member; join_expires_at: string }>('add_member', {
          p_leader_id: me.id,
          p_name: dto.name,
          p_phone: dto.phone ?? null,
          p_role: dto.role ?? 'member',
          p_code_hash: hashJoinCode(code),
        });
        return { member: view(res.member, true, res.join_expires_at), join_code: code, join_expires_at: res.join_expires_at };
      } catch (err) {
        if (!(err instanceof ApiError && err.code === 'CODE_COLLISION' && attempt < 3)) throw err;
      }
    }
  }

  /** POST /api/team/members/:id/invite — new code, the old one stops working. */
  async regenerateInvite(me: Member, memberId: string) {
    for (let attempt = 1; ; attempt++) {
      const code = newJoinCode();
      try {
        const res = await this.rpc<{ join_expires_at: string }>('regenerate_invite', {
          p_leader_id: me.id,
          p_member_id: memberId,
          p_code_hash: hashJoinCode(code),
        });
        return { join_code: code, join_expires_at: res.join_expires_at };
      } catch (err) {
        if (!(err instanceof ApiError && err.code === 'CODE_COLLISION' && attempt < 3)) throw err;
      }
    }
  }

  /** PATCH /api/team/members/:id — active / role / phone. Deactivating also blocks sign-in (ban), history stays. */
  async updateMember(me: Member, memberId: string, dto: UpdateMemberDto): Promise<MemberView> {
    const m = await this.rpc<Member>('set_member', {
      p_leader_id: me.id,
      p_member_id: memberId,
      p_active: dto.active ?? null,
      p_role: dto.role ?? null,
      p_set_phone: dto.phone !== undefined,
      p_phone: dto.phone ?? null,
    });
    if (dto.active !== undefined && m.auth_user_id) {
      // Best effort: the API already refuses inactive members (AuthGuard + is_staff()), the ban also stops sign-in.
      const { error } = await this.db.auth.admin.updateUserById(m.auth_user_id, {
        ban_duration: m.active ? 'none' : BAN_FOREVER,
      });
      if (error) this.log.error(`could not ${m.active ? 'unban' : 'ban'} auth user of member ${m.id}: ${error.message}`);
    }
    return view(m, true);
  }

  /**
   * POST /api/join (public, rate limited). The member sets their own email + password; we create the
   * Supabase auth user and link it. If linking fails, the new auth user is removed again.
   */
  async join(dto: JoinDto, ipHash: string) {
    await this.rpc('join_throttle', { p_ip_hash: ipHash });
    let codeHash = hashJoinCode(dto.join_code);
    try {
      await this.rpc<string>('check_invite', { p_code_hash: codeHash });
    } catch (err) {
      // codes issued before JOIN_CODE_PEPPER was set are stored with the old hash
      const legacy = legacyJoinCodeHash(dto.join_code);
      if (!(err instanceof ApiError && err.code === 'INVALID_CODE') || legacy === codeHash) throw err;
      await this.rpc<string>('check_invite', { p_code_hash: legacy });
      codeHash = legacy;
    }

    const created = await this.db.auth.admin.createUser({
      email: dto.email,
      password: dto.password,
      email_confirm: true, // the leader handed over the code in person: no confirmation email
    });
    if (created.error || !created.data.user) {
      const msg = created.error?.message ?? '';
      if (/already|registered|exists/i.test(msg)) throw new ApiError('EMAIL_TAKEN', 'this email already has an account');
      if (/password/i.test(msg)) throw new ApiError('VALIDATION', 'password is too weak');
      this.log.error(`createUser failed: ${msg}`);
      throw new ApiError('INTERNAL', 'could not create the account');
    }

    const userId = created.data.user.id;
    try {
      const m = await this.rpc<Member>('redeem_invite', { p_code_hash: codeHash, p_auth_user_id: userId });
      return { member: view(m, false) };
    } catch (err) {
      const del = await this.db.auth.admin.deleteUser(userId);
      if (del.error) this.log.error(`orphan auth user ${userId} not removed: ${del.error.message}`);
      throw err;
    }
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.db.rpc(fn, args);
    if (error) throw ApiError.fromDb(error);
    return data as T;
  }
}
