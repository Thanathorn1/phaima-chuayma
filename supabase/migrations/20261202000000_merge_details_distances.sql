-- 2 Dec 2026: merging case details + the distances used for "same place".
--
-- Distances (straight line, distance_m):
--   25 m  "same spot". Phone GPS is 5-10 m outdoors and 10-30 m under a roof, in rain or between buildings, and a pin
--         placed by hand on a map is off by about as much. Two reports of one house/building land within 25 m most of
--         the time. 25 m also covers 3-5 Thai town houses, so distance alone is never enough: likely_same also needs
--         the text, the people / vulnerable groups or the reporter to agree.
--   50 m  flood suggestion radius (was 100 m). Farther than 50 m in a flood is usually another house; 100 m filled the
--         "อาจซ้ำ" tab with neighbours. Earthquake stays 30 m (one building). Other hazards without a profile: 50 m.
--   Same LINE user / phone: suggested anywhere inside the hazard radius, as before.
--
-- Auto-merge (no person needed) only when it is the same reporter sending again: same LINE user or same phone, within
-- 25 m, neither report made on behalf of someone else, no floor conflict, and the newer case is still pending. Every
-- other pair stays a suggestion that a กอ.ปภ. / leader confirms ("a wrong merge is worse than a missed merge": a merged
-- house that was really a second house gets no team). Every merge can still be undone (unmerge_case).
--
-- Details: after a merge the main case shows the combined picture of all its reports:
--   people_count  = the largest count (two reports of one family are not two families; a person checks if they differ)
--   vulnerable    = every group named in any report
--   urgency       = the highest; urgency_score = the highest
-- The main case's own values are kept in cases.own_details, so an unmerge puts them back exactly.
-- The merged reports themselves are untouched (text, photos, contact stay on each report; GET /api/cases/:id/merged).

alter table cases add column if not exists own_details jsonb;
comment on column cases.own_details is 'values of this case before merged reports were folded in; null = nothing merged';

update hazard_profiles set dedup_radius_m = 50 where hazard_type = 'flood' and dedup_radius_m = 100;

