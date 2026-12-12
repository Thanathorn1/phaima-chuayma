-- Fix screen_case(): round(double precision, integer) does not exist in Postgres; cast to numeric first.
-- Found by backend/scripts/e2e.mjs (screening checks). Same logic as 20261117000000. Owner: อั้ม (02).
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
                             || round((spread / 1000.0)::numeric, 1) || ' กม.')::text;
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

revoke execute on function screen_case(uuid) from public, anon, authenticated;
grant execute on function screen_case(uuid) to service_role;
