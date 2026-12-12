import { Injectable, Logger } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { hashJoinCode, newJoinCode } from '../team/join-code.js';
import type { Member } from '../types.js';
import { adminUser, type AdminUser } from './admin-view.js';
import type { AddAdminUserDto, UpdateAdminUserDto } from './admin.dto.js';

/** A banned auth user cannot sign in at all; ~100 years = until the super admin turns the account back on. */
const BAN_FOREVER = '876000h';

const SELECT = 'id, name, role, phone, active, created_at, auth_user_id, command_center_id, team:teams(name, kind, command_center_id)';
type Row = Member & { team: { name: string; kind: string | null; command_center_id: string | null } | null };

/** API 8e (backend/FRONTEND_GUIDE.md): accounts and centres for the dev team. Every call is behind SuperAdminGuard. */
@Injectable()
export class AdminService {
  private readonly log = new Logger(AdminService.name);

  constructor(private readonly supabase: SupabaseService) {}

  private get db() {
    return this.supabase.admin;
  }

  /** GET /admin/centers — each centre with its units (for the unit picker of a leader / member). */
  async centers() {
    const [c, t] = await Promise.all([
      this.db.from('command_centers').select('id, name, area_name').order('name').returns<{ id: string; name: string; area_name: string | null }[]>(),
      this.db
        .from('teams')
        .select('id, name, command_center_id')
        .neq('kind', 'command')
        .not('command_center_id', 'is', null)
        .order('name')
        .returns<{ id: string; name: string; command_center_id: string }[]>(),
    ]);
    if (c.error) throw ApiError.fromDb(c.error);
    if (t.error) throw ApiError.fromDb(t.error);
    return {
      centers: c.data.map((x) => ({
        ...x,
        units: t.data.filter((u) => u.command_center_id === x.id).map((u) => ({ id: u.id, name: u.name })),
      })),
    };
  }

  /** GET /admin/users — every account, grouped by the page. */
  async users(): Promise<{ users: AdminUser[] }> {
    const { data, error } = await this.db.from('members').select(SELECT).order('created_at', { ascending: false }).limit(2000).returns<Row[]>();
    if (error) throw ApiError.fromDb(error);
    const emails = await this.emails();
    return { users: data.map((m) => adminUser(m, m.auth_user_id ? emails.get(m.auth_user_id) : null)) };
  }

  /**
   * POST /admin/users.
   * leader / member: needs team_id (a unit of center_id) and a phone → a join code (6 digits, shown ONCE, 24 h) for /join.
   * dispatcher: a phone → join code too; or email + password → the login is made now and join_code is null.
   */
  async add(dto: AddAdminUserDto, by: string): Promise<AdminUser & { join_code: string | null; join_expires_at: string | null }> {
    const direct = dto.role === 'dispatcher' && !!dto.email && !!dto.password;
    if (dto.role === 'dispatcher' && !dto.phone && !direct) {
      throw new ApiError('VALIDATION', 'a กอ.ปภ. account needs a phone number, or an email and a password');
    }
    if (dto.role === 'dispatcher' && !dto.phone && (!!dto.email !== !!dto.password)) {
      throw new ApiError('VALIDATION', 'give both the email and the password');
    }

    let authUserId: string | null = null;
    if (direct) {
      const created = await this.db.auth.admin.createUser({ email: dto.email!, password: dto.password!, email_confirm: true });
      if (created.error || !created.data.user) {
        const msg = created.error?.message ?? '';
        if (/already|registered|exists/i.test(msg)) throw new ApiError('EMAIL_TAKEN', 'this email already has an account');
        if (/password/i.test(msg)) throw new ApiError('VALIDATION', 'password is too weak');
        this.log.error(`createUser failed: ${msg}`);
        throw new ApiError('INTERNAL', 'could not create the account');
      }
      authUserId = created.data.user.id;
    }

    try {
      for (let attempt = 1; ; attempt++) {
        const code = direct ? null : newJoinCode();
        try {
          const res = await this.rpc<{ member: Member; join_expires_at: string | null }>('admin_add_member', {
            p_center_id: dto.center_id,
            p_team_id: dto.team_id || null,
            p_name: dto.name,
            p_phone: dto.phone ?? null,
            p_role: dto.role,
            p_code_hash: code ? hashJoinCode(code) : null,
            p_auth_user_id: authUserId,
            p_actor: by,
          });
          const row = await this.member(res.member.id);
          return { ...adminUser(row, direct ? dto.email : null), join_code: code, join_expires_at: res.join_expires_at ?? null };
        } catch (err) {
          if (!(err instanceof ApiError && err.code === 'CODE_COLLISION' && attempt < 3)) throw err;
        }
      }
    } catch (err) {
      // the login was made but the account was not: do not leave an orphan login behind
      if (authUserId) {
        const del = await this.db.auth.admin.deleteUser(authUserId);
        if (del.error) this.log.error(`orphan auth user ${authUserId} not removed: ${del.error.message}`);
      }
      throw err;
    }
  }

