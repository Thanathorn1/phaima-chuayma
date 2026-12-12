-- Command centre dispatch (interview 19 Nov, team decision: option B, 2 levels กอ.ปภ. → หน่วย).
-- • กอ.ปภ. (role operator) registers units, sees every unit on the map and assigns a case to a unit.
-- • The unit confirms with how many people and which equipment it takes; the centre sees it at once.
-- • The unit reports en route / on scene / problem, then finishes with an outcome and where people went.
-- • A unit may still ask for a case itself; the centre approves. While dispatch_settings.self_accept_allowed is
--   true (default, until the dashboard has the dispatch screens) the old "accept" and requests go through at once.
-- • Readable case codes: จังหวัด · จุดสังเกต · อำเภอ · ตำบล · 017
-- Every write is a function the backend calls with the service role; every change goes to audit_log.

-- ─── units ────────────────────────────────────────────────
alter table teams add column kind text not null default 'rescue'
  check (kind in ('command', 'rescue', 'medical', 'usar', 'fire', 'boat', 'other'));

create table team_equipment (
  team_id    uuid not null references teams(id) on delete cascade,
  item       text not null check (item ~ '^[a-z0-9_]{1,30}$'),
  qty        integer not null check (qty between 1 and 1000),
  updated_at timestamptz not null default now(),
  primary key (team_id, item)
);
alter table team_equipment enable row level security;
create policy staff_read on team_equipment for select to authenticated using (is_staff());

-- ─── cases: readable code + how the job ended ─────────────
alter table cases
  add column code          text unique,
  add column outcome       text check (outcome in ('rescued', 'hospital', 'supplies', 'evacuated', 'handed_over', 'not_found', 'other')),
  add column destination   text check (length(destination) <= 200),
  add column people_helped integer check (people_helped between 0 and 10000);

create table case_code_counters (
  prefix text primary key,
  n      integer not null default 0
);
alter table case_code_counters enable row level security;  -- backend only

create table dispatch_settings (
  id                  smallint primary key default 1 check (id = 1),
  self_accept_allowed boolean not null default true,
  updated_by          uuid references members(id),
  updated_at          timestamptz not null default now()
);
insert into dispatch_settings default values;
alter table dispatch_settings enable row level security;
create policy staff_read on dispatch_settings for select to authenticated using (is_staff());

-- ─── dispatches: one unit on one case ─────────────────────
-- requested (unit asked) / offered (centre assigned) → accepted → en_route → on_scene (⇄ problem) → completed
-- or declined / cancelled
create type dispatch_status as enum
  ('requested', 'offered', 'accepted', 'en_route', 'on_scene', 'problem', 'completed', 'declined', 'cancelled');

create table case_dispatches (
  id             uuid primary key default gen_random_uuid(),
  case_id        uuid not null references cases(id) on delete cascade,
  team_id        uuid not null references teams(id),
  status         dispatch_status not null,
  requested_by   uuid references members(id),
  dispatched_by  uuid references members(id),
  accepted_by    uuid references members(id),
  people         integer check (people between 0 and 500),
  equipment      jsonb not null default '[]' check (jsonb_typeof(equipment) = 'array'),
  note           text check (length(note) <= 500),
  status_note    text check (length(status_note) <= 500),
  decline_reason text check (length(decline_reason) <= 300),
  outcome        text check (outcome in ('rescued', 'hospital', 'supplies', 'evacuated', 'handed_over', 'not_found', 'other')),
  destination    text check (length(destination) <= 200),
  people_helped  integer check (people_helped between 0 and 10000),
  created_at     timestamptz not null default now(),
  accepted_at    timestamptz,
  en_route_at    timestamptz,
  on_scene_at    timestamptz,
  completed_at   timestamptz,
  updated_at     timestamptz not null default now()
);
create unique index case_dispatches_one_open on case_dispatches (case_id, team_id)
  where status not in ('completed', 'declined', 'cancelled');
