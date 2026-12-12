import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import { SupabaseService } from '../supabase/supabase.service.js';

export type AdminRequest = Request & { adminUserId: string };

/**
 * Super admin = the dev team only. The check is on the server, on every request: a valid Supabase token whose user has a
 * row in `super_admins` (service role only, no policy). A กอ.ปภ. dispatcher, a leader or a member gets 403 NOT_SUPER_ADMIN
 * even though they are staff. Give the right with `npm run make-super-admin`.
 */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(private readonly supabase: SupabaseService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AdminRequest>();
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new ApiError('UNAUTHORIZED', 'missing bearer token');

    const { data, error } = await this.supabase.admin.auth.getUser(token);
    if (error || !data.user) throw new ApiError('UNAUTHORIZED', 'invalid or expired token');

    const { data: row, error: dbError } = await this.supabase.admin
      .from('super_admins')
      .select('auth_user_id')
      .eq('auth_user_id', data.user.id)
      .maybeSingle<{ auth_user_id: string }>();
    if (dbError) throw ApiError.fromDb(dbError);
    if (!row) throw new ApiError('NOT_SUPER_ADMIN', 'this page is for the dev team only');

    req.adminUserId = data.user.id;
    return true;
  }
}
