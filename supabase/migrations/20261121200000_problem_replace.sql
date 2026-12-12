-- DX 21 Nov: a unit reports "ขัดข้อง" → the กอ.ปภ. sends another unit to take over (POST /cases/:id/dispatch on the
-- problem case) → the stuck unit is told who took over and ends its job with "จบงาน" (handed_over), then waits for
-- new jobs as usual.
--
-- case_dispatches.replaced_by_dispatch_id: the job of the unit sent to take over. It counts only while that job is live
-- (not declined / cancelled); if the replacement says no, the problem shows again and the centre can send someone else.

alter table case_dispatches
  add column if not exists replaced_by_dispatch_id uuid references case_dispatches(id) on delete set null,
  add column if not exists replaced_at timestamptz;

-- the live replacement of a job, or null
create or replace function _live_replacement(p_dispatch_id uuid) returns case_dispatches
language sql stable set search_path = public as $$
  select r.* from case_dispatches p join case_dispatches r on r.id = p.replaced_by_dispatch_id
   where p.id = p_dispatch_id and r.status not in ('declined', 'cancelled');
$$;

-- the case status follows its jobs; a problem job that another unit took over no longer describes the case
create or replace function _sync_case_status(p_case_id uuid) returns cases
language plpgsql set search_path = public as $$
declare c cases; v_d case_dispatches; v_new case_status;
begin
  select * into c from cases where id = p_case_id for update;
  if c.status = 'done' then return c; end if;
  select * into v_d from case_dispatches x
   where x.case_id = c.id and x.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem')
     and not (x.status = 'problem' and (_live_replacement(x.id)).id is not null)
   order by (x.team_id = c.lead_team_id) desc nulls last,
            case x.status when 'transporting' then 1 when 'on_scene' then 2 when 'problem' then 3 else 4 end,
            x.accepted_at
   limit 1;
  if found then
    v_new := case v_d.status when 'on_scene' then 'on_scene' when 'transporting' then 'transporting'
                             when 'problem' then 'problem' else 'accepted' end;
  elsif exists (select 1 from case_dispatches where case_id = c.id and status = 'offered') then
    v_new := 'dispatched';
  elsif c.lead_team_id is null then
    v_new := 'pending';
  else
    v_new := c.status;   -- old paths (backup / join without a job row) keep their status
  end if;
  if v_new is distinct from c.status then
    update cases set status = v_new where id = c.id returning * into c;
  end if;
  return c;
end $$;

-- dispatching a case that has a problem job = sending a unit to take over from it
create or replace function dispatch_case(p_operator_id uuid, p_case_id uuid, p_team_id uuid, p_note text) returns case_dispatches
language plpgsql security definer set search_path = public as $$
declare o members; c cases; t teams; d case_dispatches; v_replaced uuid[];
begin
  o := _operator(p_operator_id);
  c := _open_case_for_dispatch(p_case_id);
  if c.command_center_id is distinct from o.command_center_id then raise exception 'NOT_FOUND: case not found'; end if;
  select * into t from teams where id = p_team_id;
  if not found or t.command_center_id is distinct from o.command_center_id then raise exception 'NOT_FOUND: unit not found'; end if;
  if t.kind = 'command' then raise exception 'VALIDATION: cannot assign a case to the command centre'; end if;
  if t.status = 'offline' then raise exception 'TEAM_OFFLINE: this unit has withdrawn (offline)'; end if;
  if exists (select 1 from case_units where case_id = c.id and team_id = t.id and completed_at is null) then
    raise exception 'ALREADY_JOINED: this unit is already working on the case';
  end if;
  begin
    insert into case_dispatches (case_id, team_id, status, dispatched_by, note, respond_by)
      values (c.id, t.id, 'offered', o.id, nullif(trim(coalesce(p_note, '')), ''), now() + interval '3 minutes')
      returning * into d;
  exception when unique_violation then
    raise exception 'ALREADY_DISPATCHED: this unit already has an open job on this case';
  end;
  with upd as (
    update case_dispatches p
       set replaced_by_dispatch_id = d.id, replaced_at = now(), updated_at = now()
     where p.case_id = c.id and p.status = 'problem' and p.team_id <> t.id and (_live_replacement(p.id)).id is null
    returning p.id
  )
  select array_agg(id) into v_replaced from upd;
  perform _sync_case_status(c.id);
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch', o.id, c.id, jsonb_build_object('dispatch_id', d.id, 'team_id', t.id, 'replaces', to_jsonb(v_replaced)));
  return d;
end $$;