create index case_dispatches_team_idx on case_dispatches (team_id, status);
create index case_dispatches_case_idx on case_dispatches (case_id);
alter table case_dispatches enable row level security;
create policy staff_read on case_dispatches for select to authenticated using (is_staff());

alter publication supabase_realtime add table case_dispatches, team_equipment;

-- ─── helpers ──────────────────────────────────────────────
create or replace function _operator(p_member_id uuid) returns members
language plpgsql stable set search_path = public as $$
declare m members;
begin
  select * into m from members where id = p_member_id;
  if not found then raise exception 'NOT_FOUND: member not found'; end if;
  if not m.active then raise exception 'MEMBER_INACTIVE: this member has been deactivated'; end if;
  if m.role <> 'operator' then raise exception 'NOT_OPERATOR: only the command centre (กอ.ปภ.) can do this'; end if;
  return m;
end $$;

create or replace function _active_member(p_member_id uuid) returns members
language plpgsql stable set search_path = public as $$
declare m members;
begin
  select * into m from members where id = p_member_id;
  if not found then raise exception 'NOT_FOUND: member not found'; end if;
  if not m.active then raise exception 'MEMBER_INACTIVE: this member has been deactivated'; end if;
  return m;
end $$;

-- [{item, qty}] with valid ids and qty ≥ 1; duplicates are added up
create or replace function _clean_equipment(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare e jsonb; res jsonb;
begin
  if p is null then return '[]'; end if;
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) > 30 then
    raise exception 'VALIDATION: equipment must be a list of {item, qty}';
  end if;
  for e in select value from jsonb_array_elements(p) loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'item', '') !~ '^[a-z0-9_]{1,30}$'
       or coalesce(e->>'qty', '') !~ '^[0-9]{1,4}$' or (e->>'qty')::int < 1 then
      raise exception 'VALIDATION: each equipment entry needs item (an id like boat) and qty of at least 1';
    end if;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('item', x.item, 'qty', x.q) order by x.item), '[]') into res
    from (select value->>'item' as item, sum((value->>'qty')::int) as q from jsonb_array_elements(p) group by 1) x;
  return res;
end $$;

-- per item: total the unit has, how many are out on jobs, how many are left
create or replace function _equipment_left(p_team_id uuid) returns jsonb
language sql stable set search_path = public as $$
  with total as (select item, qty from team_equipment where team_id = p_team_id),
  used as (
    select e.value->>'item' as item, sum((e.value->>'qty')::int) as qty
      from case_dispatches d, jsonb_array_elements(d.equipment) e
     where d.team_id = p_team_id and d.status in ('accepted', 'en_route', 'on_scene', 'problem')
     group by 1)
  select coalesce(jsonb_agg(jsonb_build_object(
           'item', coalesce(t.item, u.item), 'total', coalesce(t.qty, 0), 'in_use', coalesce(u.qty, 0),
           'left', coalesce(t.qty, 0) - coalesce(u.qty, 0)) order by coalesce(t.item, u.item)), '[]')
    from total t full join used u on u.item = t.item
$$;

create or replace function _outcome_th(p text) returns text
language sql immutable as $$
  select case p when 'rescued' then 'ช่วยออกมาได้แล้ว' when 'hospital' then 'นำส่งโรงพยาบาลแล้ว'
                when 'supplies' then 'ส่งเสบียงแล้ว' when 'evacuated' then 'พาไปที่ปลอดภัยแล้ว'
                when 'handed_over' then 'ส่งต่อหน่วยอื่นแล้ว' when 'not_found' then 'ไม่พบผู้ประสบภัย'
                else 'จบงานแล้ว' end
$$;

