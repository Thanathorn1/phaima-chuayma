-- 29 Nov 2026: (1) cameras that belong to one centre only, (2) duplicate suggestions that stay inside one centre and say WHY.
--
-- (1) center_cameras. Each centre brings its own cameras and nobody else may see them. Three layers:
--     a. RLS: a row is readable only by staff whose OWN centre owns it (leaders and crew of the centre too, but never
--        another centre: _own_center is stricter than _center_visible, which lets leaders read every centre's cases).
--     b. Column privileges: the encrypted address (source_enc) can not be selected by the public key at all.
--     c. source_enc is AES-256-GCM ciphertext made by the API (backend/src/security/crypto.ts), bound to this row and centre
--        (AAD), so a copied ciphertext does not open under another row. Credentials / tokens inside a camera URL never
--        leave the API: the dashboard gets snapshots through GET /api/cameras/:id/snapshot, not the address.
-- (2) suggest_duplicates only looked at distance / time / same reporter. It also matched across centres (a case of one centre
--     could be suggested for merging into another centre's case) and never read the text. Now: same centre only, and each
--     suggestion carries a verdict + evidence a person can check (rules decide, a person confirms; AGENTS.md).

-- ─── (1) cameras ───────────────────────────────────────────────────────────────────────────────────────────────
create or replace function _own_center(p_center uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select p_center is not null and exists (
    select 1 from members m
     where m.auth_user_id = auth.uid() and m.active
       and coalesce(m.command_center_id, (select t.command_center_id from teams t where t.id = m.team_id)) = p_center)
$$;
revoke all on function _own_center(uuid) from public, anon;
grant execute on function _own_center(uuid) to authenticated;

create table if not exists center_cameras (
  id uuid primary key default gen_random_uuid(),
  command_center_id uuid not null references command_centers(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  lat double precision,
  lng double precision,
  source_enc text not null check (source_enc like 'enc:v1:%'),   -- never plaintext: the API refuses to store it
  source_host text not null check (char_length(source_host) between 1 and 260),  -- host[:port] only, so a centre can recognise it
  active boolean not null default true,
  created_by uuid references members(id) on delete set null,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  check ((lat is null and lng is null) or (lat between 5.5 and 20.6 and lng between 97.3 and 105.7))
);
create index if not exists center_cameras_centre_idx on center_cameras (command_center_id);
alter table center_cameras enable row level security;
revoke all on center_cameras from anon, authenticated;
grant select (id, command_center_id, name, lat, lng, source_host, active, created_at, last_ok_at) on center_cameras to authenticated;
drop policy if exists own_centre_read on center_cameras;
create policy own_centre_read on center_cameras for select to authenticated using (_own_center(command_center_id));

-- ─── (2) duplicate suggestions: one centre, with evidence ──────────────────────────────────────────────────────
create extension if not exists pg_trgm with schema extensions;

alter table merge_suggestions add column if not exists verdict text check (verdict in ('likely_same', 'check', 'likely_different'));
alter table merge_suggestions add column if not exists evidence jsonb not null default '[]';

-- Facts a person needs to judge "is this the same incident?". Pure rules (no LLM): the LLM may explain, never decide.
--   verdict likely_same      same LINE user / phone, or pins within 15 m (GPS and hand-placed pins are not that exact)
--                            AND the texts or the people / vulnerable groups agree
--   verdict likely_different earthquake only: both texts name a floor and the floors differ (same building, other floor)
--   verdict check            everything else: read both cases
create or replace function merge_evidence(p_a uuid, p_b uuid) returns jsonb
language plpgsql stable set search_path = public, extensions as $$
declare
  a cases; b cases; radius int; dist int; mins int; sim numeric;
  ta text; tb text; fa text; fb text;
  same_line boolean; same_phone boolean; same_people boolean; vul_overlap boolean; floors_differ boolean := false;
  items jsonb := '[]'; v text := 'check';
begin
  select * into a from cases where id = p_a;
  select * into b from cases where id = p_b;
  if a.id is null or b.id is null then return null; end if;
  select coalesce(max(p.dedup_radius_m), 100) into radius from hazard_profiles p where p.hazard_type = a.hazard_type;

  if a.lat is not null and b.lat is not null then dist := round(distance_m(a.lat, a.lng, b.lat, b.lng))::int; end if;
  mins := round(abs(extract(epoch from (a.created_at - b.created_at))) / 60)::int;
  same_line := a.reporter_line_uid is not null and a.reporter_line_uid = b.reporter_line_uid;
  same_phone := coalesce(a.reporter_contact, '') <> '' and a.reporter_contact = b.reporter_contact;
  ta := lower(coalesce(nullif(a.raw_message, ''), a.summary, ''));
  tb := lower(coalesce(nullif(b.raw_message, ''), b.summary, ''));
  sim := case when ta = '' or tb = '' then null else round(similarity(ta, tb)::numeric, 2) end;
  same_people := a.people_count is not null and b.people_count is not null and a.people_count = b.people_count;
  vul_overlap := coalesce(a.vulnerable && b.vulnerable, false);
  fa := substring(ta from '(?:ชั้น|floor)\s*([0-9]{1,2})');
  fb := substring(tb from '(?:ชั้น|floor)\s*([0-9]{1,2})');
  floors_differ := fa is not null and fb is not null and fa <> fb;

  if dist is not null then
    items := items || jsonb_build_object('k', 'distance', 'w', case when dist <= 15 then 2 else 1 end, 'th',
      case when dist <= 15 then 'ปักหมุดห่างกันแค่ ' || dist || ' ม. ถือเป็นจุดเดียวกัน (หมุดปักคลาดเคลื่อนได้)'
           when dist <= radius then 'ปักหมุดห่างกัน ' || dist || ' ม. (อยู่ในรัศมี ' || radius || ' ม. ของภัยนี้)'
           else 'ปักหมุดห่างกัน ' || dist || ' ม. (เกินรัศมี ' || radius || ' ม. อาจแจ้งแทนคนละคน)' end);
  end if;
  items := items || jsonb_build_object('k', 'time', 'w', 0, 'th', 'ส่งห่างกัน ' || mins || ' นาที');
  if same_line then items := items || jsonb_build_object('k', 'same_line', 'w', 3, 'th', 'ผู้แจ้ง LINE คนเดียวกัน'); end if;
  if same_phone then items := items || jsonb_build_object('k', 'same_phone', 'w', 3, 'th', 'เบอร์ติดต่อเดียวกัน'); end if;
  if sim is not null then
    items := items || jsonb_build_object('k', 'text', 'w', case when sim >= 0.30 then 2 when sim < 0.10 then -1 else 0 end, 'th',
      case when sim >= 0.30 then 'ข้อความคล้ายกัน ' || round(sim * 100)::int || '%'
           when sim < 0.10 then 'ข้อความต่างกันมาก (คล้าย ' || round(sim * 100)::int || '%)'
           else 'ข้อความคล้ายกันบางส่วน ' || round(sim * 100)::int || '%' end);
  end if;
  if a.people_count is not null and b.people_count is not null then
    items := items || jsonb_build_object('k', 'people', 'w', case when same_people then 1 else -1 end, 'th',
      case when same_people then 'จำนวนคนเท่ากัน (' || a.people_count || ' คน)'
           else 'จำนวนคนต่างกัน (' || a.people_count || ' กับ ' || b.people_count || ' คน)' end);
  end if;
  if vul_overlap then items := items || jsonb_build_object('k', 'vulnerable', 'w', 1, 'th', 'กลุ่มเปราะบางตรงกัน'); end if;
  if floors_differ then
    items := items || jsonb_build_object('k', 'floor', 'w', -3, 'th', 'ระบุคนละชั้น (ชั้น ' || fa || ' กับ ชั้น ' || fb || ') ตรวจก่อนรวม');
  end if;

  if floors_differ and a.hazard_type = 'earthquake' then
    v := 'likely_different';
  elsif (same_line or same_phone) and (dist is null or dist <= radius) then
    v := 'likely_same';   -- same reporter far away may be reporting for someone else: stays 'check'
  elsif dist is not null and dist <= 15 and not floors_differ and (coalesce(sim, 0) >= 0.30 or (same_people and vul_overlap)) then
    v := 'likely_same';
  end if;
  return jsonb_build_object('verdict', v, 'items', items);
end $$;
revoke all on function merge_evidence(uuid, uuid) from public, anon, authenticated;

create or replace function suggest_duplicates(p_case_id uuid) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare c cases; v_radius integer; v_window integer; n integer;
begin
  select * into c from cases where id = p_case_id;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  select coalesce(p.dedup_radius_m, 100), coalesce(p.dedup_window_h, 2) into v_radius, v_window
    from (select 1) one left join hazard_profiles p on p.hazard_type = c.hazard_type;

  with candidates as (
    select o.id, o.created_at,
           case when c.lat is not null and o.lat is not null then round(distance_m(c.lat, c.lng, o.lat, o.lng))::int end as dist,
           round(abs(extract(epoch from (c.created_at - o.created_at))) / 60)::int as mins,
           (c.reporter_line_uid is not null and o.reporter_line_uid = c.reporter_line_uid) as same_line,
           (coalesce(c.reporter_contact, '') <> '' and o.reporter_contact = c.reporter_contact) as same_phone
      from cases o
     where o.id <> c.id
       and o.command_center_id is not distinct from c.command_center_id   -- never across centres
       and o.hazard_type = c.hazard_type
       and o.status <> 'done' and o.merged_into is null
       and abs(extract(epoch from (c.created_at - o.created_at))) <= v_window * 3600
  ), picked as (
    select case when k.created_at <= c.created_at then k.id else c.id end as a_id,
           case when k.created_at <= c.created_at then c.id else k.id end as b_id,
           k.dist, k.mins,
           array_remove(array[
             case when k.dist is not null and k.dist <= v_radius then 'ห่างกัน ' || k.dist || ' ม.' end,
             'ส่งห่างกัน ' || k.mins || ' นาที',
             case when k.same_line then 'ผู้แจ้ง LINE คนเดียวกัน' end,
             case when k.same_phone then 'เบอร์ติดต่อเดียวกัน' end
           ], null) as reasons
      from candidates k
     -- near enough, or the same person/phone reporting again; time alone is never enough
     where (k.dist is not null and k.dist <= v_radius) or k.same_line or k.same_phone
  )
  insert into merge_suggestions (case_a_id, case_b_id, distance_m, time_diff_min, match_reasons, verdict, evidence)
  select p.a_id, p.b_id, p.dist, p.mins, p.reasons,
         merge_evidence(p.a_id, p.b_id)->>'verdict', coalesce(merge_evidence(p.a_id, p.b_id)->'items', '[]')
    from picked p
  on conflict (case_a_id, case_b_id) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function suggest_duplicates(uuid) from public, anon, authenticated;
grant execute on function suggest_duplicates(uuid) to service_role;

-- the pairs that already exist get their evidence too (status and reviewer are untouched)
update merge_suggestions s
   set verdict = merge_evidence(s.case_a_id, s.case_b_id)->>'verdict',
       evidence = coalesce(merge_evidence(s.case_a_id, s.case_b_id)->'items', '[]')
 where s.verdict is null;
