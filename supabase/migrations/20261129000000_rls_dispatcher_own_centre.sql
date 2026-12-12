-- 29 Nov 2026: a กอ.ปภ. account reads only its own centre's data, in the database itself.
-- Until now every table policy was `is_staff()`, so a dispatcher of one centre could read every centre's cases, jobs, photos and
-- member phone numbers straight from Supabase with the public key, around the API (FRONTEND_GUIDE 8e filters only inside the API).
-- Leaders and crew keep today's access (they see all cases for backup / joining, AGENTS.md: "team leader (all cases)").
-- The backend uses the service role, which skips RLS, so the API is not affected.

-- true when the signed-in staff account may see data of this centre: any leader / crew, or a dispatcher of that centre
create or replace function _center_visible(p_center uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from members m
     where m.auth_user_id = auth.uid() and m.active
       and (m.role <> 'dispatcher' or (p_center is not null and m.command_center_id = p_center)))
$$;

create or replace function _case_visible(p_case uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from cases c where c.id = p_case and _center_visible(c.command_center_id))
$$;

create or replace function _team_visible(p_team uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from teams t where t.id = p_team and _center_visible(t.command_center_id))
$$;

revoke all on function _center_visible(uuid), _case_visible(uuid), _team_visible(uuid) from public, anon;
grant execute on function _center_visible(uuid), _case_visible(uuid), _team_visible(uuid) to authenticated;

-- tables that belong to a case
drop policy if exists staff_read on cases;
create policy staff_read on cases for select to authenticated using (is_staff() and _center_visible(command_center_id));
drop policy if exists staff_read on case_dispatches;
create policy staff_read on case_dispatches for select to authenticated using (is_staff() and _case_visible(case_id));
drop policy if exists staff_read on case_media;
create policy staff_read on case_media for select to authenticated using (is_staff() and _case_visible(case_id));
drop policy if exists staff_read on case_updates;
create policy staff_read on case_updates for select to authenticated using (is_staff() and _case_visible(case_id));
drop policy if exists staff_read on case_units;
create policy staff_read on case_units for select to authenticated using (is_staff() and _case_visible(case_id));
drop policy if exists staff_read on case_assignments;
create policy staff_read on case_assignments for select to authenticated using (is_staff() and _case_visible(case_id));
drop policy if exists staff_read on backup_requests;
create policy staff_read on backup_requests for select to authenticated using (is_staff() and _case_visible(case_id));
drop policy if exists staff_read on merge_suggestions;
create policy staff_read on merge_suggestions for select to authenticated using (is_staff() and _case_visible(case_a_id));

-- units and people
drop policy if exists staff_read on teams;
create policy staff_read on teams for select to authenticated using (is_staff() and _center_visible(command_center_id));
drop policy if exists staff_read on team_equipment;
create policy staff_read on team_equipment for select to authenticated using (is_staff() and _team_visible(team_id));
drop policy if exists staff_read on team_positions;
create policy staff_read on team_positions for select to authenticated using (is_staff() and _team_visible(team_id));
-- members: your own row always (the app reads it to know who you are); others by the centre of the member or of their unit
drop policy if exists staff_read on members;
create policy staff_read on members for select to authenticated using (
  is_staff() and (
    auth_user_id = auth.uid()
    or _center_visible(coalesce(command_center_id, (select t.command_center_id from teams t where t.id = members.team_id)))));