-- shared by accept (centre's offer), approve (unit's request) and the old self-accept path
create or replace function _do_accept(p_dispatch_id uuid, p_actor uuid, p_people integer, p_equipment jsonb) returns jsonb
language plpgsql set search_path = public as $$
declare d case_dispatches; c cases; v_role unit_role; v_eq jsonb; v_left jsonb; v_warn jsonb;
begin
  select * into d from case_dispatches where id = p_dispatch_id for update;
  select * into c from cases where id = d.case_id for update;
  if c.merged_into is not null then raise exception 'INVALID_STATE: case was merged into another case'; end if;
  if c.status = 'done' then raise exception 'INVALID_STATE: case is already closed'; end if;

  v_eq := _clean_equipment(p_equipment);
  if jsonb_array_length(v_eq) = 0 then v_eq := d.equipment; end if;
  -- warn, never block: the stock list may be out of date
  v_left := _equipment_left(d.team_id);
  select coalesce(jsonb_agg(jsonb_build_object('item', x.value->>'item', 'asked', (x.value->>'qty')::int,
                                               'left', coalesce((l.value->>'left')::int, 0))), '[]')
    into v_warn
    from jsonb_array_elements(v_eq) x
    left join jsonb_array_elements(v_left) l on l.value->>'item' = x.value->>'item'
   where (x.value->>'qty')::int > coalesce((l.value->>'left')::int, 0);

  if c.status = 'pending' then
    update cases set status = 'accepted', lead_team_id = d.team_id where id = c.id returning * into c;
    v_role := 'lead';
  else
    v_role := 'support';
  end if;
  -- a unit sent again to a case it already finished is working on it again
  insert into case_units (case_id, team_id, role, joined_by) values (c.id, d.team_id, v_role, p_actor)
    on conflict (case_id, team_id) do update set completed_at = null;

  update case_dispatches
     set status = 'accepted', accepted_by = p_actor, accepted_at = now(), updated_at = now(),
         people = coalesce(p_people, people), equipment = v_eq
   where id = d.id returning * into d;
  update teams set status = 'busy' where id = d.team_id and status = 'available';
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_accept', p_actor, c.id, jsonb_build_object('dispatch_id', d.id, 'team_id', d.team_id,
            'role', v_role, 'people', d.people, 'equipment', d.equipment));
  return jsonb_build_object('dispatch', to_jsonb(d), 'case', to_jsonb(c), 'role', v_role, 'warnings', v_warn);
end $$;

create or replace function _open_case_for_dispatch(p_case_id uuid) returns cases
language plpgsql set search_path = public as $$
declare c cases;
begin
  select * into c from cases where id = p_case_id;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  if c.merged_into is not null then raise exception 'INVALID_STATE: case was merged into another case'; end if;
  if c.status = 'done' then raise exception 'INVALID_STATE: case is already closed'; end if;
  return c;
end $$;

