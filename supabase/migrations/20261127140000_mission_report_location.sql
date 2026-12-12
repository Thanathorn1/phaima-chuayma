-- Crew GPS from the mission link (Film, 27 Nov 2026): the person who actually goes to the case can share their
-- phone's position from /mission/, not only the leader's /unit page. Same rules as report_location (R4): only while
-- the job is open; the newest point from any phone of the job wins; trail one point per 30 s; trail kept 30 days.
-- The token is the secret in the link; only its hash is stored (set_mission_link), so we hash it the same way the
-- backend does (sha256 of 'phaima-mission:' || token).
create or replace function mission_report_location(p_token text, p_lat double precision, p_lng double precision,
                                                   p_accuracy_m integer, p_heading integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d case_dispatches;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'NOT_FOUND: link not found'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'VALIDATION: lat/lng out of range';
  end if;
  select * into d from case_dispatches
   where mission_token_hash = encode(sha256(('phaima-mission:' || p_token)::bytea), 'hex') and mission_revoked_at is null
   for update;
  if not found then raise exception 'NOT_FOUND: link not found'; end if;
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
revoke all on function mission_report_location(text, double precision, double precision, integer, integer) from public;
grant execute on function mission_report_location(text, double precision, double precision, integer, integer) to anon, authenticated;
