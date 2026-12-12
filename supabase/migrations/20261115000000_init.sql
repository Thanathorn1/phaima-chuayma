-- ภัยมา-ช่วยมา (RescueLink) — initial schema. Owner: อั้ม (02).
-- Naming follows lib/types.ts on feat/aum-supabase-setup (teams, case_units.team_id).
-- Writes go through the NestJS backend (service role) calling the functions below.
-- Clients (dashboard) read with their own JWT under RLS and subscribe with Realtime.

-- ─── Enums ────────────────────────────────────────────────
create type hazard_type       as enum ('flood', 'earthquake', 'wildfire', 'landslide', 'storm', 'other');
create type case_status       as enum ('pending', 'accepted', 'in_progress', 'done');
create type team_status       as enum ('available', 'busy', 'offline');
create type unit_role         as enum ('lead', 'support');
create type member_role       as enum ('leader', 'member');
create type credibility_label as enum ('high', 'medium', 'needs_review');
create type reporter_type     as enum ('self', 'on_behalf');
create type source_channel    as enum ('line', 'web', 'sms', 'voice');

-- ─── Tables ───────────────────────────────────────────────
create table teams (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  zone         text,
  capabilities text[] not null default '{}',        -- e.g. {boat,stretcher}
  status       team_status not null default 'available',
  lat          double precision,
  lng          double precision,
  phone        text,
  created_at   timestamptz not null default now()
);

create table members (
  id           uuid primary key default gen_random_uuid(),
  team_id      uuid not null references teams(id),
  name         text not null,
  phone        text,
  role         member_role not null default 'member',
  auth_user_id uuid unique references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);

create table cases (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  hazard_type        hazard_type not null default 'other',
  status             case_status not null default 'pending',
  urgency            smallint not null default 3 check (urgency between 1 and 5),  -- from classify()
  urgency_score      smallint check (urgency_score between 0 and 100),             -- rule score, optional
  score_breakdown    jsonb,
  score_explanation  text,
  summary            text,
  lat                double precision,
  lng                double precision,
  address            text,
  people_count       integer check (people_count >= 0),
  vulnerable         text[] not null default '{}',
  reporter_type      reporter_type,
  reporter_contact   text,
  reporter_line_uid  text,
  credibility        credibility_label not null default 'needs_review',
  lead_team_id       uuid references teams(id),
  needs_backup       boolean not null default false,
  backup_reason      text,
  raw_message        text,
  closed_at          timestamptz
);
create index cases_status_idx on cases (status, urgency desc, created_at);

create table case_sources (
  id           uuid primary key default gen_random_uuid(),
  case_id      uuid not null references cases(id) on delete cascade,
  channel      source_channel not null,
  raw_message  text not null,
  line_user_id text,
  received_at  timestamptz not null default now()
);

create table case_units (
  id           uuid primary key default gen_random_uuid(),
  case_id      uuid not null references cases(id) on delete cascade,
  team_id      uuid not null references teams(id),
  role         unit_role not null,
  joined_by    uuid references members(id),
  assigned_at  timestamptz not null default now(),
  arrived_at   timestamptz,
  completed_at timestamptz,
  unique (case_id, team_id)
);
-- at most one lead per case
create unique index case_units_one_lead on case_units (case_id) where role = 'lead';

create table case_assignments (
  id          uuid primary key default gen_random_uuid(),
  case_id     uuid not null references cases(id) on delete cascade,
  member_id   uuid not null references members(id),
  team_id     uuid not null references teams(id),
  assigned_by uuid references members(id),
  assigned_at timestamptz not null default now(),
  unique (case_id, member_id)
);

