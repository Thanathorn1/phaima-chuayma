-- Leader tools R3: detailed backup requests (what is needed, how many, why, how urgent, where to meet),
-- suggested teams by the same rules as assignment, accept by another team's leader, status flow.
-- Spec: .kiro/specs/leader-tools/requirements.md (main). Never auto-assigned: a human leader accepts.
--
-- Ids used by the dashboard form:
--   needs   : boat, ambulance, oxygen, usar, heavy_machinery, 4x4, foot_team, stretcher, other   (matched against teams.capabilities; 'other' is never matched)
--   reason  : more_victims, equipment, injured, no_access, other
--   urgency : critical (ด่วนมาก), urgent (ด่วน), normal (ไม่เร่ง)

create type backup_status as enum ('open', 'accepted', 'arrived', 'closed', 'cancelled');

create table backup_requests (
  id               uuid primary key default gen_random_uuid(),
  case_id          uuid not null references cases(id) on delete cascade,
  team_id          uuid not null references teams(id),        -- requesting (lead) team
  requested_by     uuid not null references members(id),
  needs            text[] not null default '{}' check (cardinality(needs) <= 20),
  count            integer check (count between 1 and 100),
  reason           text check (reason in ('more_victims', 'equipment', 'injured', 'no_access', 'other')),
  urgency          text not null default 'urgent' check (urgency in ('critical', 'urgent', 'normal')),
  meet_lat         double precision check (meet_lat between -90 and 90),
  meet_lng         double precision check (meet_lng between -180 and 180),
  note             text check (length(note) <= 500),
  status           backup_status not null default 'open',
  accepted_team_id uuid references teams(id),
  accepted_by      uuid references members(id),
  accepted_at      timestamptz,
  arrived_at       timestamptz,
  closed_at        timestamptz,
  created_at       timestamptz not null default now()
);
create index backup_requests_open_idx on backup_requests (status, created_at) where status in ('open', 'accepted');
create index backup_requests_case_idx on backup_requests (case_id);

alter table backup_requests enable row level security;
create policy staff_read on backup_requests for select to authenticated using (is_staff());
alter publication supabase_realtime add table backup_requests;   -- map markers update live

-- Up to 3 teams to ask: not already on the case, has every needed capability, available, nearest to the meeting
-- point. Also lists closer teams that were skipped and why, so a leader can see the rule was followed.
create or replace function _suggest_backup_teams(p_request_id uuid) returns jsonb
language plpgsql stable set search_path = public as $$
declare r backup_requests; need text[]; res jsonb;
begin
  select * into r from backup_requests where id = p_request_id;
  need := array_remove(r.needs, 'other');
  with cand as (
    select t.id, t.name, t.capabilities, t.status,
           case when t.lat is null or r.meet_lat is null then null
                else round((distance_m(r.meet_lat, r.meet_lng, t.lat, t.lng) / 1000)::numeric, 1) end as km,
           array(select unnest(need) except select unnest(t.capabilities)) as missing
      from teams t
     where not exists (select 1 from case_units u where u.case_id = r.case_id and u.team_id = t.id)
  ),
  ok as (
    select * from cand where cardinality(missing) = 0 and status = 'available'
     order by km nulls last, name limit 3
  ),
  worst_ok as (select max(km) as km from ok),
  skipped as (
    select c.* from cand c, worst_ok w
     where c.id not in (select id from ok)
       and c.km is not null and (w.km is null or c.km < w.km)
     order by c.km limit 3
  )
  select jsonb_build_object(
    'suggested_teams', coalesce((select jsonb_agg(jsonb_build_object(
        'team', jsonb_build_object('id', id, 'name', name, 'capabilities', to_jsonb(capabilities), 'status', status),
        'distance_km', km,
        'reason', concat_ws(' · ',
                    case when cardinality(need) > 0 then 'มี ' || array_to_string(need, ', ') end,
                    'ว่าง',
                    case when km is not null then 'ห่าง ' || km || ' กม. (เส้นตรง)' else 'ไม่ทราบตำแหน่งทีม' end))
        order by km nulls last, name) from ok), '[]'),
    'skipped_closer', coalesce((select jsonb_agg(jsonb_build_object(
        'team', jsonb_build_object('id', id, 'name', name),
        'distance_km', km,
        'why_not', concat_ws(' · ',
                     case when cardinality(missing) > 0 then 'ไม่มี ' || array_to_string(missing, ', ') end,
                     case when status = 'busy' then 'ติดภารกิจ' when status = 'offline' then 'ออฟไลน์' end))
        order by km) from skipped), '[]'))
    into res;
  return res;
