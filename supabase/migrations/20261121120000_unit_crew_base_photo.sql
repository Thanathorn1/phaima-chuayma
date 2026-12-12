-- Film 21 Nov evening: two things the unit leader does on /unit so the กอ.ปภ. can monitor them.
--   1. A photo of the unit's base (standby point). The file lives in the private case-media bucket under
--      team-<team id>/…; the API hands out a short-lived signed link (the กอ.ปภ. unit panel shows it).
--   2. People + equipment for a job that was accepted without them (a self-picked job, or changed before leaving):
--      set_dispatch_crew(). Only while the job is 'accepted' (before "ออกเดินทาง"). Same capacity rules as
--      accepting, not counting what this job already holds, so "เหลือ x/y" on the centre's screen stays right.

alter table teams add column if not exists base_photo_path text;
alter table teams add column if not exists base_photo_at timestamptz;

create or replace function set_dispatch_crew(p_leader_id uuid, p_dispatch_id uuid, p_people integer, p_equipment jsonb)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare l members; d case_dispatches; t teams; v_eq jsonb; v_out integer; v_left jsonb; v_short text;
begin
  l := _leader(p_leader_id);
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.team_id <> l.team_id then raise exception 'NOT_YOUR_TEAM: this job was given to another unit'; end if;
  if d.status <> 'accepted' then raise exception 'INVALID_STATE: people and equipment can change only before leaving (dispatch is %)', d.status; end if;
  if p_people is null or p_people < 1 or p_people > 500 then raise exception 'VALIDATION: people must be 1-500'; end if;
  select * into t from teams where id = d.team_id;
  v_eq := _clean_equipment(p_equipment);

  -- people: what the other open jobs of this unit hold, not this one
  if t.people_total is not null then
    select coalesce(sum(people), 0) into v_out from case_dispatches
     where team_id = t.id and id <> d.id and status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem');
    if p_people > t.people_total - v_out then
      raise exception 'NOT_ENOUGH_LEFT: only % of % people are left in this unit', greatest(t.people_total - v_out, 0), t.people_total;
    end if;
  end if;

  -- equipment: what is left plus what this job already holds
  v_left := _equipment_left(t.id);
  if jsonb_array_length(v_left) > 0 then
    select string_agg(_item_th(x.value->>'item') || ' เหลือ ' ||
                      (coalesce((l2.value->>'left')::int, 0) + coalesce(mine.qty, 0)), ', ') into v_short
      from jsonb_array_elements(v_eq) x
      left join jsonb_array_elements(v_left) l2 on l2.value->>'item' = x.value->>'item'
      left join lateral (select sum((e.value->>'qty')::int) as qty from jsonb_array_elements(d.equipment) e
                          where e.value->>'item' = x.value->>'item') mine on true
     where (x.value->>'qty')::int > coalesce((l2.value->>'left')::int, 0) + coalesce(mine.qty, 0);
    if v_short is not null then raise exception 'NOT_ENOUGH_LEFT: %', v_short; end if;
  end if;

  update case_dispatches set people = p_people, equipment = v_eq, updated_at = now()
   where id = d.id returning * into d;
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_crew', l.id, d.case_id,
            jsonb_build_object('dispatch_id', d.id, 'team_id', d.team_id, 'people', d.people, 'equipment', d.equipment));
  return jsonb_build_object('dispatch', to_jsonb(d), 'label', _job_label(d.people, d.equipment), 'capacity', _capacity(d.team_id));
end $$;

revoke execute on function set_dispatch_crew(uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function set_dispatch_crew(uuid, uuid, integer, jsonb) to service_role;
