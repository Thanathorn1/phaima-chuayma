-- Film's spec .kiro/specs/command-center (19 Nov). Builds on 20261119040000 (case_dispatches = the spec's
-- "deployments": one unit sent to one case). Adds: command centre (R0), dispatcher role (R1), unit registration
-- with people + equipment counts (R2), case status flow + 3-minute answer window + decline reason + self-pick
-- rules (R3), live GPS (R4), status + problem reason (R5), outcome + destination (R6), "เหลือ x/y" + count
-- changes with a reason (R6a), destinations (R6b), daily summary (R7a), tracking page (R10), mission link (R3.8).
-- Every write is a function the backend calls with the service role; every change goes to audit_log.

-- ─── R0 command centre ────────────────────────────────────
create table command_centers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(name) between 1 and 200),
  authority  text,
  area_name  text,
  boundary   jsonb,   -- GeoJSON, later
  phone      text,
  created_at timestamptz not null default now()
);
alter table command_centers enable row level security;
create policy staff_read on command_centers for select to authenticated using (is_staff());
insert into command_centers (name, authority, area_name)
  values ('ศูนย์บัญชาการเหตุการณ์ จังหวัดเชียงใหม่ (นำร่อง)', 'อบจ.เชียงใหม่', 'จังหวัดเชียงใหม่');

-- pilot: one centre, so everything defaults to it; more centres later without moving data (R0.3)
create or replace function _pilot_center() returns uuid
language sql stable set search_path = public as $$
  select id from command_centers order by created_at limit 1
$$;

alter table teams   add column command_center_id uuid references command_centers(id) default _pilot_center();
alter table members add column command_center_id uuid references command_centers(id) default _pilot_center();
alter table cases   add column command_center_id uuid references command_centers(id) default _pilot_center();
update teams   set command_center_id = _pilot_center() where command_center_id is null;
update members set command_center_id = _pilot_center() where command_center_id is null;
update cases   set command_center_id = _pilot_center() where command_center_id is null;

-- ─── R2 units: where from, how many people ────────────────
alter table teams
  add column org_name      text check (length(org_name) <= 200),
  add column people_total  integer check (people_total between 0 and 1000),
  add column registered_by uuid references members(id);

-- ─── R3 / R6 / R10 case fields ────────────────────────────
alter table cases
  add column track_token     text unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  add column self_picked     boolean not null default false,
  add column declined_at     timestamptz,
  add column declined_reason text check (length(declined_reason) <= 300),
  add column destination_id  uuid,
  add column destination_lat double precision check (destination_lat between -90 and 90),
  add column destination_lng double precision check (destination_lng between -180 and 180);

alter table cases drop constraint if exists cases_outcome_check;
alter table cases add constraint cases_outcome_check
  check (outcome in ('rescued', 'hospital', 'supplies', 'evacuated', 'handed_over', 'not_found', 'false_report', 'other'));

-- ─── R3 / R4 / R3.8 job fields ────────────────────────────
alter table case_dispatches
  add column self_pick          boolean not null default false,
  add column respond_by         timestamptz,       -- offered + 3 minutes (R3.1)
  add column decline_code       text check (decline_code in ('no_equipment', 'no_people', 'busy', 'other')),
  add column transporting_at    timestamptz,
  add column last_lat           double precision,
  add column last_lng           double precision,
  add column last_accuracy_m    integer,
  add column last_heading       smallint,
  add column last_seen_at       timestamptz,
  add column mission_token_hash text unique check (mission_token_hash ~ '^[0-9a-f]{64}$'),
  add column mission_revoked_at timestamptz,
  add column destination_id     uuid,
  add column destination_lat    double precision,
  add column destination_lng    double precision;

alter table case_dispatches drop constraint if exists case_dispatches_outcome_check;
alter table case_dispatches add constraint case_dispatches_outcome_check
  check (outcome in ('rescued', 'hospital', 'supplies', 'evacuated', 'handed_over', 'not_found', 'false_report', 'other'));

-- ─── R4 GPS trail (latest point lives on case_dispatches, which is already in Realtime) ──
create table team_positions (
  id          bigint generated always as identity primary key,
  dispatch_id uuid not null references case_dispatches(id) on delete cascade,
  team_id     uuid not null references teams(id),
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  accuracy_m  integer,
  heading     smallint,
  at          timestamptz not null default now()
);
create index team_positions_dispatch_idx on team_positions (dispatch_id, at);
create index team_positions_at_idx on team_positions (at);
alter table team_positions enable row level security;
create policy staff_read on team_positions for select to authenticated using (is_staff());

