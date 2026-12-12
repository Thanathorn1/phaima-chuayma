-- Fix: three functions from 20261119040000 were not updated when 'transporting' was added (20261119050000).
--  _equipment_left: equipment came back as "left" while the unit was transporting (reported by Donnie)
--  close_case:      a transporting job stayed open forever (people + equipment never returned, team stayed busy)
--  withdraw_team:   a transporting job did not count as an active job
-- Only change: add 'transporting' to each active-status list. Bodies are the live ones from the DB.

create or replace function _equipment_left(p_team_id uuid) returns jsonb
language sql stable set search_path = public as $$
  with total as (select item, qty from team_equipment where team_id = p_team_id),
  used as (
    select e.value->>'item' as item, sum((e.value->>'qty')::int) as qty
      from case_dispatches d, jsonb_array_elements(d.equipment) e
     where d.team_id = p_team_id and d.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem')
     group by 1)
  select coalesce(jsonb_agg(jsonb_build_object(
           'item', coalesce(t.item, u.item), 'total', coalesce(t.qty, 0), 'in_use', coalesce(u.qty, 0),
           'left', coalesce(t.qty, 0) - coalesce(u.qty, 0)) order by coalesce(t.item, u.item)), '[]')
    from total t full join used u on u.item = t.item
$$;

create or replace function close_case(p_case_id uuid, p_member_id uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases;
begin
  m := _leader(p_member_id);
  select * into c from cases where id = p_case_id for update;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  if c.lead_team_id is distinct from m.team_id then
    raise exception 'NOT_LEAD_TEAM: only the lead team leader can close the case';
  end if;
  if c.status = 'done' then raise exception 'INVALID_STATE: case is already closed'; end if;
  if c.status = 'pending' then raise exception 'INVALID_STATE: case has not been accepted'; end if;
  update cases set status = 'done', closed_at = now() where id = p_case_id returning * into c;
  update case_units set completed_at = now() where case_id = p_case_id and completed_at is null;
  update case_dispatches set status = 'completed', completed_at = now(), updated_at = now()
   where case_id = p_case_id and status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem');
  update case_dispatches set status = 'cancelled', updated_at = now()
   where case_id = p_case_id and status in ('requested', 'offered');
  update teams t set status = 'available'
   where t.status = 'busy' and t.id in (select team_id from case_units where case_id = p_case_id)
     and not exists (select 1 from case_dispatches d where d.team_id = t.id
                      and d.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem'));
  insert into audit_log (action, actor_id, case_id) values ('close', m.id, c.id);
  return c;
end $$;

create or replace function withdraw_team(p_leader_id uuid) returns teams
language plpgsql security definer set search_path = public as $$
declare l members; t teams;
begin
  l := _leader(p_leader_id);
  if exists (select 1 from case_dispatches where team_id = l.team_id
              and status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem'))
     or exists (select 1 from case_units u join cases c on c.id = u.case_id
                 where u.team_id = l.team_id and u.completed_at is null and c.status <> 'done') then
    raise exception 'HAS_ACTIVE_JOB: finish or hand over your current case before withdrawing';
  end if;
  update teams set status = 'offline' where id = l.team_id returning * into t;
  update case_dispatches set status = 'declined', decline_reason = 'หน่วยถอนตัว', updated_at = now()
   where team_id = l.team_id and status in ('requested', 'offered');
  insert into audit_log (action, actor_id, details) values ('team_withdraw', l.id, jsonb_build_object('team_id', t.id));
  return t;
end $$;
