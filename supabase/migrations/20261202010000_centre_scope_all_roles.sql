-- 2 Dec 2026: unit leaders and crew read only what they need (security review 2 Dec, findings 1, 2, 4, 10).
--
-- Before: 20261129000000 limited only the กอ.ปภ. (dispatcher). Any leader / crew of any centre could read every centre's
-- cases with the reporter's phone, LINE id, raw message and exact location, plus media rows, chat and member phones,
-- straight from Supabase with the public key.
--
-- Now a signed-in staff account sees a case when ONE of these is true:
--   a. the case belongs to the account's own centre (members.command_center_id, or the centre of the account's unit)
--   b. the account's unit is on the case (case_units) or was sent / offered the job (case_dispatches)
--   c. leaders and crew only: the case is asking for backup right now (needs_backup, accepted / in_progress), so units of
--      other centres can still find it and join (the reason leaders kept "all cases" before)
-- An account with no centre and no unit on a case sees no case (fail closed).
-- members: your own row, your own unit, or your own centre (no more phone numbers of other centres).
-- Merge / screening actions now also check the case is in the caller's centre (finding 4).
-- The backend uses the service role, which skips RLS; it applies the same rule in code (backend/src/common/case-scope.ts).

create or replace function _my_center() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(m.command_center_id, t.command_center_id)
    from members m left join teams t on t.id = m.team_id
   where m.auth_user_id = auth.uid() and m.active
   limit 1
$$;

create or replace function _my_team() returns uuid
language sql stable security definer set search_path = public as $$
  select m.team_id from members m where m.auth_user_id = auth.uid() and m.active limit 1
$$;

create or replace function _my_role() returns text
language sql stable security definer set search_path = public as $$
  select m.role::text from members m where m.auth_user_id = auth.uid() and m.active limit 1
$$;

create or replace function _case_visible(p_case uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from cases c
     where c.id = p_case
       and _my_role() is not null
       and (
         (c.command_center_id is not null and c.command_center_id = _my_center())
         or exists (select 1 from case_units u where u.case_id = c.id and u.team_id = _my_team())
         or exists (select 1 from case_dispatches d where d.case_id = c.id and d.team_id = _my_team())
         or (_my_role() <> 'dispatcher' and c.needs_backup and c.status in ('accepted', 'in_progress'))
       ))
$$;

revoke all on function _my_center(), _my_team(), _my_role(), _case_visible(uuid) from public, anon;
grant execute on function _my_center(), _my_team(), _my_role(), _case_visible(uuid) to authenticated;

drop policy if exists staff_read on cases;
create policy staff_read on cases for select to authenticated using (is_staff() and _case_visible(id));
-- the case-child tables already use _case_visible(case_id) (20261129000000), so they follow the new rule as they are

drop policy if exists staff_read on members;
create policy staff_read on members for select to authenticated using (
  is_staff() and (
    auth_user_id = auth.uid()
    or team_id = _my_team()
    or (_my_center() is not null
        and coalesce(command_center_id, (select t.command_center_id from teams t where t.id = members.team_id)) = _my_center())));

-- ─── actions: the case must be in the caller's centre ────────────────────────────────────────────────────────
-- 404 (same as a missing case) so ids of other centres are not confirmed.
create or replace function _assert_case_in_my_center(m members, p_case uuid) returns void
language plpgsql stable set search_path = public as $$
declare v_mine uuid; v_case uuid; v_found boolean;
begin
  v_mine := coalesce(m.command_center_id, (select t.command_center_id from teams t where t.id = m.team_id));
  select true, c.command_center_id into v_found, v_case from cases c where c.id = p_case;
  if v_found is null or v_mine is null or v_case is distinct from v_mine then
    raise exception 'NOT_FOUND: case not found';
  end if;
end $$;
revoke all on function _assert_case_in_my_center(members, uuid) from public, anon, authenticated;

