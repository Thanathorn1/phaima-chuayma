-- Align the backend with docs/submission.md. Owner: อั้ม (02).
--   M12  hazard_profiles: per-hazard questions, severity, threats, required capabilities, dedup rule (data, not code)
--   M7   hazard_zones: the command centre declares a hazard for an area; Layer 0 falls back to it
--   M4   merge_suggestions + screening: the system SUGGESTS duplicates and flags suspicious cases; a leader confirms.
--        Merging never deletes anything and can be undone ("a wrong merge is worse than a missed merge").
-- No change to existing endpoints' request/response shapes. Distances are straight-line (haversine), no PostGIS yet.
-- Open team decisions (0-100 queue order, capability check on accept, coarse GPS) are NOT touched here.

-- ─── M12 hazard_profiles ──────────────────────────────────
create table hazard_profiles (
  hazard_type           hazard_type primary key,
  display_name          text not null,
  questions             jsonb not null default '[]',      -- ["ระดับน้ำสูงแค่ไหน", ...]
  severity_levels       jsonb not null default '{}',      -- {"chest": {"label": "...", "points": 20}, ...}
  threats               jsonb not null default '{}',      -- {"rising": {"label": "...", "points": 15}, ...}
  required_capabilities text[] not null default '{}',
  dedup_radius_m        integer not null check (dedup_radius_m between 1 and 10000),
  dedup_window_h        integer not null check (dedup_window_h between 1 and 168),
  updated_at            timestamptz not null default now()
);
create trigger hazard_profiles_touch before update on hazard_profiles
  for each row execute function touch_updated_at();

-- Seed = data/hazard_profiles.json (Film, rescue/). Demo defaults, not yet validated with rescue teams.
insert into hazard_profiles (hazard_type, display_name, questions, severity_levels, threats, required_capabilities,
                             dedup_radius_m, dedup_window_h) values
('flood', 'น้ำท่วม',
 '["ระดับน้ำสูงแค่ไหน (ข้อเท้า / เข่า / เอว / อก / ท่วมถึงหลังคา)", "น้ำกำลังขึ้นอยู่ไหม", "ตอนนี้อยู่ชั้นไหนของบ้าน"]',
 '{"ankle": {"label": "น้ำระดับข้อเท้า", "points": 5}, "knee": {"label": "น้ำระดับเข่า", "points": 10},
   "waist": {"label": "น้ำระดับเอว (ประมาณ 1 เมตร)", "points": 15}, "chest": {"label": "น้ำระดับอก", "points": 20},
   "roof": {"label": "น้ำท่วมถึงหลังคา / ต้องหนีขึ้นหลังคา", "points": 25}}',
 '{"rising": {"label": "น้ำกำลังขึ้น", "points": 15}, "injury": {"label": "มีคนบาดเจ็บ", "points": 10},
   "no_medicine": {"label": "ขาดยา / ออกซิเจน", "points": 10}, "electrical": {"label": "เสี่ยงไฟฟ้าดูด", "points": 10}}',
 '{boat}', 100, 2),
('earthquake', 'แผ่นดินไหว / ตึกถล่ม',
 '["มีคนติดใต้ซากไหม", "ยังได้ยินเสียงตอบไหม", "อยู่ชั้นไหน / ตำแหน่งใดของอาคาร"]',
 '{"damaged": {"label": "อาคารเสียหาย ยังไม่มีคนติด", "points": 10},
   "partial_collapse": {"label": "อาคารถล่มบางส่วน", "points": 18}, "trapped": {"label": "มีคนติดใต้ซาก", "points": 25}}',
 '{"injury": {"label": "มีคนบาดเจ็บ", "points": 10}, "responsive": {"label": "ยังได้ยินเสียงตอบ", "points": 10},
   "aftershock_risk": {"label": "เสี่ยงถล่มซ้ำ", "points": 10}, "no_medicine": {"label": "ขาดยา / ออกซิเจน", "points": 10}}',
 '{usar,heavy_equipment}', 30, 6);

alter table hazard_profiles enable row level security;
create policy staff_read on hazard_profiles for select to authenticated using (is_staff());

-- ─── Shared helpers ───────────────────────────────────────
-- Straight-line distance in metres (haversine). Submission W7: no road routing in the MVP.
create or replace function distance_m(lat1 double precision, lng1 double precision,
                                      lat2 double precision, lng2 double precision) returns double precision
language sql immutable set search_path = public as $$
  select 2 * 6371000 * asin(sqrt(
           power(sin(radians(lat2 - lat1) / 2), 2) +
           cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)))
$$;

-- ─── M7 hazard_zones ──────────────────────────────────────
-- A declared area = centre + radius (no PostGIS polygon yet).
create table hazard_zones (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 200),
  hazard_type hazard_type not null,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  radius_m    integer not null check (radius_m between 100 and 100000),
  declared_by uuid references members(id),
  declared_at timestamptz not null default now(),
  ended_at    timestamptz
);
create index hazard_zones_active_idx on hazard_zones (ended_at) where ended_at is null;

