-- 28 Nov 2026 (Aum's part): area names, out-of-area flag, super admin, admin account functions.
-- Contract: backend/FRONTEND_GUIDE.md 8e. Existing cases are not moved and cases.updated_at is not touched.

-- ─── 1. area_name in the short form: "อ.เมืองสุพรรณบุรี จ.สุพรรณบุรี" / "จ.เชียงใหม่" ──────────────
create or replace function _short_area_name() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.area_name is not null then
    new.area_name := btrim(regexp_replace(regexp_replace(new.area_name, 'อำเภอ\s*', 'อ.', 'g'), 'จังหวัด\s*', 'จ.', 'g'));
  end if;
  return new;
end $$;
drop trigger if exists command_centers_area_name on command_centers;
create trigger command_centers_area_name before insert or update of area_name on command_centers
  for each row execute function _short_area_name();
update command_centers set area_name = area_name where area_name ~ 'อำเภอ|จังหวัด';

-- Chiang Mai province boundary for the pilot centre (OpenStreetMap relation 1908771, © OpenStreetMap contributors, ODbL,
-- simplified ~2 km). Without it every Chiang Mai case would be flagged "out of area".
update command_centers set boundary = '{"type":"Polygon","coordinates":[[[98.0080391,17.921877],[98.0878632,17.8083707],[98.1472129,17.7766067],[98.1453108,17.6831638],[98.0892146,17.6371783],[98.131235,17.5467436],[98.3020648,17.5680533],[98.3296847,17.4695718],[98.3222679,17.4166506],[98.2916029,17.4078673],[98.3341172,17.3479292],[98.3274877,17.3041785],[98.3915355,17.2422838],[98.5749071,17.2848493],[98.5373709,17.3622204],[98.55765,17.4266064],[98.5179797,17.4800331],[98.5276009,17.5368341],[98.5781112,17.5753662],[98.531884,17.6214019],[98.4912492,17.8118425],[98.6238339,17.7771108],[98.669114,17.8345414],[98.6853752,17.790962],[98.7846263,17.8325609],[98.8017965,17.795958],[98.8704778,17.8500198],[98.8327767,17.9882806],[98.7769087,18.0005667],[98.8135577,18.078689],[98.7754259,18.2496984],[98.6724959,18.310098],[98.7038452,18.3335224],[98.6939728,18.4190083],[98.9341122,18.5420352],[99.0099287,18.6732848],[99.0651942,18.659683],[99.1514067,18.7081287],[99.1899016,18.7051362],[99.2338602,18.6510892],[99.2175075,18.5920092],[99.2963256,18.5369644],[99.3534544,18.5793823],[99.3270748,18.6848059],[99.371475,18.7534203],[99.3504477,18.8362399],[99.391414,18.8843357],[99.3760519,18.9734446],[99.4018034,19.0001482],[99.3045739,19.1825046],[99.3429798,19.2678368],[99.2945116,19.4951859],[99.3262497,19.5391099],[99.2579856,19.6495944],[99.3597996,19.726301],[99.380374,19.8102258],[99.4199079,19.8140391],[99.3821021,19.8912999],[99.505188,20.0537034],[99.4911901,20.0790347],[99.5700209,20.1225609],[99.510568,20.147538],[99.498172,20.116223],[99.400289,20.085991],[99.2105341,20.132497],[99.0777594,20.1019895],[99.014707,19.7937356],[98.911421,19.7617132],[98.839148,19.813561],[98.778854,19.75279],[98.711406,19.76881],[98.589957,19.71583],[98.566032,19.672076],[98.510324,19.717512],[98.467458,19.694588],[98.5951745,19.4897279],[98.5730032,19.3872536],[98.6049449,19.2797704],[98.5679644,19.2099314],[98.6382981,19.1546517],[98.6489884,19.0810549],[98.5419155,19.0262044],[98.4396087,19.0485639],[98.4202153,19.0272229],[98.3527211,19.0912105],[98.3418025,19.1516252],[98.2431192,19.1535014],[98.250904,19.1091406],[98.1844085,19.0317513],[98.1718255,18.9481864],[98.0784022,18.8213908],[98.0925738,18.7769768],[98.1218376,18.7759986],[98.0937035,18.738305],[98.1054345,18.6486193],[98.1827639,18.6252187],[98.2369502,18.5680214],[98.1224495,18.5025663],[98.0739894,18.429676],[98.2081665,18.3075668],[98.1383869,18.281156],[98.1760584,18.1920766],[98.165417,18.1193679],[98.2893636,18.0749409],[98.246195,17.9896198],[98.1615897,17.9704539],[98.1436246,17.9354053],[98.0899929,17.9633421],[98.0080391,17.921877]]]}'::jsonb
 where id = _pilot_center() and boundary is null;

-- ─── 2. cases.out_of_area: no pin, or the pin is inside no centre's boundary ───────────────────────
alter table cases add column if not exists out_of_area boolean not null default false;

create or replace function _boundary_center(p_lat double precision, p_lng double precision) returns uuid
language sql stable set search_path = public as $$
  select id from command_centers
   where boundary is not null and _point_in_geojson(p_lat, p_lng, boundary)
   order by created_at limit 1
$$;
revoke all on function _boundary_center(double precision, double precision) from public, anon, authenticated;

-- same routing as 26 Nov (boundary first, then the centre of the nearest unit, else the pilot) + the out_of_area flag.
-- The case is never dropped: out_of_area only tells the dispatcher that no centre owns the spot.
create or replace function _route_case_to_center() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_to uuid;
begin
  if new.lat is null or new.lng is null then
    new.out_of_area := true;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.lat is not distinct from old.lat and new.lng is not distinct from old.lng then return new; end if;
    if new.status <> 'pending' or exists (select 1 from case_dispatches d where d.case_id = new.id) then return new; end if;
  end if;
  new.out_of_area := _boundary_center(new.lat, new.lng) is null;
  -- only move what was left at the default: a centre set on purpose (or by a person) is kept
  if new.command_center_id is not null and new.command_center_id <> _pilot_center()
     and (tg_op = 'INSERT' or new.command_center_id is distinct from old.command_center_id) then
    return new;
  end if;
  v_to := _center_for_point(new.lat, new.lng);
  if v_to is null or v_to = new.command_center_id then return new; end if;
  if tg_op = 'UPDATE' then
    insert into audit_log (action, case_id, details)
      values ('case_reroute', new.id, jsonb_build_object('from', new.command_center_id, 'to', v_to, 'reason', 'pin moved'));
  end if;
  new.command_center_id := v_to;
  return new;
end $$;
revoke all on function _route_case_to_center() from public, anon, authenticated;

-- ─── 3. super admin: only the dev team. Not a role of the staff tables, so no staff screen can reach it ─────────
create table if not exists super_admins (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  note text,
  created_at timestamptz not null default now()
);
alter table super_admins enable row level security;   -- no policy: only the backend (service role) reads it
revoke all on super_admins from anon, authenticated;

-- ─── 4. admin account functions (called by the backend only, after the super admin check) ───────────────────
create or replace function admin_add_member(p_center_id uuid, p_team_id uuid, p_name text, p_phone text, p_role member_role,
                                            p_code_hash text, p_auth_user_id uuid, p_actor text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c command_centers; t teams; m members; inv member_invites; v_phone text; v_team uuid;
begin
  select * into c from command_centers where id = p_center_id;
  if not found then raise exception 'NOT_FOUND: command centre not found'; end if;
  if p_role is null then raise exception 'VALIDATION: role is required'; end if;
  if length(trim(coalesce(p_name, ''))) = 0 or length(trim(p_name)) > 80 then raise exception 'VALIDATION: name is required (80 characters at most)'; end if;
  v_phone := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  if v_phone is not null and v_phone !~ '^\d{9,10}$' then raise exception 'VALIDATION: phone must have 9-10 digits'; end if;
  if p_role = 'dispatcher' then
    if v_phone is null and p_auth_user_id is null then
      raise exception 'VALIDATION: a กอ.ปภ. account needs a phone number, or an email and a password';
    end if;
    select id into v_team from teams where kind = 'command' and command_center_id = c.id limit 1;
    if v_team is null then
      insert into teams (name, kind, status, capabilities, command_center_id)
        values (c.name, 'command', 'available', '{}', c.id) returning id into v_team;
    end if;
  else
    if p_team_id is null then raise exception 'VALIDATION: choose a unit'; end if;
    select * into t from teams where id = p_team_id and command_center_id = c.id and kind <> 'command';
    if not found then raise exception 'NOT_FOUND: unit not found in this centre'; end if;
    if v_phone is null then raise exception 'VALIDATION: phone is required'; end if;
    v_team := t.id;
  end if;
  if v_phone is not null and exists (select 1 from members x where regexp_replace(coalesce(x.phone, ''), '\D', '', 'g') = v_phone) then
    raise exception 'PHONE_TAKEN: this phone number already has an account';
  end if;
  insert into members (team_id, name, phone, role, code, auth_user_id, command_center_id)
    values (v_team, trim(p_name), v_phone, p_role,
            case when p_role = 'dispatcher' then null else _next_member_code(v_team) end, p_auth_user_id, c.id)
    returning * into m;
  if p_code_hash is not null and p_auth_user_id is null then inv := _new_invite(m.id, null, p_code_hash); end if;
  -- no phone number in the log (PDPA)
  insert into audit_log (action, details)
    values ('admin_member_add', jsonb_build_object('member_id', m.id, 'role', m.role, 'command_center_id', c.id, 'by', p_actor));
  return jsonb_build_object('member', to_jsonb(m), 'join_expires_at', inv.expires_at);
end $$;

-- active on/off, and role between leader and member only (กอ.ปภ. <-> unit needs a new account)
create or replace function admin_set_member(p_member_id uuid, p_active boolean, p_role member_role, p_actor text) returns members
language plpgsql security definer set search_path = public as $$
declare old members; m members;
begin
  select * into old from members where id = p_member_id for update;
  if not found then raise exception 'NOT_FOUND: account not found'; end if;
  if p_role is not null and p_role <> old.role then
    if old.role not in ('leader', 'member') or p_role not in ('leader', 'member') then
      raise exception 'VALIDATION: only หัวหน้าหน่วย and ลูกทีม can swap roles; add a new account instead';
    end if;
  end if;
  update members set active = coalesce(p_active, active), role = coalesce(p_role, role) where id = old.id returning * into m;
  if not m.active then
    update member_invites set revoked_at = now() where member_id = m.id and used_at is null and revoked_at is null;
  end if;
  insert into audit_log (action, details)
    values ('admin_member_update', jsonb_build_object('member_id', m.id,
      'active', jsonb_build_object('old', old.active, 'new', m.active),
      'role', jsonb_build_object('old', old.role, 'new', m.role), 'by', p_actor));
  return m;
end $$;

-- delete only an account that never did anything; otherwise HAS_HISTORY (deactivate instead)
create or replace function admin_delete_member(p_member_id uuid, p_actor text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m members;
begin
  select * into m from members where id = p_member_id for update;
  if not found then raise exception 'NOT_FOUND: account not found'; end if;
  begin
    delete from members where id = m.id;
  exception when foreign_key_violation then
    raise exception 'HAS_HISTORY: this account has history (cases, jobs or logs); deactivate it instead';
  end;
  insert into audit_log (action, details)
    values ('admin_member_delete', jsonb_build_object('member_id', m.id, 'role', m.role, 'by', p_actor));
  return jsonb_build_object('auth_user_id', m.auth_user_id);
end $$;

revoke all on function admin_add_member(uuid, uuid, text, text, member_role, text, uuid, text),
  admin_set_member(uuid, boolean, member_role, text), admin_delete_member(uuid, text) from public, anon, authenticated;
grant execute on function admin_add_member(uuid, uuid, text, text, member_role, text, uuid, text),
  admin_set_member(uuid, boolean, member_role, text), admin_delete_member(uuid, text) to service_role;
