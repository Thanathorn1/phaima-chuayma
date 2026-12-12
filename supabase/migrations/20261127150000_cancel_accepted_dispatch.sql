-- The centre can cancel a job the unit already accepted or is driving to (Film, 27 Nov 2026), not only one that is
-- not answered yet: e.g. the unit is stuck before it arrives and another unit should go. Once the unit is on scene or
-- transporting, the problem / reassign flow is used instead. Also checks the job is in the operator's own centre.
-- An accepted job had put the unit on the case (case_units): that row is closed, and if the unit was the lead,
-- the earliest other unit still on the case becomes the lead. The unit's page drops the job, its mission link shows
-- the job as ended and its GPS stops (report_location / mission_report_location refuse a cancelled job).
create or replace function cancel_dispatch(p_operator_id uuid, p_dispatch_id uuid, p_reason text) returns case_dispatches
language plpgsql security definer set search_path = public as $$
declare o members; d case_dispatches; t teams; v_was_lead boolean; v_was text;
begin
  o := _operator(p_operator_id);
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  select * into t from teams where id = d.team_id;
  if t.command_center_id is distinct from o.command_center_id then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.status not in ('requested', 'offered', 'accepted', 'en_route') then
    raise exception 'INVALID_STATE: the unit is already on scene or done (%), use "ย้ายหน่วยอื่นมาทำแทน" instead', d.status;
  end if;
  v_was := d.status::text;
  update case_dispatches set status = 'cancelled', decline_reason = nullif(trim(coalesce(p_reason, '')), ''), updated_at = now()
   where id = d.id returning * into d;
  select exists (select 1 from case_units where case_id = d.case_id and team_id = d.team_id and completed_at is null and role = 'lead')
    into v_was_lead;
  update case_units set completed_at = now() where case_id = d.case_id and team_id = d.team_id and completed_at is null;
  if v_was_lead then
    update case_units set role = 'lead'
     where id = (select id from case_units where case_id = d.case_id and completed_at is null order by assigned_at limit 1);
  end if;
  -- the case pointed at this unit as its lead: hand it to the new lead, or none (the case then waits for a unit)
  update cases set lead_team_id = (select team_id from case_units where case_id = d.case_id and completed_at is null and role = 'lead' limit 1)
   where id = d.case_id and lead_team_id = d.team_id;
  perform _sync_case_status(d.case_id);
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_cancel', o.id, d.case_id, jsonb_build_object('dispatch_id', d.id, 'was', v_was, 'reason', d.decline_reason));
  return d;
end $$;