alter table hazard_zones enable row level security;
create policy staff_read on hazard_zones for select to authenticated using (is_staff());

-- The most recently declared active zone that contains the point, or null.
create or replace function zone_hazard_at(p_lat double precision, p_lng double precision) returns hazard_type
language sql stable set search_path = public as $$
  select z.hazard_type from hazard_zones z
   where z.ended_at is null and p_lat is not null and p_lng is not null
     and distance_m(p_lat, p_lng, z.lat, z.lng) <= z.radius_m
   order by z.declared_at desc
   limit 1
$$;

create or replace function declare_hazard_zone(p_member_id uuid, p_name text, p_hazard hazard_type,
                                               p_lat double precision, p_lng double precision, p_radius_m integer)
returns hazard_zones
language plpgsql security definer set search_path = public as $$
declare m members; z hazard_zones;
begin
  m := _leader(p_member_id);
  insert into hazard_zones (name, hazard_type, lat, lng, radius_m, declared_by)
    values (p_name, p_hazard, p_lat, p_lng, p_radius_m, m.id) returning * into z;
  insert into audit_log (action, actor_id, details)
    values ('zone_declare', m.id, jsonb_build_object('zone_id', z.id, 'hazard', z.hazard_type, 'name', z.name));
  return z;
end $$;

create or replace function end_hazard_zone(p_zone_id uuid, p_member_id uuid) returns hazard_zones
language plpgsql security definer set search_path = public as $$
declare m members; z hazard_zones;
begin
  m := _leader(p_member_id);
  update hazard_zones set ended_at = now() where id = p_zone_id and ended_at is null returning * into z;
  if not found then
    if exists (select 1 from hazard_zones where id = p_zone_id) then
      raise exception 'INVALID_STATE: zone already ended';
    end if;
    raise exception 'NOT_FOUND: zone not found';
  end if;
  insert into audit_log (action, actor_id, details)
    values ('zone_end', m.id, jsonb_build_object('zone_id', z.id));
  return z;
end $$;

-- ─── M4 duplicates + screening ────────────────────────────
alter table cases
  add column merged_into       uuid references cases(id) on delete set null,
  add column merged_at         timestamptz,
  add column screening_reasons text[] not null default '{}',
  add column screening_status  text not null default 'none'
    check (screening_status in ('none', 'pending', 'cleared'));
alter table cases add constraint cases_not_merged_into_self check (merged_into is distinct from id);
create index cases_merged_into_idx on cases (merged_into) where merged_into is not null;
create index cases_screening_idx on cases (screening_status) where screening_status = 'pending';
create index cases_reporter_idx on cases (reporter_line_uid, created_at) where reporter_line_uid is not null;

create table merge_suggestions (
  id            uuid primary key default gen_random_uuid(),
  case_a_id     uuid not null references cases(id) on delete cascade,  -- older case (kept)
  case_b_id     uuid not null references cases(id) on delete cascade,  -- newer case (merged into a)
  distance_m    integer,
  time_diff_min integer not null,
  match_reasons text[] not null,
  status        text not null default 'pending' check (status in ('pending', 'merged', 'rejected', 'unmerged')),
  reviewed_by   uuid references members(id),
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now(),
  check (case_a_id <> case_b_id),
  unique (case_a_id, case_b_id)
);
create index merge_suggestions_pending_idx on merge_suggestions (status, created_at) where status = 'pending';

alter table merge_suggestions enable row level security;
create policy staff_read on merge_suggestions for select to authenticated using (is_staff());

