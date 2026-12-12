-- Fix: track_case raised 42804 "CASE types dispatch_status and text cannot be matched"
-- as soon as a case had a unit on it (the inner CASE mixed text literals with the enum).
-- Only change from 20261119060000: `else d.status::text`.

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
                       else d.status::text end,
        'base', case when t.lat is not null then jsonb_build_object('lat', t.lat, 'lng', t.lng) end,
        'position', case when d.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem') and d.last_seen_at is not null
                         then jsonb_build_object('lat', d.last_lat, 'lng', d.last_lng, 'at', d.last_seen_at) end,
        'accepted_at', d.accepted_at, 'on_scene_at', d.on_scene_at, 'completed_at', d.completed_at)
        order by d.accepted_at)
      from case_dispatches d join teams t on t.id = d.team_id
     where d.case_id = c.id and d.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem', 'completed')), '[]'));
end $$;

revoke execute on function track_case(text) from public, anon, authenticated;
grant execute on function track_case(text) to service_role;