-- Recompute the main case from its own values + every report merged into it. Called after each merge / unmerge.
create or replace function _merge_fold(p_main uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare c cases; o jsonb;
begin
  select * into c from cases where id = p_main for update;
  if c.id is null or c.own_details is null then return c; end if;
  o := c.own_details;
  with parts as (
    select (o->>'people_count')::int as people_count,
           array(select jsonb_array_elements_text(coalesce(o->'vulnerable', '[]'::jsonb))) as vulnerable,
           (o->>'urgency')::smallint as urgency,
           (o->>'urgency_score')::smallint as urgency_score
    union all
    select k.people_count, k.vulnerable, k.urgency, k.urgency_score from cases k where k.merged_into = p_main
  )
  update cases set
    people_count  = (select max(p.people_count) from parts p),
    vulnerable    = coalesce((select array_agg(distinct v order by v) from parts p, unnest(p.vulnerable) v), '{}'),
    urgency       = coalesce((select max(p.urgency) from parts p), (o->>'urgency')::smallint),
    urgency_score = (select max(p.urgency_score) from parts p)
   where id = p_main returning * into c;
  if not exists (select 1 from cases k where k.merged_into = p_main) then
    update cases set own_details = null where id = p_main returning * into c;   -- back to its own values only
  end if;
  return c;
end $$;

-- One merge, used by confirm_merge (a person) and by suggest_duplicates (auto, p_actor null).
create or replace function _apply_merge(p_suggestion_id uuid, p_actor uuid, p_auto boolean) returns merge_suggestions
language plpgsql security definer set search_path = public as $$
declare s merge_suggestions; a cases; b cases;
begin
  select * into s from merge_suggestions where id = p_suggestion_id for update;
  if not found then raise exception 'NOT_FOUND: suggestion not found'; end if;
  if s.status <> 'pending' then raise exception 'INVALID_STATE: suggestion already %', s.status; end if;
  select * into a from cases where id = s.case_a_id for update;
  select * into b from cases where id = s.case_b_id for update;
  if a.merged_into is not null or b.merged_into is not null then
    raise exception 'INVALID_STATE: one of the cases is already merged';
  end if;
  if a.status = 'done' or b.status = 'done' then raise exception 'INVALID_STATE: one of the cases is closed'; end if;
  if b.status <> 'pending' then raise exception 'INVALID_STATE: the newer case is already being handled by a team'; end if;
  if a.command_center_id is distinct from b.command_center_id then
    raise exception 'INVALID_STATE: the cases belong to different command centres';
  end if;
  update cases set own_details = jsonb_build_object('people_count', people_count, 'vulnerable', to_jsonb(vulnerable),
                                                    'urgency', urgency, 'urgency_score', urgency_score)
   where id = a.id and own_details is null;
  update cases set merged_into = a.id, merged_at = now() where id = b.id;
  perform _merge_fold(a.id);
  update merge_suggestions set status = 'merged', reviewed_by = p_actor, reviewed_at = now()
   where id = s.id returning * into s;
  insert into audit_log (action, actor_id, case_id, details)
    values (case when p_auto then 'merge_auto' else 'merge' end, p_actor, a.id,
            jsonb_build_object('merged_case_id', b.id, 'suggestion_id', s.id, 'distance_m', s.distance_m));
  return s;
end $$;

create or replace function confirm_merge(p_suggestion_id uuid, p_member_id uuid) returns merge_suggestions
language plpgsql security definer set search_path = public as $$
declare m members;
begin
  m := _leader_or_dispatcher(p_member_id);
  return _apply_merge(p_suggestion_id, m.id, false);
end $$;

create or replace function unmerge_case(p_case_id uuid, p_member_id uuid) returns cases
language plpgsql security definer set search_path = public as $$
declare m members; c cases; v_into uuid;
begin
  m := _leader_or_dispatcher(p_member_id);
  select merged_into into v_into from cases where id = p_case_id for update;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  if v_into is null then raise exception 'INVALID_STATE: case is not merged'; end if;
  update cases set merged_into = null, merged_at = null where id = p_case_id returning * into c;
  perform _merge_fold(v_into);
  update merge_suggestions set status = 'unmerged', reviewed_by = m.id, reviewed_at = now()
   where case_b_id = p_case_id and case_a_id = v_into and status = 'merged';
  insert into audit_log (action, actor_id, case_id, details)
    values ('unmerge', m.id, p_case_id, jsonb_build_object('was_merged_into', v_into));
  return c;
end $$;

-- Same rules as 20261129100000, with 25 m for "same spot" and a 25-50 m note.
create or replace function merge_evidence(p_a uuid, p_b uuid) returns jsonb
language plpgsql stable set search_path = public, extensions as $$
declare
  same_spot constant int := 25;
  a cases; b cases; radius int; dist int; mins int; sim numeric;
  ta text; tb text; fa text; fb text;
  same_line boolean; same_phone boolean; same_people boolean; vul_overlap boolean; floors_differ boolean := false;
  items jsonb := '[]'; v text := 'check';
begin
  select * into a from cases where id = p_a;
  select * into b from cases where id = p_b;
  if a.id is null or b.id is null then return null; end if;
  select coalesce(max(p.dedup_radius_m), 50) into radius from hazard_profiles p where p.hazard_type = a.hazard_type;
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
    items := items || jsonb_build_object('k', 'distance', 'w', case when dist <= same_spot then 2 else 1 end, 'th',
      case when dist <= same_spot then 'ปักหมุดห่างกัน ' || dist || ' ม. ถือเป็นจุดเดียวกัน (GPS มือถือคลาดเคลื่อนได้ถึง 25 ม.)'
           when dist <= 50 then 'ปักหมุดห่างกัน ' || dist || ' ม. อาจเป็นอาคาร/บ้านเดียวกันหรือบ้านติดกัน ตรวจก่อนรวม'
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
           else 'จำนวนคนต่างกัน (' || a.people_count || ' กับ ' || b.people_count || ' คน) ถ้ารวม ระบบใช้จำนวนที่มากกว่า' end);
  end if;
  if vul_overlap then items := items || jsonb_build_object('k', 'vulnerable', 'w', 1, 'th', 'กลุ่มเปราะบางตรงกัน'); end if;
  if floors_differ then
    items := items || jsonb_build_object('k', 'floor', 'w', -3, 'th', 'ระบุคนละชั้น (ชั้น ' || fa || ' กับ ชั้น ' || fb || ') ตรวจก่อนรวม');
  end if;
  if floors_differ and a.hazard_type = 'earthquake' then
    v := 'likely_different';
  elsif (same_line or same_phone) and (dist is null or dist <= radius) then
    v := 'likely_same';   -- same reporter far away may be reporting for someone else: stays 'check'
  elsif dist is not null and dist <= same_spot and not floors_differ and (coalesce(sim, 0) >= 0.30 or (same_people and vul_overlap)) then
    v := 'likely_same';
  end if;
  return jsonb_build_object('verdict', v, 'items', items);
end $$;
revoke all on function merge_evidence(uuid, uuid) from public, anon, authenticated;

create or replace function suggest_duplicates(p_case_id uuid) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare c cases; v_radius integer; v_window integer; n integer; auto_id uuid;
begin
  select * into c from cases where id = p_case_id;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  select coalesce(p.dedup_radius_m, 50), coalesce(p.dedup_window_h, 2) into v_radius, v_window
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
     where (k.dist is not null and k.dist <= v_radius) or k.same_line or k.same_phone
  )
  insert into merge_suggestions (case_a_id, case_b_id, distance_m, time_diff_min, match_reasons, verdict, evidence)
  select p.a_id, p.b_id, p.dist, p.mins, p.reasons,
         merge_evidence(p.a_id, p.b_id)->>'verdict', coalesce(merge_evidence(p.a_id, p.b_id)->'items', '[]')
    from picked p
  on conflict (case_a_id, case_b_id) do nothing;
  get diagnostics n = row_count;

  -- Auto-merge: the same reporter sending again from the same spot (see the header). At most one, the oldest main case.
  select s.id into auto_id
    from merge_suggestions s
    join cases a on a.id = s.case_a_id
    join cases b on b.id = s.case_b_id
   where s.case_b_id = c.id and s.status = 'pending' and s.verdict = 'likely_same'
     and s.distance_m is not null and s.distance_m <= 25
     and (s.evidence @> '[{"k": "same_line"}]' or s.evidence @> '[{"k": "same_phone"}]')
     and not s.evidence @> '[{"k": "floor"}]'
     and a.reporter_type is distinct from 'on_behalf' and b.reporter_type is distinct from 'on_behalf'
     and b.status = 'pending' and a.status <> 'done' and a.merged_into is null
   order by a.created_at
   limit 1;
  if auto_id is not null then
    begin
      perform _apply_merge(auto_id, null, true);
    exception when others then
      raise warning 'auto-merge % skipped: %', auto_id, sqlerrm;   -- e.g. a person merged first: the suggestion stays
    end;
  end if;
  return n;
end $$;

revoke all on function _merge_fold(uuid), _apply_merge(uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function suggest_duplicates(uuid), confirm_merge(uuid, uuid), unmerge_case(uuid, uuid) from public, anon, authenticated;
grant execute on function suggest_duplicates(uuid), confirm_merge(uuid, uuid), unmerge_case(uuid, uuid) to service_role;

-- open pairs get the new wording / 25 m verdict (reviewed pairs are left as they were decided)
update merge_suggestions s
   set verdict = merge_evidence(s.case_a_id, s.case_b_id)->>'verdict',
       evidence = coalesce(merge_evidence(s.case_a_id, s.case_b_id)->'items', '[]')
 where s.status = 'pending';