create or replace function reject_merge(p_suggestion_id uuid, p_member_id uuid) returns merge_suggestions
language plpgsql security definer set search_path = public as $$
declare m members; s merge_suggestions;
begin
  m := _leader_or_dispatcher(p_member_id);
  select * into s from merge_suggestions where id = p_suggestion_id;
  if not found then raise exception 'NOT_FOUND: suggestion not found'; end if;
  perform _assert_case_in_my_center(m, s.case_a_id);
  update merge_suggestions set status = 'rejected', reviewed_by = m.id, reviewed_at = now()
   where id = p_suggestion_id and status = 'pending' returning * into s;
  if not found then raise exception 'INVALID_STATE: suggestion already reviewed'; end if;
  insert into audit_log (action, actor_id, case_id, details)
    values ('merge_reject', m.id, s.case_a_id, jsonb_build_object('other_case_id', s.case_b_id, 'suggestion_id', s.id));
  return s;
end $$;

create or replace function clear_screening(p_case_id uuid, p_member_id uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases;
begin
  m := _leader(p_member_id);
  perform _assert_case_in_my_center(m, p_case_id);
  update cases set screening_status = 'cleared'
   where id = p_case_id and screening_status = 'pending' returning * into c;
  if not found then raise exception 'INVALID_STATE: case is not waiting for review'; end if;
  insert into audit_log (action, actor_id, case_id) values ('screen_clear', m.id, c.id);
  return c;
end $$;

-- confirm_merge and unmerge_case: redefined with the same check (bodies from 20261202000000)
create or replace function confirm_merge(p_suggestion_id uuid, p_member_id uuid) returns merge_suggestions
language plpgsql security definer set search_path = public as $$
declare m members; s merge_suggestions;
begin
  m := _leader_or_dispatcher(p_member_id);
  select * into s from merge_suggestions where id = p_suggestion_id;
  if not found then raise exception 'NOT_FOUND: suggestion not found'; end if;
  perform _assert_case_in_my_center(m, s.case_a_id);
  return _apply_merge(p_suggestion_id, m.id, false);
end $$;

create or replace function unmerge_case(p_case_id uuid, p_member_id uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases; v_into uuid;
begin
  m := _leader_or_dispatcher(p_member_id);
  perform _assert_case_in_my_center(m, p_case_id);
  select merged_into into v_into from cases where id = p_case_id for update;
  if v_into is null then raise exception 'INVALID_STATE: case is not merged'; end if;
  update cases set merged_into = null, merged_at = null where id = p_case_id returning * into c;
  perform _merge_fold(v_into);
  update merge_suggestions set status = 'unmerged', reviewed_by = m.id, reviewed_at = now()
   where case_b_id = p_case_id and case_a_id = v_into and status = 'merged';
  insert into audit_log (action, actor_id, case_id, details)
    values ('unmerge', m.id, p_case_id, jsonb_build_object('was_merged_into', v_into));
  return c;
end $$;

revoke all on function reject_merge(uuid, uuid), clear_screening(uuid, uuid), confirm_merge(uuid, uuid), unmerge_case(uuid, uuid)
  from public, anon, authenticated;
grant execute on function reject_merge(uuid, uuid), clear_screening(uuid, uuid), confirm_merge(uuid, uuid), unmerge_case(uuid, uuid)
  to service_role;

-- ─── intake flood guard (finding 8) ──────────────────────────────────────────────────────────────────────────
-- How many cases this LINE user / phone opened in the last hour. The API refuses new ones above a limit (cases.service.ts),
-- before the AI is called, so a flood can not fill the queue or the AI bill.
create or replace function recent_cases_by_reporter(p_line_uid text, p_contact text) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from cases
   where created_at > now() - interval '1 hour'
     and ((p_line_uid is not null and reporter_line_uid = p_line_uid)
          or (coalesce(p_contact, '') <> '' and reporter_contact = p_contact))
$$;
revoke all on function recent_cases_by_reporter(text, text) from public, anon, authenticated;
grant execute on function recent_cases_by_reporter(text, text) to service_role;
