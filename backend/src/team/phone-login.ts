/**
 * Units log in with a phone number (Film 20 Nov). Supabase Auth needs an email, so the dashboard turns the phone into
 * a fixed internal address: lib/geo-link.ts phoneToEmail on feat/demo-integration. Keep both in sync.
 */
export const PHONE_EMAIL_DOMAIN = 'phone.phaima.local';

export function phoneLoginEmail(phone: string): string {
  return `${phone.replace(/\D/g, '')}@${PHONE_EMAIL_DOMAIN}`;
}
