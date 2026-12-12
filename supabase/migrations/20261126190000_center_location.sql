-- Where each command centre (กอ.ปภ.) is (Film, 26 Nov 2026): the centre pins itself on its map from the profile panel.
-- The overview returns it, so the map shows the centre and opens on it.

alter table command_centers add column if not exists lat double precision;
alter table command_centers add column if not exists lng double precision;
alter table command_centers drop constraint if exists command_centers_latlng_th;
alter table command_centers add constraint command_centers_latlng_th
  check ((lat is null and lng is null) or (lat between 5.5 and 20.6 and lng between 97.3 and 105.7));

-- add lat/lng to the overview's `center` object without retyping the rest of command_overview
do $$
declare d text := pg_get_functiondef('command_overview(uuid)'::regprocedure);
begin
  if position('''lat'', lat' in d) = 0 then
    d := replace(d, '''area_name'', area_name)', '''area_name'', area_name, ''lat'', lat, ''lng'', lng)');
    if position('''lat'', lat' in d) = 0 then raise exception 'command_overview: center object not found'; end if;
    execute d;
  end if;
end $$;

-- The signed-in dispatcher sets their own centre's location. The member comes from auth.uid(), never from an argument.
create or replace function set_my_center_location(p_lat double precision, p_lng double precision) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m members; c command_centers;
begin
  select * into m from members where auth_user_id = auth.uid() and active limit 1;
  if not found then raise exception 'NOT_FOUND: member not found'; end if;
  if m.role <> 'dispatcher' then raise exception 'NOT_DISPATCHER: only the command centre (กอ.ปภ.) can do this'; end if;
  if p_lat is null or p_lng is null or p_lat not between 5.5 and 20.6 or p_lng not between 97.3 and 105.7 then
    raise exception 'VALIDATION: the location must be in Thailand';
  end if;
  update command_centers set lat = round(p_lat::numeric, 6), lng = round(p_lng::numeric, 6)
   where id = m.command_center_id returning * into c;
  insert into audit_log (action, actor_id, details)
    values ('center_location', m.id, jsonb_build_object('command_center_id', c.id, 'lat', c.lat, 'lng', c.lng));
  return jsonb_build_object('id', c.id, 'lat', c.lat, 'lng', c.lng);
end $$;
revoke all on function set_my_center_location(double precision, double precision) from public, anon;
grant execute on function set_my_center_location(double precision, double precision) to authenticated;