create table case_updates (
  id         uuid primary key default gen_random_uuid(),
  case_id    uuid not null references cases(id) on delete cascade,
  member_id  uuid not null references members(id),
  team_id    uuid not null references teams(id),
  note       text not null check (length(note) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table audit_log (
  id         uuid primary key default gen_random_uuid(),
  action     text not null,
  actor_id   uuid references members(id),
  case_id    uuid references cases(id) on delete set null,
  details    jsonb,
  created_at timestamptz not null default now()
);

create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger cases_touch before update on cases for each row execute function touch_updated_at();

-- ─── Row Level Security ───────────────────────────────────
-- Signed-in staff can read. No insert/update/delete policies: all writes go through
-- the backend with the service role, which runs the checks in the functions below.
alter table teams            enable row level security;
alter table members          enable row level security;
alter table cases            enable row level security;
alter table case_sources     enable row level security;
alter table case_units       enable row level security;
alter table case_assignments enable row level security;
alter table case_updates     enable row level security;
alter table audit_log        enable row level security;

create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where auth_user_id = auth.uid())
$$;

create policy staff_read on teams            for select to authenticated using (is_staff());
create policy staff_read on members          for select to authenticated using (is_staff());
create policy staff_read on cases            for select to authenticated using (is_staff());
create policy staff_read on case_units       for select to authenticated using (is_staff());
create policy staff_read on case_assignments for select to authenticated using (is_staff());
create policy staff_read on case_updates     for select to authenticated using (is_staff());
-- case_sources (raw reporter data) and audit_log: no client access.

-- ─── Case actions (atomic, called by the backend only) ────
-- Errors are raised as 'CODE: message'; the backend maps CODE to HTTP status.

create or replace function _leader(p_member_id uuid) returns members
language plpgsql stable set search_path = public as $$
declare m members;
begin
  select * into m from members where id = p_member_id;
  if not found then raise exception 'NOT_FOUND: member not found'; end if;
  if m.role <> 'leader' then raise exception 'NOT_LEADER: only team leaders can do this'; end if;
  return m;
end $$;

create or replace function accept_case(p_case_id uuid, p_member_id uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases;
begin
  m := _leader(p_member_id);
  update cases set status = 'accepted', lead_team_id = m.team_id
   where id = p_case_id and status = 'pending'
  returning * into c;
  if not found then
    if exists (select 1 from cases where id = p_case_id) then
      raise exception 'ALREADY_TAKEN: case was already accepted';
    end if;
    raise exception 'NOT_FOUND: case not found';
  end if;
  insert into case_units (case_id, team_id, role, joined_by) values (c.id, m.team_id, 'lead', m.id);
  insert into audit_log (action, actor_id, case_id, details)
    values ('accept', m.id, c.id, jsonb_build_object('team_id', m.team_id));
  return c;
end $$;

create or replace function request_backup(p_case_id uuid, p_member_id uuid, p_note text) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases;
begin
  m := _leader(p_member_id);
  select * into c from cases where id = p_case_id for update;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  if c.lead_team_id is distinct from m.team_id then
    raise exception 'NOT_LEAD_TEAM: only the lead team leader can request backup';
  end if;
  if c.status not in ('accepted', 'in_progress') then
    raise exception 'INVALID_STATE: case is %', c.status;
  end if;
  update cases set needs_backup = true, backup_reason = p_note, status = 'in_progress'
   where id = p_case_id returning * into c;
  insert into audit_log (action, actor_id, case_id, details)
    values ('backup', m.id, c.id, jsonb_build_object('note', p_note));
  return c;
end $$;

create or replace function join_case(p_case_id uuid, p_member_id uuid) returns case_units
language plpgsql security definer set search_path = public as $$
declare m members; c cases; u case_units;
begin
  m := _leader(p_member_id);
  select * into c from cases where id = p_case_id for update;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  if not c.needs_backup or c.status not in ('accepted', 'in_progress') then
    raise exception 'NO_BACKUP_REQUEST: this case is not asking for backup';
  end if;
  begin
    insert into case_units (case_id, team_id, role, joined_by)
      values (c.id, m.team_id, 'support', m.id) returning * into u;
  exception when unique_violation then
    raise exception 'ALREADY_JOINED: your team is already on this case';
  end;
  insert into audit_log (action, actor_id, case_id, details)
    values ('join', m.id, c.id, jsonb_build_object('team_id', m.team_id));
  return u;
end $$;

create or replace function assign_member(p_case_id uuid, p_leader_id uuid, p_member_id uuid)
returns case_assignments
language plpgsql security definer set search_path = public as $$
declare l members; target members; a case_assignments;
begin
  l := _leader(p_leader_id);
  if not exists (select 1 from cases where id = p_case_id) then
    raise exception 'NOT_FOUND: case not found';
  end if;
  if not exists (select 1 from case_units where case_id = p_case_id and team_id = l.team_id) then
    raise exception 'NOT_IN_CASE: your team is not on this case';
  end if;
  select * into target from members where id = p_member_id;
  if not found then raise exception 'NOT_FOUND: member not found'; end if;
  if target.team_id <> l.team_id then
    raise exception 'NOT_IN_CASE: you can only assign members of your own team';
  end if;
  begin
    insert into case_assignments (case_id, member_id, team_id, assigned_by)
      values (p_case_id, target.id, target.team_id, l.id) returning * into a;
  exception when unique_violation then
    raise exception 'ALREADY_ASSIGNED: member is already assigned';
  end;
  update cases set status = 'in_progress' where id = p_case_id and status = 'accepted';
  insert into audit_log (action, actor_id, case_id, details)
    values ('assign', l.id, p_case_id, jsonb_build_object('member_id', target.id));
  return a;
end $$;

create or replace function add_case_update(p_case_id uuid, p_member_id uuid, p_note text) returns case_updates
language plpgsql security definer set search_path = public as $$
declare m members; u case_updates;
begin
  select * into m from members where id = p_member_id;
  if not found then raise exception 'NOT_FOUND: member not found'; end if;
  if not exists (select 1 from cases where id = p_case_id) then
    raise exception 'NOT_FOUND: case not found';
  end if;
  if not exists (select 1 from case_units where case_id = p_case_id and team_id = m.team_id) then
    raise exception 'NOT_IN_CASE: your team is not on this case';
  end if;
  insert into case_updates (case_id, member_id, team_id, note)
    values (p_case_id, m.id, m.team_id, p_note) returning * into u;
  return u;
end $$;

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
  insert into audit_log (action, actor_id, case_id) values ('close', m.id, c.id);
  return c;
end $$;

-- The functions take a member id as a parameter, so clients must never call them directly.
revoke execute on function _leader(uuid), accept_case(uuid, uuid), request_backup(uuid, uuid, text),
  join_case(uuid, uuid), assign_member(uuid, uuid, uuid), add_case_update(uuid, uuid, text),
  close_case(uuid, uuid) from public, anon, authenticated;
grant execute on function accept_case(uuid, uuid), request_backup(uuid, uuid, text),
  join_case(uuid, uuid), assign_member(uuid, uuid, uuid), add_case_update(uuid, uuid, text),
  close_case(uuid, uuid) to service_role;

-- ─── Realtime ─────────────────────────────────────────────
alter publication supabase_realtime add table cases, case_units, case_updates;