end $$;

-- R3.1: the lead-team leader asks for backup. Reuses request_backup() so the old checks, the case status change
-- (in_progress, needs_backup) and the old "join" flow keep working.
create or replace function request_backup_detail(p_case_id uuid, p_member_id uuid, p_needs text[], p_count integer,
                                                 p_reason text, p_urgency text, p_meet_lat double precision,
                                                 p_meet_lng double precision, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m members; c cases; r backup_requests; label text;
begin
  m := _leader(p_member_id);
  label := concat_ws(' · ',
             'ต้องการ: ' || coalesce(nullif(array_to_string(p_needs, ', '), ''), 'กำลังเสริม')
               || case when p_count is not null then ' ×' || p_count else '' end,
             p_reason, nullif(trim(coalesce(p_note, '')), ''));
  c := request_backup(p_case_id, p_member_id, left(label, 500));   -- NOT_LEAD_TEAM / INVALID_STATE come from here

  insert into backup_requests (case_id, team_id, requested_by, needs, count, reason, urgency, meet_lat, meet_lng, note)
    values (c.id, m.team_id, m.id,
            coalesce((select array_agg(distinct n order by n) from unnest(p_needs) n), '{}'),
            p_count, p_reason, coalesce(p_urgency, 'urgent'),
            coalesce(p_meet_lat, c.lat), coalesce(p_meet_lng, c.lng),
            nullif(trim(coalesce(p_note, '')), ''))
    returning * into r;
  insert into audit_log (action, actor_id, case_id, details)
    values ('backup_request', m.id, c.id, jsonb_build_object('request_id', r.id, 'needs', to_jsonb(r.needs),
            'count', r.count, 'reason', r.reason, 'urgency', r.urgency));
  return jsonb_build_object('backup_request', to_jsonb(r), 'case', to_jsonb(c)) || _suggest_backup_teams(r.id);
end $$;

-- R3.4: another team's leader taps "รับไปช่วย" → team joins as support, request accepted
create or replace function accept_backup_request(p_request_id uuid, p_member_id uuid) returns backup_requests
language plpgsql security definer set search_path = public as $$
declare m members; r backup_requests; c cases;
begin
  m := _leader(p_member_id);
  select * into r from backup_requests where id = p_request_id for update;
  if not found then raise exception 'NOT_FOUND: backup request not found'; end if;
  if r.team_id = m.team_id then raise exception 'OWN_REQUEST: your team asked for this backup'; end if;
  if r.status <> 'open' then raise exception 'INVALID_STATE: backup request is already %', r.status; end if;
  select * into c from cases where id = r.case_id for update;
  if c.status not in ('accepted', 'in_progress') then raise exception 'INVALID_STATE: case is %', c.status; end if;
  begin
    insert into case_units (case_id, team_id, role, joined_by) values (c.id, m.team_id, 'support', m.id);
  exception when unique_violation then
    raise exception 'ALREADY_JOINED: your team is already on this case';
  end;
  update backup_requests set status = 'accepted', accepted_team_id = m.team_id, accepted_by = m.id, accepted_at = now()
   where id = r.id returning * into r;
  insert into audit_log (action, actor_id, case_id, details)
    values ('backup_accept', m.id, c.id, jsonb_build_object('request_id', r.id, 'team_id', m.team_id));
  return r;
end $$;

-- R3.5: open → accepted → arrived → closed, or cancelled by the requester (open / accepted)
create or replace function set_backup_status(p_request_id uuid, p_member_id uuid, p_status backup_status)
returns backup_requests
language plpgsql security definer set search_path = public as $$
declare m members; r backup_requests; old backup_status; requester boolean; helper boolean;
begin
  m := _leader(p_member_id);
  select * into r from backup_requests where id = p_request_id for update;
  if not found then raise exception 'NOT_FOUND: backup request not found'; end if;
  old := r.status;
  requester := r.team_id = m.team_id;
  helper := r.accepted_team_id is not distinct from m.team_id and r.accepted_team_id is not null;

  if p_status = 'cancelled' then
    if not requester then raise exception 'NOT_LEAD_TEAM: only the requesting team can cancel'; end if;
    if old not in ('open', 'accepted') then raise exception 'INVALID_STATE: backup request is %', old; end if;
  elsif p_status = 'arrived' then
    if not (requester or helper) then raise exception 'NOT_IN_CASE: only the two teams can update this request'; end if;
    if old <> 'accepted' then raise exception 'INVALID_STATE: backup request is %', old; end if;
  elsif p_status = 'closed' then
    if not (requester or helper) then raise exception 'NOT_IN_CASE: only the two teams can update this request'; end if;
    if old not in ('accepted', 'arrived') then raise exception 'INVALID_STATE: backup request is %', old; end if;
  else
    raise exception 'VALIDATION: status must be arrived, closed or cancelled';
  end if;

  update backup_requests
     set status     = p_status,
         arrived_at = case when p_status = 'arrived' then now() else arrived_at end,
         closed_at  = case when p_status in ('closed', 'cancelled') then now() else closed_at end
   where id = r.id returning * into r;
  if p_status = 'arrived' then
    update case_units set arrived_at = coalesce(arrived_at, now()) where case_id = r.case_id and team_id = r.accepted_team_id;
  end if;
  insert into audit_log (action, actor_id, case_id, details)
    values ('backup_status', m.id, r.case_id, jsonb_build_object('request_id', r.id, 'old', old, 'new', p_status));
  return r;
end $$;

-- GET /api/backup-requests: leaders only, with the case and the straight-line distance from the caller's team
create or replace function list_backup_requests(p_member_id uuid, p_status backup_status) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members; me teams; res jsonb;
begin
  m := _leader(p_member_id);
  select * into me from teams where id = m.team_id;
  select coalesce(jsonb_agg(x.j order by x.urgency_rank, x.created_at), '[]') into res
    from (select to_jsonb(r) || jsonb_build_object(
                   'case', jsonb_build_object('id', c.id, 'summary', c.summary, 'hazard_type', c.hazard_type,
                                              'urgency', c.urgency, 'status', c.status, 'address', c.address,
                                              'lat', c.lat, 'lng', c.lng),
                   'team', jsonb_build_object('id', t.id, 'name', t.name),
                   'accepted_team', case when a.id is null then null else jsonb_build_object('id', a.id, 'name', a.name) end,
                   'mine', r.team_id = me.id,
                   'distance_km', case when me.lat is null or r.meet_lat is null then null
                                       else round((distance_m(r.meet_lat, r.meet_lng, me.lat, me.lng) / 1000)::numeric, 1) end
                 ) as j,
                 case r.urgency when 'critical' then 0 when 'urgent' then 1 else 2 end as urgency_rank,
                 r.created_at
            from backup_requests r
            join cases c on c.id = r.case_id
            join teams t on t.id = r.team_id
            left join teams a on a.id = r.accepted_team_id
           where p_status is null or r.status = p_status
           order by r.created_at desc
           limit 200) x;
  return res;
end $$;

revoke execute on function _suggest_backup_teams(uuid),
  request_backup_detail(uuid, uuid, text[], integer, text, text, double precision, double precision, text),
  accept_backup_request(uuid, uuid), set_backup_status(uuid, uuid, backup_status),
  list_backup_requests(uuid, backup_status)
  from public, anon, authenticated;
grant execute on function
  request_backup_detail(uuid, uuid, text[], integer, text, text, double precision, double precision, text),
  accept_backup_request(uuid, uuid), set_backup_status(uuid, uuid, backup_status),
  list_backup_requests(uuid, backup_status)
  to service_role;
