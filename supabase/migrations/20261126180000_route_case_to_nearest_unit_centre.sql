-- Pins outside every centre boundary go to the centre of the nearest rescue unit (Film, 26 Nov 2026:
-- "ปักหมุดใกล้หน่วยไหนที่สุดก็ไปแจ้งที่หน่วยนั้น"). Boundary match still wins; no unit with a base = pilot centre.
-- Straight-line distance to each unit's base (teams.lat/lng), any status, so a busy area still gets its own centre.
create or replace function _center_for_point(p_lat double precision, p_lng double precision) returns uuid
language sql stable set search_path = public as $$
  select coalesce(
    (select id from command_centers
      where boundary is not null and _point_in_geojson(p_lat, p_lng, boundary)
      order by created_at limit 1),
    (select t.command_center_id from teams t
      where t.kind <> 'command' and t.lat is not null and t.lng is not null and t.command_center_id is not null
        and p_lat is not null and p_lng is not null
      order by 2 * 6371 * asin(sqrt(power(sin(radians(t.lat - p_lat) / 2), 2)
             + cos(radians(p_lat)) * cos(radians(t.lat)) * power(sin(radians(t.lng - p_lng) / 2), 2)))
      limit 1))
$$;
revoke all on function _center_for_point(double precision, double precision) from public, anon, authenticated;