  /** PATCH /admin/users/:id — active on/off, or leader <-> member. Not your own account. */
  async update(id: string, dto: UpdateAdminUserDto, by: string): Promise<AdminUser> {
    const old = await this.member(id);
    this.notSelf(old, by);
    const m = await this.rpc<Member>('admin_set_member', {
      p_member_id: id,
      p_active: dto.active ?? null,
      p_role: dto.role ?? null,
      p_actor: by,
    });
    if (dto.active !== undefined && m.auth_user_id) {
      // best effort: the API already refuses inactive members (AuthGuard), the ban also stops sign-in
      const { error } = await this.db.auth.admin.updateUserById(m.auth_user_id, { ban_duration: m.active ? 'none' : BAN_FOREVER });
      if (error) this.log.error(`could not ${m.active ? 'unban' : 'ban'} auth user of member ${m.id}: ${error.message}`);
    }
    const row = await this.member(id);
    return adminUser(row, m.auth_user_id ? (await this.emails([m.auth_user_id])).get(m.auth_user_id) : null);
  }

  /** DELETE /admin/users/:id — only an account with no history; otherwise 409 HAS_HISTORY (deactivate instead). */
  async remove(id: string, by: string): Promise<{ ok: true }> {
    const old = await this.member(id);
    this.notSelf(old, by);
    const res = await this.rpc<{ auth_user_id: string | null }>('admin_delete_member', { p_member_id: id, p_actor: by });
    if (res.auth_user_id) {
      const del = await this.db.auth.admin.deleteUser(res.auth_user_id);
      if (del.error) this.log.error(`auth user ${res.auth_user_id} of deleted member ${id} not removed: ${del.error.message}`);
    }
    return { ok: true };
  }

  // ─── helpers ────────────────────────────────────────────

  private notSelf(m: Member, by: string) {
    if (m.auth_user_id && m.auth_user_id === by) throw new ApiError('SELF_CHANGE', 'you cannot change or delete your own account here');
  }

  private async member(id: string): Promise<Row> {
    const { data, error } = await this.db.from('members').select(SELECT).eq('id', id).maybeSingle<Row>();
    if (error) throw ApiError.fromDb(error);
    if (!data) throw new ApiError('NOT_FOUND', 'account not found');
    return data;
  }

  /** auth user id -> email, from Supabase Auth (the email is not in `members`). `only`: just these users. */
  private async emails(only?: string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const want = only ? new Set(only) : null;
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await this.db.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) {
        this.log.error(`listUsers failed: ${error.message}`);
        break;
      }
      for (const u of data.users) if (u.email && (!want || want.has(u.id))) out.set(u.id, u.email);
      if (data.users.length < 1000 || (want && out.size >= want.size)) break;
    }
    return out;
  }

  private async rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
    const { data, error } = await this.db.rpc(fn, args);
    if (error) throw ApiError.fromDb(error);
    return data as T;
  }
}