-- ─── centre ───────────────────────────────────────────────
-- register a unit + its leader; the leader gets a one-time join code (same as leader-tools R2)
create or replace function create_team(p_operator_id uuid, p_name text, p_zone text, p_kind text, p_capabilities text[],
                                       p_lat double precision, p_lng double precision,
                                       p_leader_name text, p_leader_phone text, p_code_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o members; t teams; m members; inv member_invites;
begin
  o := _operator(p_operator_id);
  if length(trim(coalesce(p_name, ''))) not between 1 and 100 then raise exception 'VALIDATION: team name is required'; end if;
  if length(trim(coalesce(p_leader_name, ''))) not between 1 and 100 then raise exception 'VALIDATION: leader name is required'; end if;
  if coalesce(p_kind, 'rescue') = 'command' then raise exception 'VALIDATION: a rescue unit cannot be of kind command'; end if;
  insert into teams (name, zone, kind, capabilities, status, lat, lng)
    values (trim(p_name), nullif(trim(coalesce(p_zone, '')), ''), coalesce(p_kind, 'rescue'),
            coalesce((select array_agg(distinct x order by x) from unnest(p_capabilities) x), '{}'),
            'available', p_lat, p_lng)
    returning * into t;
  insert into members (team_id, name, phone, role, code)
    values (t.id, trim(p_leader_name), nullif(trim(coalesce(p_leader_phone, '')), ''), 'leader', _next_member_code(t.id))
    returning * into m;
  inv := _new_invite(m.id, o.id, p_code_hash);
  insert into audit_log (action, actor_id, details)
    values ('team_create', o.id, jsonb_build_object('team_id', t.id, 'name', t.name, 'leader_id', m.id));
  return jsonb_build_object('team', to_jsonb(t), 'leader', to_jsonb(m), 'join_expires_at', inv.expires_at);
end $$;

-- assign a case to a unit (from the map)
create or replace function dispatch_case(p_operator_id uuid, p_case_id uuid, p_team_id uuid, p_note text) returns case_dispatches
language plpgsql security definer set search_path = public as $$
declare o members; c cases; t teams; d case_dispatches;
begin
  o := _operator(p_operator_id);
  c := _open_case_for_dispatch(p_case_id);
  select * into t from teams where id = p_team_id;
  if not found then raise exception 'NOT_FOUND: team not found'; end if;
  if t.kind = 'command' then raise exception 'VALIDATION: cannot assign a case to the command centre'; end if;
  if t.status = 'offline' then raise exception 'TEAM_OFFLINE: this unit has withdrawn (offline)'; end if;
  if exists (select 1 from case_units where case_id = c.id and team_id = t.id and completed_at is null) then
    raise exception 'ALREADY_JOINED: this unit is already working on the case';
  end if;
  begin
    insert into case_dispatches (case_id, team_id, status, dispatched_by, note)
      values (c.id, t.id, 'offered', o.id, nullif(trim(coalesce(p_note, '')), ''))
      returning * into d;
  exception when unique_violation then
    raise exception 'ALREADY_DISPATCHED: this unit already has an open job on this case';
  end;
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_offer', o.id, c.id, jsonb_build_object('dispatch_id', d.id, 'team_id', t.id));
  return d;
end $$;

create or replace function approve_request(p_operator_id uuid, p_dispatch_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o members; d case_dispatches; res jsonb;
begin
  o := _operator(p_operator_id);
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.status <> 'requested' then raise exception 'INVALID_STATE: dispatch is %', d.status; end if;
  res := _do_accept(d.id, d.requested_by, d.people, d.equipment);
  update case_dispatches set dispatched_by = o.id where id = d.id;
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_approve', o.id, d.case_id, jsonb_build_object('dispatch_id', d.id));
  return res;
end $$;

create or replace function cancel_dispatch(p_operator_id uuid, p_dispatch_id uuid, p_reason text) returns case_dispatches
language plpgsql security definer set search_path = public as $$
declare o members; d case_dispatches;
begin
  o := _operator(p_operator_id);
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.status not in ('requested', 'offered') then
    raise exception 'INVALID_STATE: only a job that is not accepted yet can be cancelled (it is %)', d.status;
  end if;
  update case_dispatches set status = 'cancelled', decline_reason = nullif(trim(coalesce(p_reason, '')), ''), updated_at = now()
   where id = d.id returning * into d;
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_cancel', o.id, d.case_id, jsonb_build_object('dispatch_id', d.id));
  return d;
end $$;

create or replace function set_self_accept(p_operator_id uuid, p_allowed boolean) returns dispatch_settings
language plpgsql security definer set search_path = public as $$
declare o members; s dispatch_settings;
begin
  o := _operator(p_operator_id);
  update dispatch_settings set self_accept_allowed = p_allowed, updated_by = o.id, updated_at = now()
   where id = 1 returning * into s;
  insert into audit_log (action, actor_id, details) values ('self_accept_set', o.id, jsonb_build_object('allowed', p_allowed));
  return s;
end $$;

-- map + side panel for the centre (any staff can read it: units see each other's status too). No phone numbers.
create or replace function command_overview(p_member_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members;
begin
  m := _active_member(p_member_id);
  return jsonb_build_object(
    'self_accept_allowed', (select self_accept_allowed from dispatch_settings where id = 1),
    'cases', coalesce((select jsonb_object_agg(s.status, s.n)
                         from (select status, count(*) as n from cases where merged_into is null group by status) s), '{}'),
    'problems', (select count(*) from case_dispatches where status = 'problem'),
    'teams', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'name', t.name, 'kind', t.kind, 'zone', t.zone, 'status', t.status, 'lat', t.lat, 'lng', t.lng,
        'capabilities', to_jsonb(t.capabilities),
        'members_active', (select count(*) from members x where x.team_id = t.id and x.active),
        'equipment', _equipment_left(t.id),
        'people_out', (select coalesce(sum(d.people), 0) from case_dispatches d
                        where d.team_id = t.id and d.status in ('accepted', 'en_route', 'on_scene', 'problem')),
        'jobs', (select coalesce(jsonb_agg(jsonb_build_object(
                    'dispatch_id', d.id, 'case_id', d.case_id, 'case_code', c.code, 'case_summary', c.summary,
                    'status', d.status, 'people', d.people, 'status_note', d.status_note, 'updated_at', d.updated_at)
                    order by d.created_at), '[]')
                   from case_dispatches d join cases c on c.id = d.case_id
                  where d.team_id = t.id and d.status in ('requested', 'offered', 'accepted', 'en_route', 'on_scene', 'problem'))
      ) order by t.name) from teams t where t.kind <> 'command'), '[]'));