-- Suggest duplicates of one case (called after a case is created). Same hazard, both still open and not merged,
-- inside the hazard's time window, and either within the hazard's radius or from the same reporter / phone.
create or replace function suggest_duplicates(p_case_id uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  c cases;
  v_radius integer;
  v_window integer;
  n integer;
begin
  select * into c from cases where id = p_case_id;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  select coalesce(p.dedup_radius_m, 100), coalesce(p.dedup_window_h, 2) into v_radius, v_window
    from (select 1) one left join hazard_profiles p on p.hazard_type = c.hazard_type;

  with candidates as (
    select o.id, o.created_at,
           case when c.lat is not null and o.lat is not null
                then round(distance_m(c.lat, c.lng, o.lat, o.lng))::int end as dist,
           round(abs(extract(epoch from (c.created_at - o.created_at))) / 60)::int as mins,
           (c.reporter_line_uid is not null and o.reporter_line_uid = c.reporter_line_uid) as same_line,
           (coalesce(c.reporter_contact, '') <> '' and o.reporter_contact = c.reporter_contact) as same_phone
      from cases o
     where o.id <> c.id
       and o.hazard_type = c.hazard_type
       and o.status <> 'done' and o.merged_into is null
       and abs(extract(epoch from (c.created_at - o.created_at))) <= v_window * 3600
  )
  insert into merge_suggestions (case_a_id, case_b_id, distance_m, time_diff_min, match_reasons)
  select case when k.created_at <= c.created_at then k.id else c.id end,
         case when k.created_at <= c.created_at then c.id else k.id end,
         k.dist, k.mins,
         array_remove(array[
           case when k.dist is not null and k.dist <= v_radius then 'ห่างกัน ' || k.dist || ' ม.' end,
           'ส่งห่างกัน ' || k.mins || ' นาที',
           case when k.same_line then 'ผู้แจ้ง LINE คนเดียวกัน' end,
           case when k.same_phone then 'เบอร์ติดต่อเดียวกัน' end
         ], null)
    from candidates k
   -- near enough, or the same person/phone reporting again; time alone is never enough
   where (k.dist is not null and k.dist <= v_radius) or k.same_line or k.same_phone
  on conflict (case_a_id, case_b_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Screening (Layer 2): send suspicious cases to "รอตรวจสอบ". The case stays in the queue and on the map.
create or replace function screen_case(p_case_id uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare
  c cases;
  reasons text[] := '{}';
  n_recent integer;
  spread double precision;
begin
  select * into c from cases where id = p_case_id;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;

  if c.lat is null and coalesce(c.reporter_contact, '') = '' and c.reporter_line_uid is null then
    reasons := reasons || 'ไม่มีตำแหน่งและไม่มีช่องทางติดต่อ'::text;
  end if;

  if c.reporter_line_uid is not null then
    select count(*), max(distance_m(c.lat, c.lng, o.lat, o.lng))
      into n_recent, spread
      from cases o
     where o.reporter_line_uid = c.reporter_line_uid
       and o.created_at >= c.created_at - interval '1 hour'
       and o.lat is not null and c.lat is not null;
    if n_recent >= 3 and spread > 2000 then
      reasons := reasons || ('ผู้แจ้งคนเดียวส่ง ' || n_recent || ' เคสใน 1 ชม. ห่างกันถึง '
                             || round(spread / 1000.0, 1) || ' กม.')::text;
    end if;
  end if;

  if array_length(reasons, 1) > 0 then
    update cases set screening_reasons = reasons, screening_status = 'pending', credibility = 'needs_review'
     where id = c.id;
    insert into audit_log (action, case_id, details)
      values ('screen_flag', c.id, jsonb_build_object('reasons', to_jsonb(reasons)));
  end if;
  return reasons;
end $$;

create or replace function clear_screening(p_case_id uuid, p_member_id uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases;
begin
  m := _leader(p_member_id);
  update cases set screening_status = 'cleared'
   where id = p_case_id and screening_status = 'pending' returning * into c;
  if not found then
    if exists (select 1 from cases where id = p_case_id) then
      raise exception 'INVALID_STATE: case is not waiting for review';
    end if;
    raise exception 'NOT_FOUND: case not found';
  end if;
  insert into audit_log (action, actor_id, case_id) values ('screen_clear', m.id, c.id);
  return c;
end $$;

-- A leader confirms: the newer case (b) is merged into the older one (a). Nothing is deleted; b keeps its own
-- sources and contact so the merge can be undone. Only a case nobody has accepted yet can be merged away.
create or replace function confirm_merge(p_suggestion_id uuid, p_member_id uuid) returns merge_suggestions
language plpgsql security definer set search_path = public as $$
declare m members; s merge_suggestions; a cases; b cases;
begin
  m := _leader(p_member_id);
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
  m := _leader(p_member_id);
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

-- Undo a merge: the case comes back to the queue exactly as it was.
create or replace function unmerge_case(p_case_id uuid, p_member_id uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases; v_into uuid;
begin
  m := _leader(p_member_id);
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

-- accept_case: same as before, plus a merged case cannot be accepted (accept its main case instead).
create or replace function accept_case(p_case_id uuid, p_member_id uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases;
begin
  m := _leader(p_member_id);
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
  insert into audit_log (action, actor_id, case_id, details)
    values ('accept', m.id, c.id, jsonb_build_object('team_id', m.team_id));
  return c;
end $$;

-- ─── Permissions: backend (service role) only ─────────────
revoke execute on function
  distance_m(double precision, double precision, double precision, double precision),
  zone_hazard_at(double precision, double precision),
  declare_hazard_zone(uuid, text, hazard_type, double precision, double precision, integer),
  end_hazard_zone(uuid, uuid), suggest_duplicates(uuid), screen_case(uuid), clear_screening(uuid, uuid),
  confirm_merge(uuid, uuid), reject_merge(uuid, uuid), unmerge_case(uuid, uuid), accept_case(uuid, uuid)
  from public, anon, authenticated;
grant execute on function
  distance_m(double precision, double precision, double precision, double precision),
  zone_hazard_at(double precision, double precision),
  declare_hazard_zone(uuid, text, hazard_type, double precision, double precision, integer),
  end_hazard_zone(uuid, uuid), suggest_duplicates(uuid), screen_case(uuid), clear_screening(uuid, uuid),
  confirm_merge(uuid, uuid), reject_merge(uuid, uuid), unmerge_case(uuid, uuid), accept_case(uuid, uuid)
  to service_role;

alter publication supabase_realtime add table merge_suggestions, hazard_zones;