-- R6 close a job. Added: a job another unit took over never closes the case (the replacement may still be on its
-- way), and the replacement becomes the lead unit so the case outcome comes from the unit that finished the work.
create or replace function complete_dispatch(p_leader_id uuid, p_dispatch_id uuid, p_outcome text, p_destination_id uuid,
                                             p_destination text, p_destination_lat double precision,
                                             p_destination_lng double precision, p_people_helped integer, p_note text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare l members; d case_dispatches; c cases; v_main case_dispatches; v_dest destinations; v_closed boolean := false;
        v_name text; v_lat double precision; v_lng double precision; v_repl case_dispatches;
begin
  l := _leader(p_leader_id);
  if p_outcome is null or p_outcome not in ('rescued', 'hospital', 'supplies', 'evacuated', 'handed_over', 'not_found', 'false_report', 'other') then
    raise exception 'VALIDATION: outcome must be rescued, hospital, supplies, evacuated, handed_over, not_found, false_report or other';
  end if;
  if p_destination_id is not null then
    select * into v_dest from destinations where id = p_destination_id;
    if not found then raise exception 'NOT_FOUND: destination not found'; end if;
    if v_dest.status <> 'open' then
      raise exception 'VALIDATION: % is % now%', v_dest.name, case v_dest.status when 'full' then 'เต็ม' else 'ปิด' end,
                      coalesce(' (' || v_dest.status_note || ')', '');
    end if;
    v_name := v_dest.name; v_lat := v_dest.lat; v_lng := v_dest.lng;
  else
    v_name := nullif(trim(coalesce(p_destination, '')), ''); v_lat := p_destination_lat; v_lng := p_destination_lng;
  end if;
  if p_outcome in ('hospital', 'evacuated', 'handed_over') and v_name is null then
    raise exception 'VALIDATION: destination is required for this outcome (which hospital / shelter / unit)';
  end if;

  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.team_id <> l.team_id then raise exception 'NOT_YOUR_TEAM: this job belongs to another unit'; end if;
  if d.status not in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem') then
    raise exception 'INVALID_STATE: dispatch is %', d.status;
  end if;
  select * into c from cases where id = d.case_id for update;
  v_repl := _live_replacement(d.id);

  update case_dispatches
     set status = 'completed', outcome = p_outcome, destination = left(v_name, 200), destination_id = p_destination_id,
         destination_lat = v_lat, destination_lng = v_lng, people_helped = p_people_helped,
         status_note = nullif(trim(coalesce(p_note, '')), ''), completed_at = now(), updated_at = now()
   where id = d.id returning * into d;
  update case_units set completed_at = now() where case_id = d.case_id and team_id = d.team_id and completed_at is null;
  update teams set status = 'available'
   where id = d.team_id and status = 'busy'
     and not exists (select 1 from case_dispatches x where x.team_id = d.team_id
                      and x.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem'));
  insert into case_updates (case_id, member_id, team_id, note)
    values (d.case_id, l.id, l.team_id,
            left('[จบงาน] ' || _outcome_th(p_outcome) || coalesce(' → ' || d.destination, '') || coalesce(' · ' || d.status_note, ''), 2000));

  if v_repl.id is not null then
    if c.lead_team_id is not distinct from d.team_id then
      -- one lead per case (case_units_one_lead): step down first, then the replacement leads (now, or when it accepts)
      update case_units set role = 'support' where case_id = d.case_id and team_id = d.team_id;
      update cases set lead_team_id = v_repl.team_id where id = d.case_id;
      update case_units set role = 'lead' where case_id = d.case_id and team_id = v_repl.team_id;
    end if;
    c := _sync_case_status(d.case_id);
  elsif not exists (select 1 from case_units where case_id = d.case_id and completed_at is null) then
    select * into v_main from case_dispatches
     where case_id = d.case_id and status = 'completed' and team_id = c.lead_team_id
     order by completed_at desc limit 1;
    if not found then v_main := d; end if;
    update cases
       set status = 'done', closed_at = now(), outcome = v_main.outcome, destination = v_main.destination,
           destination_id = v_main.destination_id, destination_lat = v_main.destination_lat, destination_lng = v_main.destination_lng,
           people_helped = (select sum(people_helped) from case_dispatches where case_id = d.case_id and status = 'completed')
     where id = d.case_id returning * into c;
    update case_dispatches set status = 'cancelled', updated_at = now()
     where case_id = d.case_id and status in ('requested', 'offered');
    v_closed := true;
  else
    c := _sync_case_status(d.case_id);
  end if;
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_complete', l.id, d.case_id, jsonb_build_object('dispatch_id', d.id, 'outcome', p_outcome,
            'destination', d.destination, 'case_closed', v_closed, 'replaced_by', v_repl.id));
  return jsonb_build_object('dispatch', to_jsonb(d), 'case', to_jsonb(c), 'case_closed', v_closed);
end $$;

-- backend (service role) only, like the other helpers
revoke execute on function _live_replacement(uuid) from public, anon, authenticated;
grant execute on function _live_replacement(uuid) to service_role;
