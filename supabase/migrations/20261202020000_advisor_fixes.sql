-- 2 Dec 2026: Supabase security advisor after the centre-scope migration.
-- rls_auto_enable() is an event-trigger function (it runs as its owner on CREATE TABLE); nobody needs to call it over the API.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
-- label helpers: pin search_path so a role can not shadow the functions they call
alter function public._item_th(text) set search_path = public;
alter function public._job_label(integer, jsonb) set search_path = public;
alter function public._outcome_th(text) set search_path = public;
-- Left as they are on purpose:
--   mission_report_location (anon): the unit's mission link has no login; it checks a hashed 64-hex token and the job state.
--   _case_visible / _my_center / _my_team / _my_role / _center_visible / _team_visible / _own_center / is_staff
--   (authenticated): the RLS policies call them as the signed-in user; they only answer about the caller.
