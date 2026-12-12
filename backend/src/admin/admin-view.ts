import type { Member } from '../types.js';

/** Same as PHONE_EMAIL_DOMAIN in team/phone-login.ts. Kept here so this file has no runtime import (the tests run it as .ts); a test checks they match. */
export const PHONE_LOGIN_DOMAIN = 'phone.phaima.local';

/** The three staff groups the admin page shows. Reporters (LINE / web) have no account. */
export type AdminRole = 'dispatcher' | 'leader' | 'member';

/** What the admin page shows for one account (FRONTEND_GUIDE 8e, lib/admin.ts AdminUser). Never auth_user_id. */
export interface AdminUser {
  id: string;
  name: string;
  role: AdminRole;
  /** what the person signs in with: the phone (for a phone login) or the email; null = no login yet (join code not used) */
  login: string | null;
  phone: string | null;
  /** unit name for leader / member; null for a กอ.ปภ. account */
  org: string | null;
  center_id: string | null;
  active: boolean;
  created_at: string | null;
}

/** Phone logins are stored as `<digits>@phone.phaima.local`: show the number, not the internal address. */
export function loginShown(email: string | null | undefined): string | null {
  if (!email) return null;
  const at = email.lastIndexOf('@');
  if (at > 0 && email.slice(at + 1).toLowerCase() === PHONE_LOGIN_DOMAIN) return email.slice(0, at);
  return email;
}

type Row = Pick<Member, 'id' | 'name' | 'role' | 'phone' | 'active' | 'created_at' | 'command_center_id'> & {
  team?: { name: string; kind?: string | null; command_center_id: string | null } | null;
};

export function adminUser(m: Row, email: string | null | undefined): AdminUser {
  const dispatcher = m.role === 'dispatcher';
  return {
    id: m.id,
    name: m.name,
    role: m.role as AdminRole,
    login: loginShown(email),
    phone: m.phone ?? null,
    org: dispatcher ? null : (m.team?.name ?? null),
    center_id: m.command_center_id ?? m.team?.command_center_id ?? null,
    active: m.active,
    created_at: m.created_at ?? null,
  };
}
