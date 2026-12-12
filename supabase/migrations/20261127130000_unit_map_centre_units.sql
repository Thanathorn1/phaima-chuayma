-- /unit map (Film, 27 Nov 2026): a unit sees where its command centre is and where the other units of the same centre
-- stand by (base, status, main equipment), to know who is near when it needs backup.
-- Never another unit's cases or live position: exact victim locations stay with the assigned unit (PDPA, AGENTS.md).
-- The member comes from auth.uid(), never from an argument.
create or replace function my_unit_map() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m members;
begin
  select * into m from members where auth_user_id = auth.uid() and active limit 1;
  if not found then raise exception 'NOT_FOUND: member not found'; end if;
  return jsonb_build_object(
    'center', (select jsonb_build_object('name', cc.name, 'lat', cc.lat, 'lng', cc.lng)
                 from command_centers cc where cc.id = m.command_center_id and cc.lat is not null),
    'teams', coalesce((select jsonb_agg(jsonb_build_object(
                 'id', t.id, 'name', t.name, 'status', t.status, 'lat', t.lat, 'lng', t.lng,
                 'kit', (select string_agg(_item_th(e.item) || ' ' || e.qty, ' · ' order by e.item)
                           from team_equipment e where e.team_id = t.id and e.qty > 0))
                 order by t.name)
               from teams t
              where t.command_center_id = m.command_center_id and t.kind <> 'command'
                and t.id is distinct from m.team_id and t.lat is not null and t.lng is not null), '[]'::jsonb));
end $$;
revoke all on function my_unit_map() from public, anon;
grant execute on function my_unit_map() to authenticated;
