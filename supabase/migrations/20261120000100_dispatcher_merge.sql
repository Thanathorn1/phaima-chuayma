-- Film 20 Nov: the command centre (dispatcher) decides duplicate cases from /command ("อาจซ้ำ" tab).
-- confirm_merge / reject_merge / unmerge_case now accept a leader OR a dispatcher. Members still get 403.
-- Bodies are the live ones from the DB; only the role check changed (_leader → _leader_or_dispatcher).
-- Name note: 20261120000000 is used by Donnie's example branch (not merged), so this file is ...000100.

create or replace function _leader_or_dispatcher(p_member_id uuid) returns members
language plpgsql stable set search_path = public as $$
declare m members;
begin
  select * into m from members where id = p_member_id;
  if not found then raise exception 'NOT_FOUND: member not found'; end if;
  if not m.active then raise exception 'MEMBER_INACTIVE: this member has been deactivated'; end if;
  if m.role not in ('leader', 'dispatcher') then
    raise exception 'NOT_LEADER: only team leaders or the command centre can do this';
  end if;
  return m;
end $$;

create or replace function confirm_merge(p_suggestion_id uuid, p_member_id uuid) returns merge_suggestions
language plpgsql security definer set search_path = public as $$
declare m members; s merge_suggestions; a cases; b cases;
begin
  m := _leader_or_dispatcher(p_member_id);
  select * into s from merge_suggestions where id = p_suggestion_id for update;
  if not found then raise exception 'NOT_FOUND: suggestion not found'; end if;
  if s.status <> 'pending' then raise exception 'INVALID_STATE: suggestion already %', s.status; end if;

  select * into a from cases where id = s.case_a_id for update;
  select * into b from cases where id = s.case_b_id for update;
  if a.merged_into is not null or b.merged_into is not null then
    raise exception 'INVALID_STATE: one of the cases is already merged';
  end if;
  if a.status = 'done' or b.status = 'done' then
    raise exception 'INVALID_STATE: one of the cases is closed';
  end if;
  if b.status <> 'pending' then
    raise exception 'INVALID_STATE: the newer case is already being handled by a team';
  end if;

  update cases set merged_into = a.id, merged_at = now() where id = b.id;
  update merge_suggestions set status = 'merged', reviewed_by = m.id, reviewed_at = now()
   where id = s.id returning * into s;
  insert into audit_log (action, actor_id, case_id, details)
    values ('merge', m.id, a.id, jsonb_build_object('merged_case_id', b.id, 'suggestion_id', s.id));
  return s;
end $$;

create or replace function reject_merge(p_suggestion_id uuid, p_member_id uuid) returns merge_suggestions
language plpgsql security definer set search_path = public as $$
declare m members; s merge_suggestions;
begin
  m := _leader_or_dispatcher(p_member_id);
  update merge_suggestions set status = 'rejected', reviewed_by = m.id, reviewed_at = now()
   where id = p_suggestion_id and status = 'pending' returning * into s;
  if not found then
    if exists (select 1 from merge_suggestions where id = p_suggestion_id) then
      raise exception 'INVALID_STATE: suggestion already reviewed';
    end if;
    raise exception 'NOT_FOUND: suggestion not found';
  end if;
  insert into audit_log (action, actor_id, case_id, details)
    values ('merge_reject', m.id, s.case_a_id, jsonb_build_object('other_case_id', s.case_b_id, 'suggestion_id', s.id));
  return s;
end $$;

create or replace function unmerge_case(p_case_id uuid, p_member_id uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases; v_into uuid;
begin
  m := _leader_or_dispatcher(p_member_id);
  select merged_into into v_into from cases where id = p_case_id for update;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  if v_into is null then raise exception 'INVALID_STATE: case is not merged'; end if;
  update cases set merged_into = null, merged_at = null where id = p_case_id returning * into c;
  update merge_suggestions set status = 'unmerged', reviewed_by = m.id, reviewed_at = now()
   where case_b_id = p_case_id and case_a_id = v_into and status = 'merged';
  insert into audit_log (action, actor_id, case_id, details)
    values ('unmerge', m.id, p_case_id, jsonb_build_object('was_merged_into', v_into));
  return c;
end $$;

revoke execute on function _leader_or_dispatcher(uuid) from public, anon, authenticated;
