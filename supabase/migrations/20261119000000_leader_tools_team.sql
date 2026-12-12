-- Leader tools R1 (manage own team) + R2 (add a member with a one-time join code).
-- Spec: .kiro/specs/leader-tools/requirements.md (main). Same pattern as init: every write is a function the
-- backend calls with the service role; the leader check is inside SQL; every change goes to audit_log.
--
-- Join codes: the backend makes a random 6-digit code, sends only its SHA-256 here and shows the code to the
-- leader once. The leader never sees or sets a password: the member picks email + password at POST /api/join.

-- ─── columns ──────────────────────────────────────────────
alter table teams   add column code_prefix text unique;           -- e.g. CM-A, used in member codes
alter table members add column code   text unique,                -- e.g. CM-A-03, said on the radio
                    add column active boolean not null default true;

-- ─── tables (backend only: RLS on, no policy) ─────────────
create table member_invites (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references members(id) on delete cascade,
  code_hash   text not null check (code_hash ~ '^[0-9a-f]{64}$'),
  created_by  uuid references members(id),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  used_at     timestamptz,
  revoked_at  timestamptz
);
-- a live code must be unique so it points at exactly one member
create unique index member_invites_live_hash on member_invites (code_hash) where used_at is null and revoked_at is null;
create index member_invites_member_idx on member_invites (member_id);
alter table member_invites enable row level security;

-- POST /api/join is public: count attempts per (hashed) IP to stop code guessing
create table join_attempts (
  id      bigint generated always as identity primary key,
  ip_hash text not null,
  at      timestamptz not null default now()
);
create index join_attempts_ip_idx on join_attempts (ip_hash, at);
create index join_attempts_at_idx on join_attempts (at);
alter table join_attempts enable row level security;

-- ─── inactive members lose access ─────────────────────────
-- dashboard reads Supabase directly under RLS: an inactive member must not pass is_staff()
create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where auth_user_id = auth.uid() and active)
$$;

create or replace function _leader(p_member_id uuid) returns members
language plpgsql stable set search_path = public as $$
declare m members;
begin
  select * into m from members where id = p_member_id;
  if not found then raise exception 'NOT_FOUND: member not found'; end if;
  if not m.active then raise exception 'MEMBER_INACTIVE: this member has been deactivated'; end if;
  if m.role <> 'leader' then raise exception 'NOT_LEADER: only team leaders can do this'; end if;
  return m;
end $$;

-- ─── member codes ─────────────────────────────────────────
-- Team prefix: region + letter in order of first use (CM-A, CM-B, … / BK-A for Bangkok zones).
create or replace function _team_prefix(p_team_id uuid) returns text
language plpgsql set search_path = public as $$
declare t teams; n int; region text; letters text;
begin
  select * into t from teams where id = p_team_id for update;  -- also serialises member codes of this team
  if not found then raise exception 'NOT_FOUND: team not found'; end if;
  if t.code_prefix is not null then return t.code_prefix; end if;
  region := case when coalesce(t.zone, '') like 'กทม%' then 'BK' else 'CM' end;
  select count(*) into n from teams where code_prefix like region || '-%';
  letters := case when n < 26 then chr(65 + n) else chr(64 + n / 26) || chr(65 + n % 26) end;
  update teams set code_prefix = region || '-' || letters where id = t.id;
  return region || '-' || letters;
end $$;

create or replace function _next_member_code(p_team_id uuid) returns text
language plpgsql set search_path = public as $$
declare p text; n int;
begin
  p := _team_prefix(p_team_id);
  select coalesce(max(substring(code from '-(\d+)$')::int), 0) + 1 into n
    from members where team_id = p_team_id and code like p || '-%';
  return p || '-' || lpad(n::text, 2, '0');
end $$;

-- existing members get a code too (in the order they were created)
do $$
declare r record;
begin
  for r in select id, team_id from members where code is null order by created_at, id loop
    update members set code = _next_member_code(r.team_id) where id = r.id;
  end loop;
end $$;

-- ─── invites ──────────────────────────────────────────────
create or replace function _new_invite(p_member_id uuid, p_by uuid, p_code_hash text) returns member_invites
language plpgsql set search_path = public as $$
declare inv member_invites;
begin
  -- the old code stops working
  update member_invites set revoked_at = now()
   where member_id = p_member_id and used_at is null and revoked_at is null;
  -- an expired code with the same digits must not block the new one
  update member_invites set revoked_at = now()
   where code_hash = p_code_hash and used_at is null and revoked_at is null and expires_at < now();
  begin
    insert into member_invites (member_id, code_hash, created_by, expires_at)
      values (p_member_id, p_code_hash, p_by, now() + interval '24 hours')
      returning * into inv;
  exception when unique_violation then
    raise exception 'CODE_COLLISION: join code clash, try again';
  end;
  return inv;
