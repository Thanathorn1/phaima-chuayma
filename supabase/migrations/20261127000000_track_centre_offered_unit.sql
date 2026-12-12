-- Tracking page (R10): show the reporter which command centre handles the case (name + pinned location) and a unit
-- the centre has sent but that has not confirmed yet (status offered, base only, never a live position).
-- Film, 27 Nov 2026. Patches the live track_case text so nothing else in it changes.
do $$
declare d text := pg_get_functiondef('track_case(text)'::regprocedure);
begin
  if position('''center''' in d) = 0 then
    d := replace(d, '''destination'', c.destination,',
      '''destination'', c.destination,
    ''center'', (select jsonb_build_object(''name'', cc.name, ''lat'', cc.lat, ''lng'', cc.lng)
                 from command_centers cc where cc.id = c.command_center_id),');
    d := replace(d, 'd.status in (''accepted'', ''en_route'', ''on_scene'', ''transporting'', ''problem'', ''completed'')',
                    'd.status in (''offered'', ''accepted'', ''en_route'', ''on_scene'', ''transporting'', ''problem'', ''completed'')');
    if position('''center''' in d) = 0 or position('''offered'', ''accepted''' in d) = 0 then
      raise exception 'track_case: text not found, patch by hand';
    end if;
    execute d;
  end if;
end $$;