-- ─── R6b destinations set by the centre ───────────────────
create table destinations (
  id                uuid primary key default gen_random_uuid(),
  command_center_id uuid not null references command_centers(id) default _pilot_center(),
  name              text not null check (length(name) between 1 and 200),
  kind              text not null check (kind in ('hospital', 'shelter', 'supply_point', 'other')),
  lat               double precision check (lat between -90 and 90),
  lng               double precision check (lng between -180 and 180),
  phone             text check (length(phone) <= 30),
  capacity          integer check (capacity between 0 and 100000),
  status            text not null default 'open' check (status in ('open', 'full', 'closed')),
  status_note       text check (length(status_note) <= 300),
  created_by        uuid references members(id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
alter table destinations enable row level security;
create policy staff_read on destinations for select to authenticated using (is_staff());
alter table cases           add constraint cases_destination_fk foreign key (destination_id) references destinations(id);
alter table case_dispatches add constraint case_dispatches_destination_fk foreign key (destination_id) references destinations(id);

alter publication supabase_realtime add table destinations;

-- ─── helpers ──────────────────────────────────────────────
-- dispatcher check (internal name kept from 20261119040000)
create or replace function _operator(p_member_id uuid) returns members
language plpgsql stable set search_path = public as $$
declare m members;
begin
  select * into m from members where id = p_member_id;
  if not found then raise exception 'NOT_FOUND: member not found'; end if;
  if not m.active then raise exception 'MEMBER_INACTIVE: this member has been deactivated'; end if;
  if m.role <> 'dispatcher' then raise exception 'NOT_DISPATCHER: only the command centre (กอ.ปภ.) can do this'; end if;
  return m;
end $$;

create or replace function _item_th(p text) returns text
language sql immutable as $$
  select case p when 'boat' then 'เรือ' when 'vehicle' then 'รถ' when 'life_jacket' then 'เสื้อชูชีพ'
                when 'stretcher' then 'เปล' when 'pump' then 'เครื่องสูบน้ำ' when 'ambulance' then 'รถพยาบาล'
                when 'oxygen' then 'ออกซิเจน' when 'usar' then 'ชุด USAR' when 'heavy_machinery' then 'เครื่องจักรหนัก'
                when '4x4' then 'รถ 4x4' when 'foot_team' then 'ทีมเดินเท้า' when 'other' then 'อื่น ๆ' else p end
$$;

create or replace function _outcome_th(p text) returns text
language sql immutable as $$
  select case p when 'rescued' then 'ช่วยเหลือสำเร็จ' when 'hospital' then 'นำส่งโรงพยาบาลแล้ว'
                when 'supplies' then 'ส่งเสบียงแล้ว' when 'evacuated' then 'ส่งศูนย์พักพิงแล้ว'
                when 'handed_over' then 'ส่งต่อหน่วยอื่นแล้ว' when 'not_found' then 'ไม่พบผู้ประสบภัย'
                when 'false_report' then 'แจ้งซ้ำหรือแจ้งเท็จ' else 'จบงานแล้ว' end
$$;

-- R6a: people + each kind: total / out on open jobs / left, and the label "เหลือ 6/8 คน · เรือ 2/3"
-- plpgsql (not sql) on purpose: the body is checked at run time, after the new enum values are committed
create or replace function _capacity(p_team_id uuid) returns jsonb
language plpgsql stable set search_path = public as $$
begin
  return (
  with t as (select people_total from teams where id = p_team_id),
  o as (select coalesce(sum(people), 0)::int as n from case_dispatches
         where team_id = p_team_id and status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem')),
  e as (select _equipment_left(p_team_id) as j)
  select jsonb_build_object(
    'people_total', t.people_total,
    'people_out', o.n,
    'people_left', case when t.people_total is null then null else greatest(t.people_total - o.n, 0) end,
    'equipment', e.j,
    'label', 'เหลือ ' || nullif(concat_ws(' · ',
        case when t.people_total is not null then greatest(t.people_total - o.n, 0) || '/' || t.people_total || ' คน' end,
        (select string_agg(_item_th(x.value->>'item') || ' ' || greatest((x.value->>'left')::int, 0) || '/' || (x.value->>'total')::int,
                           ' · ' order by x.value->>'item')
           from jsonb_array_elements(e.j) x where (x.value->>'total')::int > 0)), ''))
  from t, o, e);
end $$;

-- "ไป 2 คน · เรือ 1"
create or replace function _job_label(p_people integer, p_equipment jsonb) returns text
language sql immutable as $$
  select nullif(concat_ws(' · ',
    case when p_people is not null then 'ไป ' || p_people || ' คน' end,
    (select string_agg(_item_th(x.value->>'item') || ' ' || (x.value->>'qty'), ' · ' order by x.value->>'item')
       from jsonb_array_elements(coalesce(p_equipment, '[]')) x)), '')
$$;

-- R3: the case status follows its jobs. The lead unit's job describes the case; else the most advanced open job.
create or replace function _sync_case_status(p_case_id uuid) returns cases
language plpgsql set search_path = public as $$
declare c cases; v_d case_dispatches; v_new case_status;
begin
  select * into c from cases where id = p_case_id for update;
  if c.status = 'done' then return c; end if;
  select * into v_d from case_dispatches
   where case_id = c.id and status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem')
   order by (team_id = c.lead_team_id) desc nulls last,
            case status when 'transporting' then 1 when 'on_scene' then 2 when 'problem' then 3 else 4 end,
            accepted_at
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

-- accept a job: never more people or equipment than the unit has left (R3.2), once the unit has counts
create or replace function _do_accept(p_dispatch_id uuid, p_actor uuid, p_people integer, p_equipment jsonb) returns jsonb
language plpgsql set search_path = public as $$
declare d case_dispatches; c cases; t teams; v_role unit_role; v_eq jsonb; v_left jsonb; v_short text; v_out integer;
begin
  select * into d from case_dispatches where id = p_dispatch_id for update;
  select * into c from cases where id = d.case_id for update;
  select * into t from teams where id = d.team_id;
  if c.merged_into is not null then raise exception 'INVALID_STATE: case was merged into another case'; end if;
  if c.status = 'done' then raise exception 'INVALID_STATE: case is already closed'; end if;

  v_eq := _clean_equipment(p_equipment);
  if jsonb_array_length(v_eq) = 0 then v_eq := d.equipment; end if;

  if t.people_total is not null and coalesce(p_people, d.people) is not null then
    select coalesce(sum(people), 0) into v_out from case_dispatches
     where team_id = t.id and status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem');
    if coalesce(p_people, d.people) > t.people_total - v_out then
      raise exception 'NOT_ENOUGH_LEFT: only % of % people are left in this unit', greatest(t.people_total - v_out, 0), t.people_total;
    end if;
  end if;
  v_left := _equipment_left(t.id);
  if jsonb_array_length(v_left) > 0 then
    select string_agg(_item_th(x.value->>'item') || ' เหลือ ' || coalesce((l.value->>'left')::int, 0), ', ') into v_short
      from jsonb_array_elements(v_eq) x
      left join jsonb_array_elements(v_left) l on l.value->>'item' = x.value->>'item'
     where (x.value->>'qty')::int > coalesce((l.value->>'left')::int, 0);
    if v_short is not null then raise exception 'NOT_ENOUGH_LEFT: %', v_short; end if;
  end if;

  if c.lead_team_id is null then
    update cases set lead_team_id = d.team_id, declined_at = null, declined_reason = null where id = c.id;
    v_role := 'lead';
  elsif c.lead_team_id = d.team_id then
    v_role := 'lead';
  else
    v_role := 'support';
  end if;
  insert into case_units (case_id, team_id, role, joined_by) values (c.id, d.team_id, v_role, p_actor)
    on conflict (case_id, team_id) do update set completed_at = null;

  update case_dispatches
     set status = 'accepted', accepted_by = p_actor, accepted_at = now(), updated_at = now(),
         people = coalesce(p_people, people), equipment = v_eq
   where id = d.id returning * into d;
  update teams set status = 'busy' where id = d.team_id and status = 'available';
  c := _sync_case_status(c.id);
  insert into audit_log (action, actor_id, case_id, details)
    values (case when d.self_pick then 'self_accept' else 'dispatch_accept' end, p_actor, c.id,
            jsonb_build_object('dispatch_id', d.id, 'team_id', d.team_id, 'role', v_role, 'people', d.people, 'equipment', d.equipment));
  return jsonb_build_object('dispatch', to_jsonb(d), 'case', to_jsonb(c), 'role', v_role, 'warnings', '[]'::jsonb,
                            'label', _job_label(d.people, d.equipment), 'capacity', _capacity(d.team_id));
end $$;

-- ─── R2 registration (dispatcher) ─────────────────────────
drop function if exists create_team(uuid, text, text, text, text[], double precision, double precision, text, text, text);
create or replace function register_unit(p_dispatcher_id uuid, p_name text, p_org_name text, p_zone text, p_kind text,
                                         p_people_total integer, p_equipment jsonb, p_capabilities text[],
                                         p_lat double precision, p_lng double precision,
                                         p_leader_name text, p_leader_phone text, p_code_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare o members; t teams; m members; inv member_invites; v_eq jsonb;
begin
  o := _operator(p_dispatcher_id);
  if length(trim(coalesce(p_name, ''))) not between 1 and 100 then raise exception 'VALIDATION: unit name is required'; end if;
  if length(trim(coalesce(p_leader_name, ''))) not between 1 and 100 then raise exception 'VALIDATION: leader name is required'; end if;
  if coalesce(p_kind, 'rescue') = 'command' then raise exception 'VALIDATION: a rescue unit cannot be of kind command'; end if;
  v_eq := _clean_equipment(p_equipment);
  insert into teams (name, org_name, zone, kind, people_total, capabilities, status, lat, lng, command_center_id, registered_by)
    values (trim(p_name), nullif(trim(coalesce(p_org_name, '')), ''), nullif(trim(coalesce(p_zone, '')), ''),
            coalesce(p_kind, 'rescue'), p_people_total,
            coalesce((select array_agg(distinct x order by x)
                        from unnest(coalesce(p_capabilities, '{}') || array(select value->>'item' from jsonb_array_elements(v_eq))) x), '{}'),
            'available', p_lat, p_lng, o.command_center_id, o.id)
    returning * into t;
  insert into team_equipment (team_id, item, qty)
    select t.id, value->>'item', (value->>'qty')::int from jsonb_array_elements(v_eq);
  insert into members (team_id, name, phone, role, code, command_center_id)
    values (t.id, trim(p_leader_name), nullif(trim(coalesce(p_leader_phone, '')), ''), 'leader', _next_member_code(t.id), o.command_center_id)
    returning * into m;
  inv := _new_invite(m.id, o.id, p_code_hash);
  insert into audit_log (action, actor_id, details)
    values ('unit_register', o.id, jsonb_build_object('team_id', t.id, 'name', t.name, 'leader_id', m.id,
            'people_total', t.people_total, 'equipment', v_eq));
  return jsonb_build_object('team', to_jsonb(t), 'leader', to_jsonb(m) - 'auth_user_id', 'join_expires_at', inv.expires_at,
                            'capacity', _capacity(t.id));
end $$;

-- R6a.5/6: dispatcher (any unit in the centre) or leader (own unit) changes counts, with a reason.
-- p_equipment = the kinds to change, [{item, qty}] with qty = new total (0 = remove). A total never goes below what is out.
create or replace function set_team_counts(p_member_id uuid, p_team_id uuid, p_people_total integer, p_equipment jsonb,
                                           p_reason text, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m members; t teams; e jsonb; v_left jsonb; v_in_use integer; v_old integer; v_qty integer;
        v_changes jsonb := '[]'; v_out integer;
begin
  m := _active_member(p_member_id);
  select * into t from teams where id = p_team_id for update;
  if not found then raise exception 'NOT_FOUND: unit not found'; end if;
  if m.role = 'dispatcher' then
    if t.command_center_id is distinct from m.command_center_id then raise exception 'NOT_FOUND: unit not found'; end if;
  elsif m.role = 'leader' then
    if t.id <> m.team_id then raise exception 'NOT_YOUR_TEAM: you can only change your own unit'; end if;
  else
    raise exception 'NOT_LEADER: only a leader or the command centre can change counts';
  end if;
  if p_reason is null or p_reason not in ('supported', 'returned', 'damaged', 'fix', 'other') then
    raise exception 'VALIDATION: reason must be supported, returned, damaged, fix or other';
  end if;

  if p_people_total is not null then
    select coalesce(sum(people), 0) into v_out from case_dispatches
     where team_id = t.id and status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem');
    if p_people_total < v_out then
      raise exception 'VALIDATION: % people are out on open cases, the total cannot be lower', v_out;
    end if;
    if p_people_total is distinct from t.people_total then
      v_changes := v_changes || jsonb_build_array(jsonb_build_object('item', 'people', 'old', t.people_total, 'new', p_people_total));
      update teams set people_total = p_people_total where id = t.id;
    end if;
  end if;

  v_left := _equipment_left(t.id);
  for e in select value from jsonb_array_elements(coalesce(p_equipment, '[]')) loop
    if jsonb_typeof(e) <> 'object' or coalesce(e->>'item', '') !~ '^[a-z0-9_]{1,30}$'
       or coalesce(e->>'qty', '') !~ '^[0-9]{1,4}$' then
      raise exception 'VALIDATION: each entry needs item (an id like boat) and qty (0 or more)';
    end if;
    v_qty := (e->>'qty')::int;
    select coalesce((l.value->>'in_use')::int, 0) into v_in_use from jsonb_array_elements(v_left) l where l.value->>'item' = e->>'item';
    if coalesce(v_in_use, 0) > v_qty then
      raise exception 'VALIDATION: % ออกไปทำเคสอยู่ % ชิ้น ตั้งต่ำกว่านี้ไม่ได้', _item_th(e->>'item'), v_in_use;
    end if;
    select qty into v_old from team_equipment where team_id = t.id and item = e->>'item';
    if v_qty = 0 then
      delete from team_equipment where team_id = t.id and item = e->>'item';
    else
      insert into team_equipment (team_id, item, qty) values (t.id, e->>'item', v_qty)
        on conflict (team_id, item) do update set qty = excluded.qty, updated_at = now();
      update teams set capabilities = (select array_agg(distinct x order by x) from unnest(capabilities || array[e->>'item']) x)
       where id = t.id;
    end if;
    if v_old is distinct from nullif(v_qty, 0) then
      v_changes := v_changes || jsonb_build_array(jsonb_build_object('item', e->>'item', 'old', v_old, 'new', v_qty));
    end if;
    v_old := null; v_in_use := null;
  end loop;

  insert into audit_log (action, actor_id, details)
    values ('counts_change', m.id, jsonb_build_object('team_id', t.id, 'by_unit', m.role <> 'dispatcher',
            'reason', p_reason, 'note', nullif(trim(coalesce(p_note, '')), ''), 'changes', v_changes));
  return _capacity(t.id);
end $$;

-- ─── R1 / R3 dispatch ─────────────────────────────────────
create or replace function dispatch_case(p_operator_id uuid, p_case_id uuid, p_team_id uuid, p_note text) returns case_dispatches
language plpgsql security definer set search_path = public as $$
declare o members; c cases; t teams; d case_dispatches;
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
  perform _sync_case_status(c.id);
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch', o.id, c.id, jsonb_build_object('dispatch_id', d.id, 'team_id', t.id));
  return d;
end $$;

-- R3.3: declining needs a reason; the case goes back to the centre as pending with a "ถูกปฏิเสธ" mark
drop function if exists decline_dispatch(uuid, uuid, text);
create or replace function decline_dispatch(p_leader_id uuid, p_dispatch_id uuid, p_code text, p_note text) returns case_dispatches
language plpgsql security definer set search_path = public as $$
declare l members; d case_dispatches; v_label text;
begin
  l := _leader(p_leader_id);
  if p_code is null or p_code not in ('no_equipment', 'no_people', 'busy', 'other') then
    raise exception 'VALIDATION: reason must be no_equipment, no_people, busy or other';
  end if;
  if p_code = 'other' and nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'VALIDATION: say why when the reason is other';
  end if;
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.team_id <> l.team_id then raise exception 'NOT_YOUR_TEAM: this job was given to another unit'; end if;
  if d.status not in ('offered', 'requested') then raise exception 'INVALID_STATE: dispatch is %', d.status; end if;
  v_label := case p_code when 'no_equipment' then 'ไม่มีอุปกรณ์' when 'no_people' then 'คนไม่พอ'
                         when 'busy' then 'ติดเหตุอื่น' else 'อื่น ๆ' end
             || coalesce(': ' || nullif(trim(coalesce(p_note, '')), ''), '');
  update case_dispatches set status = 'declined', decline_code = p_code, decline_reason = left(v_label, 300), updated_at = now()
   where id = d.id returning * into d;
  update cases set declined_at = now(), declined_reason = (select name from teams where id = d.team_id) || ' ปฏิเสธ: ' || left(v_label, 200)
   where id = d.case_id;
  perform _sync_case_status(d.case_id);
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_decline', l.id, d.case_id, jsonb_build_object('dispatch_id', d.id, 'code', p_code, 'reason', v_label));
  return d;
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
  perform _sync_case_status(d.case_id);
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_cancel', o.id, d.case_id, jsonb_build_object('dispatch_id', d.id));
  return d;
end $$;

-- R3.6 self-pick: a leader may take a pending case that is not dispatched yet, with people + equipment.
-- If the centre already offered this case to the leader's own unit, this confirms that offer.
drop function if exists accept_case(uuid, uuid);
create or replace function accept_case(p_case_id uuid, p_member_id uuid, p_people integer, p_equipment jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m members; c cases; d case_dispatches; res jsonb;
begin
  m := _leader(p_member_id);
  select * into c from cases where id = p_case_id for update;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  if c.merged_into is not null then raise exception 'INVALID_STATE: case was merged into another case'; end if;

  select * into d from case_dispatches where case_id = c.id and team_id = m.team_id and status = 'offered';
  if found then
    return _do_accept(d.id, m.id, p_people, p_equipment);
  end if;
  if not (select self_accept_allowed from dispatch_settings where id = 1) then
    raise exception 'SELF_ACCEPT_OFF: the command centre assigns cases now';
  end if;
  if exists (select 1 from case_dispatches where case_id = c.id and status = 'offered') then
    raise exception 'ALREADY_DISPATCHED: the command centre gave this case to another unit';
  end if;
  if c.status <> 'pending' then raise exception 'ALREADY_TAKEN: case was already accepted'; end if;

  insert into case_dispatches (case_id, team_id, status, requested_by, people, equipment, self_pick)
    values (c.id, m.team_id, 'requested', m.id, p_people, _clean_equipment(p_equipment), true)
    returning * into d;
  res := _do_accept(d.id, m.id, p_people, p_equipment);
  update cases set self_picked = true where id = c.id;
  return res || jsonb_build_object('case', to_jsonb((select x from cases x where x.id = c.id)));
end $$;

-- R4 / R5: field status by anyone active in the unit. problem needs a reason (R5.2).
create or replace function set_dispatch_status(p_member_id uuid, p_dispatch_id uuid, p_status dispatch_status, p_note text)
returns case_dispatches
language plpgsql security definer set search_path = public as $$
declare m members; d case_dispatches; v_old dispatch_status; v_label text;
begin
  m := _active_member(p_member_id);
  if p_status not in ('en_route', 'on_scene', 'transporting', 'problem') then
    raise exception 'VALIDATION: status must be en_route, on_scene, transporting or problem';
  end if;
  if p_status = 'problem' and nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'VALIDATION: say what went wrong (e.g. เรือเสีย, ถนนขาด)';
  end if;
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.team_id <> m.team_id then raise exception 'NOT_YOUR_TEAM: this job belongs to another unit'; end if;
  if d.status not in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem') then
    raise exception 'INVALID_STATE: dispatch is %', d.status;
  end if;
  v_old := d.status;
  update case_dispatches
     set status          = p_status,
         status_note     = nullif(trim(coalesce(p_note, '')), ''),
         en_route_at     = case when p_status = 'en_route' then coalesce(en_route_at, now()) else en_route_at end,
         on_scene_at     = case when p_status = 'on_scene' then coalesce(on_scene_at, now()) else on_scene_at end,
         transporting_at = case when p_status = 'transporting' then coalesce(transporting_at, now()) else transporting_at end,
         updated_at      = now()
   where id = d.id returning * into d;
  if p_status = 'on_scene' then
    update case_units set arrived_at = coalesce(arrived_at, now()) where case_id = d.case_id and team_id = d.team_id;
  end if;
  perform _sync_case_status(d.case_id);
  v_label := case p_status when 'en_route' then 'กำลังเดินทาง' when 'on_scene' then 'ถึงที่เกิดเหตุแล้ว'
                           when 'transporting' then 'กำลังนำส่ง' else 'เกิดเหตุขัดข้อง' end;
  insert into case_updates (case_id, member_id, team_id, note)
    values (d.case_id, m.id, m.team_id, left('[' || v_label || '] ' || coalesce(d.status_note, ''), 2000));
  insert into audit_log (action, actor_id, case_id, details)
    values ('dispatch_status', m.id, d.case_id, jsonb_build_object('dispatch_id', d.id, 'old', v_old, 'new', p_status,
            'note', d.status_note));
  return d;
end $$;

-- R6: close with outcome + destination (from the centre's list, or a name + pin)
drop function if exists complete_dispatch(uuid, uuid, text, text, integer, text);
create or replace function complete_dispatch(p_leader_id uuid, p_dispatch_id uuid, p_outcome text, p_destination_id uuid,
                                             p_destination text, p_destination_lat double precision,
                                             p_destination_lng double precision, p_people_helped integer, p_note text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare l members; d case_dispatches; c cases; v_main case_dispatches; v_dest destinations; v_closed boolean := false;
        v_name text; v_lat double precision; v_lng double precision;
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

  if not exists (select 1 from case_units where case_id = d.case_id and completed_at is null) then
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
            'destination', d.destination, 'case_closed', v_closed));
  return jsonb_build_object('dispatch', to_jsonb(d), 'case', to_jsonb(c), 'case_closed', v_closed);
end $$;

-- ─── R4 GPS ───────────────────────────────────────────────
-- only while the unit is on this case (R4.4). Latest point on the job row (Realtime); trail one point per 30 s.
create or replace function report_location(p_member_id uuid, p_dispatch_id uuid, p_lat double precision, p_lng double precision,
                                           p_accuracy_m integer, p_heading integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m members; d case_dispatches;
begin
  m := _active_member(p_member_id);
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'VALIDATION: lat/lng out of range';
  end if;
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.team_id <> m.team_id then raise exception 'NOT_YOUR_TEAM: this job belongs to another unit'; end if;
  if d.status not in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem') then
    raise exception 'INVALID_STATE: not on this case any more (%), stop sending the location', d.status;
  end if;
  update case_dispatches
     set last_lat = p_lat, last_lng = p_lng, last_accuracy_m = p_accuracy_m,
         last_heading = case when p_heading between 0 and 360 then p_heading end, last_seen_at = now()
   where id = d.id;
  if not exists (select 1 from team_positions where dispatch_id = d.id and at > now() - interval '30 seconds') then
    insert into team_positions (dispatch_id, team_id, lat, lng, accuracy_m, heading)
      values (d.id, d.team_id, p_lat, p_lng, p_accuracy_m, case when p_heading between 0 and 360 then p_heading end);
    delete from team_positions where at < now() - interval '30 days';   -- PDPA (R4.2)
  end if;
  return jsonb_build_object('ok', true, 'at', now());
end $$;

-- ─── R3.8 mission link ────────────────────────────────────
-- the backend makes a random token, stores only its hash here and gives the token to the leader once
create or replace function set_mission_link(p_member_id uuid, p_dispatch_id uuid, p_token_hash text) returns void
language plpgsql security definer set search_path = public as $$
declare m members; d case_dispatches;
begin
  m := _active_member(p_member_id);
  select * into d from case_dispatches where id = p_dispatch_id for update;
  if not found then raise exception 'NOT_FOUND: dispatch not found'; end if;
  if d.team_id <> m.team_id then raise exception 'NOT_YOUR_TEAM: this job belongs to another unit'; end if;
  if d.status not in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem') then
    raise exception 'INVALID_STATE: the job is %', d.status;
  end if;
  update case_dispatches set mission_token_hash = p_token_hash, mission_revoked_at = null where id = d.id;
  insert into audit_log (action, actor_id, case_id, details)
    values ('mission_link', m.id, d.case_id, jsonb_build_object('dispatch_id', d.id, 'renewed', d.mission_token_hash is not null));
end $$;

-- read-only page for unit members without accounts. Personal data (phone, message) only while the job is open.
create or replace function mission_info(p_token_hash text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d case_dispatches; c cases; t teams;
begin
  select * into d from case_dispatches where mission_token_hash = p_token_hash and mission_revoked_at is null;
  if not found then raise exception 'NOT_FOUND: link not found'; end if;
  select * into c from cases where id = d.case_id;
  select * into t from teams where id = d.team_id;
  if d.status not in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem') then
    return jsonb_build_object('ended', true, 'message', 'งานนี้จบแล้ว', 'case_code', c.code, 'team', t.name,
                              'outcome', d.outcome, 'outcome_th', case when d.outcome is not null then _outcome_th(d.outcome) end);
  end if;
  return jsonb_build_object(
    'ended', false,
    'case', jsonb_build_object('code', c.code, 'status', c.status, 'hazard_type', c.hazard_type, 'urgency', c.urgency,
            'summary', c.summary, 'message', c.raw_message, 'people_count', c.people_count, 'vulnerable', to_jsonb(c.vulnerable),
            'address', c.address, 'lat', c.lat, 'lng', c.lng, 'reporter_type', c.reporter_type,
            'reporter_contact', c.reporter_contact, 'created_at', c.created_at),
    'team', jsonb_build_object('name', t.name, 'base_lat', t.lat, 'base_lng', t.lng),
    'job', jsonb_build_object('status', d.status, 'people', d.people, 'equipment', d.equipment,
            'label', _job_label(d.people, d.equipment), 'note', d.note, 'accepted_at', d.accepted_at,
            'en_route_at', d.en_route_at, 'on_scene_at', d.on_scene_at,
            'position', case when d.last_seen_at is not null then jsonb_build_object('lat', d.last_lat, 'lng', d.last_lng,
                             'accuracy_m', d.last_accuracy_m, 'at', d.last_seen_at) end),
    'other_units', coalesce((select jsonb_agg(jsonb_build_object('name', x.name, 'status', o.status))
                               from case_dispatches o join teams x on x.id = o.team_id
                              where o.case_id = c.id and o.id <> d.id
                                and o.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem')), '[]'));
end $$;

-- ─── R10 tracking page for the reporter ───────────────────
-- only the units on this case; live position only while their job is open; link ends 7 days after close
create or replace function track_case(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c cases;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'NOT_FOUND: link not found'; end if;
  select * into c from cases where track_token = p_token;
  if not found or (c.status = 'done' and c.closed_at < now() - interval '7 days') then
    raise exception 'NOT_FOUND: link not found or expired';
  end if;
  return jsonb_build_object(
    'code', c.code, 'status', c.status, 'hazard_type', c.hazard_type, 'created_at', c.created_at,
    'lat', c.lat, 'lng', c.lng, 'closed_at', c.closed_at,
    -- ได้รับแจ้ง → ส่งหน่วยแล้ว → หน่วยรับเรื่อง กำลังเดินทาง → ถึงแล้ว → ช่วยเหลือแล้ว (problem is not shown to the reporter)
    'step', case when c.status = 'done' then 5
                 when c.status in ('on_scene', 'transporting') then 4
                 when c.status in ('accepted', 'in_progress', 'problem') then 3
                 when c.status = 'dispatched' then 2 else 1 end,
    'outcome', c.outcome, 'outcome_th', case when c.outcome is not null then _outcome_th(c.outcome) end,
    'destination', c.destination,
    'units', coalesce((select jsonb_agg(jsonb_build_object(
        'name', t.name, 'kind', t.kind,
        'status', case when d.status = 'problem' then case when d.on_scene_at is not null then 'on_scene' else 'en_route' end
                       else d.status end,
        'base', case when t.lat is not null then jsonb_build_object('lat', t.lat, 'lng', t.lng) end,
        'position', case when d.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem') and d.last_seen_at is not null
                         then jsonb_build_object('lat', d.last_lat, 'lng', d.last_lng, 'at', d.last_seen_at) end,
        'accepted_at', d.accepted_at, 'on_scene_at', d.on_scene_at, 'completed_at', d.completed_at)
        order by d.accepted_at)
      from case_dispatches d join teams t on t.id = d.team_id
     where d.case_id = c.id and d.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem', 'completed')), '[]'));
end $$;

-- ─── R1 map + side panel ──────────────────────────────────
create or replace function command_overview(p_member_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members;
begin
  m := _active_member(p_member_id);
  return jsonb_build_object(
    'center', (select jsonb_build_object('id', id, 'name', name, 'authority', authority, 'area_name', area_name)
                 from command_centers where id = m.command_center_id),
    'self_accept_allowed', (select self_accept_allowed from dispatch_settings where id = 1),
    'cases', coalesce((select jsonb_object_agg(s.status, s.n)
                         from (select status, count(*) as n from cases
                                where merged_into is null and command_center_id = m.command_center_id group by status) s), '{}'),
    'problems', (select count(*) from case_dispatches d join teams t on t.id = d.team_id
                  where d.status = 'problem' and t.command_center_id = m.command_center_id),
    'overdue_offers', coalesce((select jsonb_agg(jsonb_build_object('dispatch_id', d.id, 'case_id', d.case_id, 'team', t.name,
                                  'respond_by', d.respond_by))
                                 from case_dispatches d join teams t on t.id = d.team_id
                                where d.status = 'offered' and d.respond_by < now() and t.command_center_id = m.command_center_id), '[]'),
    'teams', coalesce((select jsonb_agg(jsonb_build_object(
        'id', t.id, 'name', t.name, 'org_name', t.org_name, 'kind', t.kind, 'zone', t.zone, 'status', t.status,
        'lat', t.lat, 'lng', t.lng, 'capabilities', to_jsonb(t.capabilities),
        'members_active', (select count(*) from members x where x.team_id = t.id and x.active),
        'capacity', _capacity(t.id),
        'equipment', _equipment_left(t.id),
        'people_out', (select coalesce(sum(d.people), 0) from case_dispatches d
                        where d.team_id = t.id and d.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem')),
        'jobs', (select coalesce(jsonb_agg(jsonb_build_object(
                    'dispatch_id', d.id, 'case_id', d.case_id, 'case_code', c.code, 'case_summary', c.summary,
                    'status', d.status, 'self_pick', d.self_pick, 'people', d.people, 'equipment', d.equipment,
                    'label', _job_label(d.people, d.equipment), 'status_note', d.status_note,
                    'respond_by', d.respond_by, 'updated_at', d.updated_at,
                    'position', case when d.last_seen_at is not null then jsonb_build_object('lat', d.last_lat, 'lng', d.last_lng,
                                     'at', d.last_seen_at) end)
                    order by d.created_at), '[]')
                   from case_dispatches d join cases c on c.id = d.case_id
                  where d.team_id = t.id and d.status in ('requested', 'offered', 'accepted', 'en_route', 'on_scene', 'transporting', 'problem'))
      ) order by t.name) from teams t where t.kind <> 'command' and t.command_center_id = m.command_center_id), '[]'));
end $$;

-- capacity for a list of units (teams-eta adds it to each row)
create or replace function team_capacity(p_member_id uuid, p_team_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members;
begin
  m := _active_member(p_member_id);
  return coalesce((select jsonb_object_agg(t.id, _capacity(t.id)) from teams t where t.id = any(p_team_ids)), '{}');
end $$;

-- ─── R6b destinations ─────────────────────────────────────
create or replace function upsert_destination(p_dispatcher_id uuid, p_id uuid, p_name text, p_kind text,
                                              p_lat double precision, p_lng double precision, p_phone text,
                                              p_capacity integer, p_status text, p_status_note text) returns destinations
language plpgsql security definer set search_path = public as $$
declare o members; v destinations; v_old destinations;
begin
  o := _operator(p_dispatcher_id);
  if p_id is null then
    if length(trim(coalesce(p_name, ''))) = 0 or p_kind is null then raise exception 'VALIDATION: name and kind are required'; end if;
    insert into destinations (command_center_id, name, kind, lat, lng, phone, capacity, status, status_note, created_by)
      values (o.command_center_id, trim(p_name), p_kind, p_lat, p_lng, nullif(trim(coalesce(p_phone, '')), ''), p_capacity,
              coalesce(p_status, 'open'), nullif(trim(coalesce(p_status_note, '')), ''), o.id)
      returning * into v;
  else
    select * into v_old from destinations where id = p_id and command_center_id = o.command_center_id for update;
    if not found then raise exception 'NOT_FOUND: destination not found'; end if;
    update destinations
       set name = coalesce(nullif(trim(coalesce(p_name, '')), ''), name), kind = coalesce(p_kind, kind),
           lat = coalesce(p_lat, lat), lng = coalesce(p_lng, lng), phone = coalesce(nullif(trim(coalesce(p_phone, '')), ''), phone),
           capacity = coalesce(p_capacity, capacity), status = coalesce(p_status, status),
           status_note = case when p_status is not null then nullif(trim(coalesce(p_status_note, '')), '') else status_note end,
           updated_at = now()
     where id = p_id returning * into v;
  end if;
  insert into audit_log (action, actor_id, details)
    values (case when p_id is null then 'destination_add' else 'destination_update' end, o.id,
            jsonb_build_object('destination_id', v.id, 'name', v.name, 'status', v.status, 'old_status', v_old.status));
  return v;
end $$;

-- list with how many people were sent there today (Thai day)
create or replace function list_destinations(p_member_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members;
begin
  m := _active_member(p_member_id);
  return coalesce((select jsonb_agg(to_jsonb(x) || jsonb_build_object(
      'people_today', (select coalesce(sum(d.people_helped), 0) from case_dispatches d
                        where d.destination_id = x.id and d.status = 'completed'
                          and d.completed_at >= date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok'))
      order by x.status = 'closed', x.kind, x.name)
    from destinations x where x.command_center_id = m.command_center_id), '[]');
end $$;

-- ─── R7a daily summary (dispatcher). No phone numbers or LINE ids (R7a.6). ──
create or replace function report_summary(p_member_id uuid, p_from timestamptz, p_to timestamptz, p_team_id uuid,
                                          p_hazard hazard_type) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare o members;
begin
  o := _operator(p_member_id);
  return (
    with cs as (
      select c.* from cases c
       where c.command_center_id = o.command_center_id and c.created_at >= p_from and c.created_at < p_to
         and (p_hazard is null or c.hazard_type = p_hazard)
         and (p_team_id is null or exists (select 1 from case_dispatches d where d.case_id = c.id and d.team_id = p_team_id))),
    jobs as (
      select d.*, cs.created_at as case_created_at from case_dispatches d join cs on cs.id = d.case_id
       where p_team_id is null or d.team_id = p_team_id),
    problems as (
      select (a.details->>'dispatch_id')::uuid as dispatch_id from audit_log a
       where a.action = 'dispatch_status' and a.details->>'new' = 'problem' and a.case_id in (select id from cs))
    select jsonb_build_object(
      'from', p_from, 'to', p_to, 'generated_at', now(), 'printed_by', o.name,
      'center', (select name from command_centers where id = o.command_center_id),
      'totals', jsonb_build_object(
        'received', (select count(*) from cs),
        'taken', (select count(*) from cs where merged_into is null and status not in ('pending', 'dispatched')),
        'waiting', (select count(*) from cs where merged_into is null and status in ('pending', 'dispatched')),
        'in_progress', (select count(*) from cs where merged_into is null
                         and status in ('accepted', 'in_progress', 'on_scene', 'transporting', 'problem')),
        'closed', (select count(*) from cs where status = 'done'),
        'merged', (select count(*) from cs where merged_into is not null),
        'people_helped', (select coalesce(sum(people_helped), 0) from cs where status = 'done')),
      'by_outcome', coalesce((select jsonb_object_agg(outcome, n) from (select outcome, count(*) n from cs
                               where status = 'done' and outcome is not null group by outcome) x), '{}'),
      'by_hazard', coalesce((select jsonb_object_agg(hazard_type, n) from (select hazard_type, count(*) n from cs group by hazard_type) x), '{}'),
      'by_urgency', coalesce((select jsonb_object_agg(urgency, n) from (select urgency, count(*) n from cs group by urgency) x), '{}'),
      'by_unit', coalesce((select jsonb_agg(u order by u->>'team') from (
          select jsonb_build_object(
            'team_id', t.id, 'team', t.name,
            'taken', count(*) filter (where j.accepted_at is not null),
            'dispatched', count(*) filter (where j.accepted_at is not null and not j.self_pick),
            'self_picked', count(*) filter (where j.accepted_at is not null and j.self_pick),
            'declined', count(*) filter (where j.status = 'declined'),
            'problems', count(*) filter (where j.id in (select dispatch_id from problems)),
            'avg_min_report_to_accept', round(avg(extract(epoch from j.accepted_at - j.case_created_at) / 60)::numeric, 1),
            'avg_min_accept_to_arrive', round(avg(extract(epoch from j.on_scene_at - j.accepted_at) / 60)::numeric, 1)) as u
            from jobs j join teams t on t.id = j.team_id group by t.id, t.name) x), '[]'),
      -- open at the time of printing, whatever the date range (R7a.2), so the next shift knows what is left
      'open_cases', coalesce((select jsonb_agg(jsonb_build_object(
          'code', c.code, 'created_at', c.created_at, 'hazard_type', c.hazard_type, 'urgency', c.urgency, 'status', c.status,
          'units', (select coalesce(jsonb_agg(t.name), '[]') from case_dispatches d join teams t on t.id = d.team_id
                     where d.case_id = c.id and d.status in ('offered', 'accepted', 'en_route', 'on_scene', 'transporting', 'problem')))
          order by c.urgency desc, c.created_at)
        from cases c where c.command_center_id = o.command_center_id and c.merged_into is null and c.status <> 'done'), '[]'))
  );
end $$;

-- ─── grants: backend (service role) only ──────────────────
revoke execute on function
  _pilot_center(), _item_th(text), _capacity(uuid), _job_label(integer, jsonb), _sync_case_status(uuid),
  register_unit(uuid, text, text, text, text, integer, jsonb, text[], double precision, double precision, text, text, text),
  set_team_counts(uuid, uuid, integer, jsonb, text, text), decline_dispatch(uuid, uuid, text, text),
  accept_case(uuid, uuid, integer, jsonb),
  complete_dispatch(uuid, uuid, text, uuid, text, double precision, double precision, integer, text),
  report_location(uuid, uuid, double precision, double precision, integer, integer),
  set_mission_link(uuid, uuid, text), mission_info(text), track_case(text), team_capacity(uuid, uuid[]),
  upsert_destination(uuid, uuid, text, text, double precision, double precision, text, integer, text, text),
  list_destinations(uuid), report_summary(uuid, timestamptz, timestamptz, uuid, hazard_type)
  from public, anon, authenticated;
grant execute on function
  register_unit(uuid, text, text, text, text, integer, jsonb, text[], double precision, double precision, text, text, text),
  set_team_counts(uuid, uuid, integer, jsonb, text, text), decline_dispatch(uuid, uuid, text, text),
  accept_case(uuid, uuid, integer, jsonb),
  complete_dispatch(uuid, uuid, text, uuid, text, double precision, double precision, integer, text),
  report_location(uuid, uuid, double precision, double precision, integer, integer),
  set_mission_link(uuid, uuid, text), mission_info(text), track_case(text), team_capacity(uuid, uuid[]),
  upsert_destination(uuid, uuid, text, text, double precision, double precision, text, integer, text, text),
  list_destinations(uuid), report_summary(uuid, timestamptz, timestamptz, uuid, hazard_type)
  to service_role;
-- _pilot_center() is used as a column default: inserts by the service role need it
grant execute on function _pilot_center() to service_role;