end $$;

-- R2: leader adds a member to their own team → member row + first join code
create or replace function add_member(p_leader_id uuid, p_name text, p_phone text, p_role member_role, p_code_hash text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare l members; m members; inv member_invites;
begin
  l := _leader(p_leader_id);
  if length(trim(coalesce(p_name, ''))) = 0 then raise exception 'VALIDATION: name is required'; end if;
  insert into members (team_id, name, phone, role, code)
    values (l.team_id, trim(p_name), nullif(trim(coalesce(p_phone, '')), ''), coalesce(p_role, 'member'),
            _next_member_code(l.team_id))
    returning * into m;
  inv := _new_invite(m.id, l.id, p_code_hash);
  insert into audit_log (action, actor_id, details)
    values ('member_add', l.id, jsonb_build_object('member_id', m.id, 'code', m.code, 'role', m.role));
  return jsonb_build_object('member', to_jsonb(m), 'join_expires_at', inv.expires_at);
end $$;

-- R2: new join code for a member who has not joined yet
create or replace function regenerate_invite(p_leader_id uuid, p_member_id uuid, p_code_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l members; m members; inv member_invites;
begin
  l := _leader(p_leader_id);
  select * into m from members where id = p_member_id and team_id = l.team_id for update;
  if not found then raise exception 'NOT_FOUND: member not found in your team'; end if;
  if m.auth_user_id is not null then raise exception 'INVALID_STATE: member already has a login'; end if;
  if not m.active then raise exception 'INVALID_STATE: member is deactivated'; end if;
  inv := _new_invite(m.id, l.id, p_code_hash);
  insert into audit_log (action, actor_id, details)
    values ('invite_regenerate', l.id, jsonb_build_object('member_id', m.id));
  return jsonb_build_object('join_expires_at', inv.expires_at);
end $$;

-- POST /api/join, step 1 (before the auth user is created): is this code usable?
create or replace function check_invite(p_code_hash text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare inv member_invites; m members;
begin
  select * into inv from member_invites where code_hash = p_code_hash and used_at is null and revoked_at is null;
  if not found then raise exception 'INVALID_CODE: join code is wrong or already used'; end if;
  if inv.expires_at < now() then raise exception 'CODE_EXPIRED: join code expired, ask your leader for a new one'; end if;
  select * into m from members where id = inv.member_id;
  if not m.active or m.auth_user_id is not null then raise exception 'INVALID_CODE: join code is wrong or already used'; end if;
  return m.id;
end $$;

-- POST /api/join, step 2: use the code once and link the new auth user
create or replace function redeem_invite(p_code_hash text, p_auth_user_id uuid) returns members
language plpgsql security definer set search_path = public as $$
declare inv member_invites; m members;
begin
  select * into inv from member_invites
   where code_hash = p_code_hash and used_at is null and revoked_at is null
   for update;
  if not found then raise exception 'INVALID_CODE: join code is wrong or already used'; end if;
  if inv.expires_at < now() then raise exception 'CODE_EXPIRED: join code expired, ask your leader for a new one'; end if;
  update members set auth_user_id = p_auth_user_id
   where id = inv.member_id and auth_user_id is null and active
   returning * into m;
  if not found then raise exception 'INVALID_CODE: join code is wrong or already used'; end if;
  update member_invites set used_at = now() where id = inv.id;
  insert into audit_log (action, actor_id, details) values ('member_join', m.id, jsonb_build_object('member_id', m.id));
  return m;
end $$;

-- at most 10 tries per IP and 200 tries overall per 15 minutes (6-digit codes, 24 h life)
create or replace function join_throttle(p_ip_hash text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from join_attempts where ip_hash = p_ip_hash and at > now() - interval '15 minutes') >= 10
     or (select count(*) from join_attempts where at > now() - interval '15 minutes') >= 200 then
    raise exception 'RATE_LIMITED: too many attempts, wait 15 minutes';
  end if;
  insert into join_attempts (ip_hash) values (p_ip_hash);
  delete from join_attempts where at < now() - interval '1 day';
end $$;

-- R2.3: deactivate (no hard delete) / change role / phone — own team only
create or replace function set_member(p_leader_id uuid, p_member_id uuid, p_active boolean, p_role member_role,
                                      p_set_phone boolean, p_phone text) returns members
language plpgsql security definer set search_path = public as $$
declare l members; old members; m members;
begin
  l := _leader(p_leader_id);
  select * into old from members where id = p_member_id and team_id = l.team_id for update;
  if not found then raise exception 'NOT_FOUND: member not found in your team'; end if;
  if old.id = l.id and (p_active is false or p_role = 'member') then
    raise exception 'INVALID_STATE: you cannot deactivate or demote yourself';
  end if;
  update members
     set active = coalesce(p_active, active),
         role   = coalesce(p_role, role),
         phone  = case when p_set_phone then nullif(trim(coalesce(p_phone, '')), '') else phone end
   where id = old.id
   returning * into m;
  if not m.active then
    update member_invites set revoked_at = now() where member_id = m.id and used_at is null and revoked_at is null;
  end if;
  -- no phone number in the log (PDPA): only whether it changed
  insert into audit_log (action, actor_id, details)
    values ('member_update', l.id, jsonb_build_object(
      'member_id', m.id,
      'active', jsonb_build_object('old', old.active, 'new', m.active),
      'role', jsonb_build_object('old', old.role, 'new', m.role),
      'phone_changed', old.phone is distinct from m.phone));
  return m;
end $$;

-- R1: leader edits own team (status, capabilities, base location). Warns, never blocks (R1.4).
create or replace function update_team(p_leader_id uuid, p_status team_status, p_capabilities text[],
                                       p_set_location boolean, p_lat double precision, p_lng double precision)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare l members; old teams; t teams; w jsonb;
begin
  l := _leader(p_leader_id);
  select * into old from teams where id = l.team_id for update;
  update teams
     set status       = coalesce(p_status, status),
         -- null = not sent; '{}' = clear all (array_agg of nothing is null, hence the inner coalesce)
         capabilities = case when p_capabilities is null then capabilities
                             else coalesce((select array_agg(distinct c order by c) from unnest(p_capabilities) c), '{}') end,
         lat          = case when p_set_location then p_lat else lat end,
         lng          = case when p_set_location then p_lng else lng end
   where id = old.id
   returning * into t;

  -- open cases of this team that needed a capability the team just removed
  select coalesce(jsonb_agg(jsonb_build_object('case_id', x.id, 'summary', x.summary, 'missing', to_jsonb(x.missing))), '[]')
    into w
    from (select c.id, c.summary,
                 array(select unnest(hp.required_capabilities)
                       intersect select unnest(old.capabilities)
                       except select unnest(t.capabilities)) as missing
            from cases c
            join case_units u on u.case_id = c.id and u.team_id = t.id
            join hazard_profiles hp on hp.hazard_type = c.hazard_type
           where c.status in ('accepted', 'in_progress')) x
   where cardinality(x.missing) > 0;

  insert into audit_log (action, actor_id, details)
    values ('team_update', l.id, jsonb_build_object(
      'team_id', t.id,
      'status', jsonb_build_object('old', old.status, 'new', t.status),
      'capabilities', jsonb_build_object('old', to_jsonb(old.capabilities), 'new', to_jsonb(t.capabilities)),
      'location', jsonb_build_object('old', jsonb_build_array(old.lat, old.lng), 'new', jsonb_build_array(t.lat, t.lng))));
  return jsonb_build_object('team', to_jsonb(t), 'warnings', w);
end $$;

-- ─── grants: backend (service role) only ──────────────────
revoke execute on function _team_prefix(uuid), _next_member_code(uuid), _new_invite(uuid, uuid, text),
  add_member(uuid, text, text, member_role, text), regenerate_invite(uuid, uuid, text), check_invite(text),
  redeem_invite(text, uuid), join_throttle(text), set_member(uuid, uuid, boolean, member_role, boolean, text),
  update_team(uuid, team_status, text[], boolean, double precision, double precision)
  from public, anon, authenticated;
grant execute on function add_member(uuid, text, text, member_role, text), regenerate_invite(uuid, uuid, text),
  check_invite(text), redeem_invite(text, uuid), join_throttle(text),
  set_member(uuid, uuid, boolean, member_role, boolean, text),
  update_team(uuid, team_status, text[], boolean, double precision, double precision)
  to service_role;