end $$;

-- ─── unit ─────────────────────────────────────────────────
-- unit asks for a case (option B). Goes through at once while self_accept_allowed, otherwise waits for the centre.
create or replace function request_case(p_leader_id uuid, p_case_id uuid, p_people integer, p_equipment jsonb, p_note text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare l members; c cases; d case_dispatches;
begin
  l := _leader(p_leader_id);
  c := _open_case_for_dispatch(p_case_id);
  if exists (select 1 from case_units where case_id = c.id and team_id = l.team_id and completed_at is null) then
    raise exception 'ALREADY_JOINED: your unit is already working on this case';
  end if;
  begin
    insert into case_dispatches (case_id, team_id, status, requested_by, people, equipment, note)
      values (c.id, l.team_id, 'requested', l.id, p_people, _clean_equipment(p_equipment), nullif(trim(coalesce(p_note, '')), ''))
      returning * into d;
  exception when unique_violation then
    raise exception 'ALREADY_DISPATCHED: your unit already has an open job on this case';
  end;
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_request', l.id, c.id, jsonb_build_object('dispatch_id', d.id));
  if (select self_accept_allowed from dispatch_settings where id = 1) then
    return _do_accept(d.id, l.id, p_people, p_equipment) || jsonb_build_object('approved', 'auto');
  end if;
  return jsonb_build_object('dispatch', to_jsonb(d), 'approved', false);
end $$;

create or replace function accept_dispatch(p_leader_id uuid, p_dispatch_id uuid, p_people integer, p_equipment jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l members; d case_dispatches;
begin
  l := _leader(p_leader_id);
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.team_id <> l.team_id then raise exception 'NOT_YOUR_TEAM: this job was given to another unit'; end if;
  if d.status <> 'offered' then raise exception 'INVALID_STATE: dispatch is %', d.status; end if;
  return _do_accept(d.id, l.id, p_people, p_equipment);
end $$;

create or replace function decline_dispatch(p_leader_id uuid, p_dispatch_id uuid, p_reason text) returns case_dispatches
language plpgsql security definer set search_path = public as $$
declare l members; d case_dispatches;
begin
  l := _leader(p_leader_id);
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.team_id <> l.team_id then raise exception 'NOT_YOUR_TEAM: this job was given to another unit'; end if;
  if d.status not in ('offered', 'requested') then raise exception 'INVALID_STATE: dispatch is %', d.status; end if;
  update case_dispatches set status = 'declined', decline_reason = nullif(trim(coalesce(p_reason, '')), ''), updated_at = now()
   where id = d.id returning * into d;
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_decline', l.id, d.case_id, jsonb_build_object('dispatch_id', d.id, 'reason', d.decline_reason));
  return d;
end $$;

-- field status, by anyone in the unit (leader or member)
create or replace function set_dispatch_status(p_member_id uuid, p_dispatch_id uuid, p_status dispatch_status, p_note text)
returns case_dispatches
language plpgsql security definer set search_path = public as $$
declare m members; d case_dispatches; v_old dispatch_status; v_label text;
begin
  m := _active_member(p_member_id);
  if p_status not in ('en_route', 'on_scene', 'problem') then
    raise exception 'VALIDATION: status must be en_route, on_scene or problem';
  end if;
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.team_id <> m.team_id then raise exception 'NOT_YOUR_TEAM: this job belongs to another unit'; end if;
  if d.status not in ('accepted', 'en_route', 'on_scene', 'problem') then
    raise exception 'INVALID_STATE: dispatch is %', d.status;
  end if;
  v_old := d.status;
  update case_dispatches
     set status      = p_status,
         status_note = nullif(trim(coalesce(p_note, '')), ''),
         en_route_at = case when p_status = 'en_route' then coalesce(en_route_at, now()) else en_route_at end,
         on_scene_at = case when p_status = 'on_scene' then coalesce(on_scene_at, now()) else on_scene_at end,
         updated_at  = now()
   where id = d.id returning * into d;
  if p_status = 'on_scene' then
    update case_units set arrived_at = coalesce(arrived_at, now()) where case_id = d.case_id and team_id = d.team_id;
    update cases set status = 'in_progress' where id = d.case_id and status = 'accepted';
  end if;
  v_label := case p_status when 'en_route' then 'ออกเดินทางแล้ว' when 'on_scene' then 'ถึงจุดเกิดเหตุแล้ว' else 'เกิดเหตุขัดข้อง' end;
  insert into case_updates (case_id, member_id, team_id, note)
    values (d.case_id, m.id, m.team_id, left('[' || v_label || '] ' || coalesce(d.status_note, ''), 2000));
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_status', m.id, d.case_id, jsonb_build_object('dispatch_id', d.id, 'old', v_old, 'new', p_status));
  return d;
end $$;

-- the unit finishes: outcome + where people went. The case closes when no unit is still working on it.
create or replace function complete_dispatch(p_leader_id uuid, p_dispatch_id uuid, p_outcome text, p_destination text,
                                             p_people_helped integer, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l members; d case_dispatches; c cases; v_main case_dispatches; v_closed boolean := false;
begin
  l := _leader(p_leader_id);
  if p_outcome is null or p_outcome not in ('rescued', 'hospital', 'supplies', 'evacuated', 'handed_over', 'not_found', 'other') then
    raise exception 'VALIDATION: outcome must be rescued, hospital, supplies, evacuated, handed_over, not_found or other';
  end if;
  if p_outcome in ('hospital', 'evacuated', 'handed_over') and nullif(trim(coalesce(p_destination, '')), '') is null then
    raise exception 'VALIDATION: destination is required for this outcome (which hospital / shelter / unit)';
  end if;
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.team_id <> l.team_id then raise exception 'NOT_YOUR_TEAM: this job belongs to another unit'; end if;
  if d.status not in ('accepted', 'en_route', 'on_scene', 'problem') then
    raise exception 'INVALID_STATE: dispatch is %', d.status;
  end if;
  select * into c from cases where id = d.case_id for update;

  update case_dispatches
     set status = 'completed', outcome = p_outcome, destination = nullif(trim(coalesce(p_destination, '')), ''),
         people_helped = p_people_helped, status_note = nullif(trim(coalesce(p_note, '')), ''),
         completed_at = now(), updated_at = now()
   where id = d.id returning * into d;
  update case_units set completed_at = now() where case_id = d.case_id and team_id = d.team_id and completed_at is null;
  update teams set status = 'available'
   where id = d.team_id and status = 'busy'
     and not exists (select 1 from case_dispatches x where x.team_id = d.team_id
                      and x.status in ('accepted', 'en_route', 'on_scene', 'problem'));
  insert into case_updates (case_id, member_id, team_id, note)
    values (d.case_id, l.id, l.team_id,
            left('[จบงาน] ' || _outcome_th(p_outcome) || coalesce(' → ' || d.destination, '') || coalesce(' · ' || d.status_note, ''), 2000));

  if not exists (select 1 from case_units where case_id = d.case_id and completed_at is null) then
    -- the lead unit's result describes the case; otherwise the one that finished last
    select * into v_main from case_dispatches
     where case_id = d.case_id and status = 'completed' and team_id = c.lead_team_id
     order by completed_at desc limit 1;
    if not found then v_main := d; end if;
    update cases
       set status = 'done', closed_at = now(), outcome = v_main.outcome, destination = v_main.destination,
           people_helped = (select sum(people_helped) from case_dispatches where case_id = d.case_id and status = 'completed')
     where id = d.case_id returning * into c;
    update case_dispatches set status = 'cancelled', updated_at = now()
     where case_id = d.case_id and status in ('requested', 'offered');
    v_closed := true;
  end if;
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_complete', l.id, d.case_id, jsonb_build_object('dispatch_id', d.id, 'outcome', p_outcome,
            'case_closed', v_closed));
  return jsonb_build_object('dispatch', to_jsonb(d), 'case', to_jsonb(c), 'case_closed', v_closed);
end $$;

-- leave the area: not while a job is open; pending offers to the unit are declined
create or replace function withdraw_team(p_leader_id uuid) returns teams
language plpgsql security definer set search_path = public as $$
declare l members; t teams;
begin
  l := _leader(p_leader_id);
  if exists (select 1 from case_dispatches where team_id = l.team_id and status in ('accepted', 'en_route', 'on_scene', 'problem'))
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

-- stock list; replaces the whole list. Items are also added to the unit's capabilities (never removed here).
create or replace function set_team_equipment(p_leader_id uuid, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l members; v_eq jsonb;
begin
  l := _leader(p_leader_id);
  v_eq := _clean_equipment(p_items);
  delete from team_equipment where team_id = l.team_id;
  insert into team_equipment (team_id, item, qty)
    select l.team_id, value->>'item', (value->>'qty')::int from jsonb_array_elements(v_eq);
  update teams
     set capabilities = (select coalesce(array_agg(distinct x order by x), '{}')
                           from unnest(capabilities || array(select value->>'item' from jsonb_array_elements(v_eq))) x)
   where id = l.team_id;
  insert into audit_log (action, actor_id, details)
    values ('equipment_set', l.id, jsonb_build_object('team_id', l.team_id, 'items', v_eq));
  return _equipment_left(l.team_id);
end $$;

create or replace function team_equipment_status(p_member_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members;
begin
  m := _active_member(p_member_id);
  return _equipment_left(m.team_id);
end $$;

-- ─── readable case code ───────────────────────────────────
-- จังหวัด · จุดสังเกต · อำเภอ · ตำบล · 017 — the number tells apart cases with the same place name
create or replace function assign_case_code(p_case_id uuid, p_province text, p_landmark text, p_district text,
                                            p_subdistrict text) returns text
language plpgsql security definer set search_path = public as $$
declare v_prefix text; v_n integer; v_code text;
begin
  select code into v_code from cases where id = p_case_id;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  if v_code is not null then return v_code; end if;
  v_prefix := concat_ws(' · ',
    nullif(left(trim(regexp_replace(coalesce(p_province, ''), '^(จ\.|จังหวัด)\s*', '')), 40), ''),
    nullif(left(trim(coalesce(p_landmark, '')), 40), ''),
    nullif(left(trim(regexp_replace(coalesce(p_district, ''), '^(อ\.|อำเภอ)\s*', '')), 40), ''),
    nullif(left(trim(regexp_replace(coalesce(p_subdistrict, ''), '^(ต\.|ตำบล)\s*', '')), 40), ''));
  if v_prefix = '' then v_prefix := 'ไม่ทราบพื้นที่'; end if;
  insert into case_code_counters as cc (prefix, n) values (v_prefix, 1)
    on conflict on constraint case_code_counters_pkey do update set n = cc.n + 1
    returning cc.n into v_n;
  v_code := v_prefix || ' · ' || lpad(v_n::text, greatest(3, length(v_n::text)), '0');
  update cases set code = v_code where id = p_case_id and code is null;
  return v_code;
end $$;

-- ─── old paths stay consistent with dispatches ────────────
-- self-accept: blocked once the centre turns it off; otherwise also records an accepted dispatch
create or replace function accept_case(p_case_id uuid, p_member_id uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases;
begin
  m := _leader(p_member_id);
  if not (select self_accept_allowed from dispatch_settings where id = 1) then
    raise exception 'SELF_ACCEPT_OFF: the command centre assigns cases now; ask for the case with request';
  end if;
  update cases set status = 'accepted', lead_team_id = m.team_id
   where id = p_case_id and status = 'pending' and merged_into is null
  returning * into c;
  if not found then
    if exists (select 1 from cases where id = p_case_id and merged_into is not null) then
      raise exception 'INVALID_STATE: case was merged into another case';
    end if;
    if exists (select 1 from cases where id = p_case_id) then
      raise exception 'ALREADY_TAKEN: case was already accepted';
    end if;
    raise exception 'NOT_FOUND: case not found';
  end if;
  insert into case_units (case_id, team_id, role, joined_by) values (c.id, m.team_id, 'lead', m.id);
  insert into case_dispatches (case_id, team_id, status, requested_by, accepted_by, accepted_at)
    values (c.id, m.team_id, 'accepted', m.id, m.id, now())
    on conflict do nothing;
  insert into audit_log (action, actor_id, case_id, details)
    values ('accept', m.id, c.id, jsonb_build_object('team_id', m.team_id));
  return c;
end $$;

-- old close: also ends the case's open dispatches and frees the units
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
   where case_id = p_case_id and status in ('accepted', 'en_route', 'on_scene', 'problem');
  update case_dispatches set status = 'cancelled', updated_at = now()
   where case_id = p_case_id and status in ('requested', 'offered');
  update teams t set status = 'available'
   where t.status = 'busy' and t.id in (select team_id from case_units where case_id = p_case_id)
     and not exists (select 1 from case_dispatches d where d.team_id = t.id
                      and d.status in ('accepted', 'en_route', 'on_scene', 'problem'));
  insert into audit_log (action, actor_id, case_id) values ('close', m.id, c.id);
  return c;
end $$;

-- ─── grants: backend (service role) only ──────────────────
revoke execute on function
  _operator(uuid), _active_member(uuid), _clean_equipment(jsonb), _equipment_left(uuid), _outcome_th(text),
  _do_accept(uuid, uuid, integer, jsonb), _open_case_for_dispatch(uuid),
  create_team(uuid, text, text, text, text[], double precision, double precision, text, text, text),
  dispatch_case(uuid, uuid, uuid, text), approve_request(uuid, uuid), cancel_dispatch(uuid, uuid, text),
  set_self_accept(uuid, boolean), command_overview(uuid),
  request_case(uuid, uuid, integer, jsonb, text), accept_dispatch(uuid, uuid, integer, jsonb),
  decline_dispatch(uuid, uuid, text), set_dispatch_status(uuid, uuid, dispatch_status, text),
  complete_dispatch(uuid, uuid, text, text, integer, text), withdraw_team(uuid), set_team_equipment(uuid, jsonb),
  team_equipment_status(uuid), assign_case_code(uuid, text, text, text, text),
  accept_case(uuid, uuid), close_case(uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  create_team(uuid, text, text, text, text[], double precision, double precision, text, text, text),
  dispatch_case(uuid, uuid, uuid, text), approve_request(uuid, uuid), cancel_dispatch(uuid, uuid, text),
  set_self_accept(uuid, boolean), command_overview(uuid),
  request_case(uuid, uuid, integer, jsonb, text), accept_dispatch(uuid, uuid, integer, jsonb),
  decline_dispatch(uuid, uuid, text), set_dispatch_status(uuid, uuid, dispatch_status, text),
  complete_dispatch(uuid, uuid, text, text, integer, text), withdraw_team(uuid), set_team_equipment(uuid, jsonb),
  team_equipment_status(uuid), assign_case_code(uuid, text, text, text, text),
  accept_case(uuid, uuid), close_case(uuid, uuid)
  to service_role;
