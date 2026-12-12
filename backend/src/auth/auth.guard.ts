import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type { Member } from '../types.js';

export type AuthedRequest = Request & { member: Member };

/**
 * Staff sign in with Supabase Auth (email/password) on the dashboard and send
 * `Authorization: Bearer <access_token>`. The token is verified by Supabase,
 * then mapped to a row in `members` via auth_user_id.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly supabase: SupabaseService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new ApiError('UNAUTHORIZED', 'missing bearer token');

    const { data, error } = await this.supabase.admin.auth.getUser(token);
    if (error || !data.user) throw new ApiError('UNAUTHORIZED', 'invalid or expired token');

    const { data: member, error: dbError } = await this.supabase.admin
      .from('members')
      .select('*, team:teams(command_center_id)')
      .eq('auth_user_id', data.user.id)
      .maybeSingle<Member & { team: { command_center_id: string | null } | null }>();
    if (dbError) throw ApiError.fromDb(dbError);
    if (!member) throw new ApiError('NOT_STAFF', 'this account is not linked to a rescue team member');
    if (member.active === false) throw new ApiError('MEMBER_INACTIVE', 'this member has been deactivated by the team leader');

    // a กอ.ปภ. account carries its own centre; a unit member gets the centre of its unit
    req.member = { ...member, command_center_id: member.command_center_id ?? member.team?.command_center_id ?? null };
    return true;
  }
}
