-- Review fixes from the Supabase security advisor (16 Nov 2026, Film + Claude). Owner: อั้ม (02).
-- No table, column or API change. Safe to run more than once.

-- 1. is_staff() is SECURITY DEFINER and anon could call it via /rest/v1/rpc/is_staff.
--    RLS policies run it as the signed-in user, so only `authenticated` needs it.
revoke execute on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated, service_role;

-- 2. Trigger function without a fixed search_path (lint 0011).
alter function public.touch_updated_at() set search_path = public;
