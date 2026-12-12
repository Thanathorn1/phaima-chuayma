-- Route a new case to the command centre whose boundary contains its pin (spec area-routing R3, first cut).
-- Film, 26 Nov 2026: live demo at ต.ไผ่กองดิน อ.บางปลาม้า on 27 Nov; until now every case went to the pilot centre.
-- First cut: the boundary is GeoJSON on command_centers.boundary (no amphoes table yet, no PostGIS).
-- Rules: only a case still at the pilot/default centre is moved; no pin or no match keeps the pilot centre (never lost);
-- a case already offered or dispatched never moves by itself. Every move is written to audit_log.
-- Boundaries: OpenStreetMap (© OpenStreetMap contributors, ODbL), อำเภอ admin relations, simplified ~100 m.

create or replace function _point_in_ring(p_lat double precision, p_lng double precision, p_ring jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare n integer := jsonb_array_length(p_ring); i integer; j integer; xi float8; yi float8; xj float8; yj float8;
        inside boolean := false;
begin
  j := n - 1;
  for i in 0 .. n - 1 loop
    xi := (p_ring->i->>0)::float8; yi := (p_ring->i->>1)::float8;
    xj := (p_ring->j->>0)::float8; yj := (p_ring->j->>1)::float8;
    if ((yi > p_lat) <> (yj > p_lat)) and (p_lng < (xj - xi) * (p_lat - yi) / (yj - yi) + xi) then
      inside := not inside;
    end if;
    j := i;
  end loop;
  return inside;
end $$;

-- GeoJSON Polygon / MultiPolygon; holes are ignored (อำเภอ boundaries have none that matter here)
create or replace function _point_in_geojson(p_lat double precision, p_lng double precision, p_geom jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare poly jsonb;
begin
  if p_geom is null or p_lat is null or p_lng is null then return false; end if;
  if p_geom->>'type' = 'Polygon' then
    return _point_in_ring(p_lat, p_lng, p_geom->'coordinates'->0);
  elsif p_geom->>'type' = 'MultiPolygon' then
    for poly in select value from jsonb_array_elements(p_geom->'coordinates') loop
      if _point_in_ring(p_lat, p_lng, poly->0) then return true; end if;
    end loop;
  end if;
  return false;
end $$;

-- the centre whose boundary holds the point; null = none (caller keeps the pilot centre). Oldest centre wins on overlap.
create or replace function _center_for_point(p_lat double precision, p_lng double precision) returns uuid
language sql stable set search_path = public as $$
  select id from command_centers
   where boundary is not null and _point_in_geojson(p_lat, p_lng, boundary)
   order by created_at limit 1
$$;

create or replace function _route_case_to_center() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_to uuid;
begin
  if new.lat is null or new.lng is null then return new; end if;
  if tg_op = 'UPDATE' then
    if new.lat is not distinct from old.lat and new.lng is not distinct from old.lng then return new; end if;
    if new.status <> 'pending' or exists (select 1 from case_dispatches d where d.case_id = new.id) then return new; end if;
  end if;
  -- only move what was left at the default: a centre set on purpose (or by a person) is kept
  if new.command_center_id is not null and new.command_center_id <> _pilot_center()
     and (tg_op = 'INSERT' or new.command_center_id is distinct from old.command_center_id) then
    return new;
  end if;
  v_to := _center_for_point(new.lat, new.lng);
  if v_to is null or v_to = new.command_center_id then return new; end if;
  if tg_op = 'UPDATE' then
    insert into audit_log (action, case_id, details)
      values ('case_reroute', new.id, jsonb_build_object('from', new.command_center_id, 'to', v_to, 'reason', 'pin moved'));
  end if;
  new.command_center_id := v_to;
  return new;
end $$;

drop trigger if exists cases_route_center on cases;
create trigger cases_route_center before insert or update of lat, lng on cases
  for each row execute function _route_case_to_center();

-- log routed inserts once the row exists (its id is final here)
create or replace function _log_case_route() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.command_center_id is distinct from _pilot_center() then
    insert into audit_log (action, case_id, details)
      values ('case_route', new.id, jsonb_build_object('to', new.command_center_id, 'reason', 'pin in centre area'));
  end if;
  return null;
end $$;
drop trigger if exists cases_route_center_log on cases;
create trigger cases_route_center_log after insert on cases for each row execute function _log_case_route();

revoke all on function _point_in_ring(double precision, double precision, jsonb),
  _point_in_geojson(double precision, double precision, jsonb), _center_for_point(double precision, double precision),
  _route_case_to_center(), _log_case_route() from public, anon, authenticated;

-- demo centres made by hand on 26 Nov (labelled สาธิต)
update command_centers set boundary = '{"type":"Polygon","coordinates":[[[99.98405,14.33672],[99.99456,14.33334],[99.99401,14.3316],[99.9904,14.33087],[99.99343,14.32918],[99.99243,14.32603],[99.99427,14.32295],[99.99233,14.32025],[99.9923,14.31117],[99.99737,14.30365],[99.99848,14.29926],[100.00109,14.29711],[100.00494,14.29676],[100.00719,14.29271],[100.00872,14.29449],[100.0119,14.29373],[100.01985,14.29694],[100.02531,14.29678],[100.03511,14.29961],[100.04715,14.29742],[100.06152,14.29737],[100.05989,14.29593],[100.06154,14.28079],[100.06459,14.28013],[100.06873,14.28542],[100.07407,14.28772],[100.07876,14.28727],[100.07985,14.29017],[100.08378,14.2883],[100.0833,14.28682],[100.08527,14.28529],[100.08436,14.28028],[100.08693,14.2852],[100.08977,14.28535],[100.0915,14.28315],[100.09583,14.28226],[100.10119,14.28352],[100.10249,14.28198],[100.10829,14.28153],[100.10917,14.28382],[100.11393,14.2844],[100.12208,14.28217],[100.12569,14.28599],[100.12819,14.285],[100.12921,14.28667],[100.13321,14.28648],[100.13412,14.28889],[100.1371,14.28759],[100.13966,14.28396],[100.15003,14.28154],[100.15131,14.27796],[100.16583,14.27158],[100.16492,14.2699],[100.17743,14.26623],[100.18099,14.26182],[100.18423,14.26183],[100.18539,14.25666],[100.19552,14.25537],[100.19453,14.24991],[100.19611,14.24974],[100.19594,14.24836],[100.20354,14.2478],[100.20411,14.25099],[100.21226,14.25084],[100.21142,14.24314],[100.22185,14.24061],[100.22351,14.23685],[100.22584,14.24109],[100.24362,14.24357],[100.24841,14.252],[100.251,14.26294],[100.24819,14.27572],[100.2512,14.28695],[100.25102,14.29171],[100.26036,14.30524],[100.26838,14.31241],[100.2701,14.31784],[100.27851,14.32006],[100.28113,14.32588],[100.27948,14.3323],[100.27718,14.3325],[100.27751,14.33903],[100.27979,14.34174],[100.27645,14.34281],[100.2784,14.34594],[100.27463,14.34803],[100.27546,14.35295],[100.27355,14.35353],[100.27336,14.35949],[100.26754,14.36191],[100.27092,14.36199],[100.2714,14.36528],[100.27027,14.36533],[100.27085,14.36686],[100.26696,14.36816],[100.26725,14.37476],[100.27105,14.37518],[100.26898,14.37649],[100.26927,14.37832],[100.27357,14.37819],[100.27401,14.38553],[100.27803,14.3926],[100.27954,14.39224],[100.28196,14.39805],[100.28857,14.3984],[100.29001,14.40118],[100.28662,14.40467],[100.27831,14.40634],[100.27582,14.40403],[100.27423,14.40504],[100.27343,14.41166],[100.26897,14.41257],[100.26755,14.41616],[100.26305,14.41964],[100.26738,14.42793],[100.26236,14.43],[100.26137,14.42865],[100.25933,14.42917],[100.25594,14.43377],[100.254,14.43301],[100.24581,14.43623],[100.25114,14.4431],[100.2461,14.45388],[100.23999,14.45418],[100.22846,14.45173],[100.22172,14.4523],[100.2212,14.44493],[100.21859,14.44404],[100.21999,14.44156],[100.21769,14.44084],[100.21787,14.43619],[100.20826,14.4375],[100.20657,14.44117],[100.20254,14.43944],[100.19287,14.43891],[100.19088,14.43817],[100.19047,14.4351],[100.18571,14.43398],[100.18518,14.43574],[100.17971,14.43428],[100.17288,14.4356],[100.17192,14.43142],[100.17059,14.43203],[100.16953,14.42966],[100.16662,14.4299],[100.16724,14.43132],[100.16489,14.43282],[100.15826,14.43061],[100.15148,14.43131],[100.13803,14.42818],[100.13671,14.43103],[100.13363,14.42987],[100.13125,14.43127],[100.12785,14.42873],[100.12159,14.43157],[100.11899,14.42967],[100.11953,14.42745],[100.11665,14.42678],[100.11267,14.42998],[100.10843,14.42973],[100.10792,14.42831],[100.10605,14.42882],[100.10587,14.4266],[100.10241,14.42717],[100.10229,14.4246],[100.09992,14.4242],[100.10055,14.4199],[100.09931,14.41782],[100.09478,14.41897],[100.08758,14.41818],[100.08774,14.41362],[100.08212,14.4103],[100.07938,14.41053],[100.07938,14.41369],[100.07677,14.41553],[100.07728,14.42093],[100.07869,14.42075],[100.07981,14.42383],[100.0767,14.42437],[100.07326,14.41699],[100.06733,14.41763],[100.06695,14.41328],[100.06573,14.41351],[100.06409,14.41004],[100.05973,14.4128],[100.05814,14.40856],[100.05297,14.40975],[100.05153,14.4058],[100.0441,14.40813],[100.04378,14.40365],[100.03001,14.40402],[100.02604,14.40061],[100.00912,14.40361],[100.00526,14.40759],[100.00214,14.4084],[99.99962,14.38911],[100.00388,14.38751],[100.00385,14.38191],[100.00254,14.37987],[99.99849,14.38028],[99.99677,14.37465],[99.99485,14.37491],[99.99385,14.37298],[99.99625,14.37163],[99.9953,14.36771],[99.99662,14.36621],[99.98561,14.34309],[99.98405,14.33672]]]}'::jsonb where name = 'ศูนย์บัญชาการเหตุการณ์ อำเภอบางปลาม้า (สาธิต)';
update command_centers set boundary = '{"type":"Polygon","coordinates":[[[100.2444,14.45875],[100.25114,14.4431],[100.24581,14.43623],[100.254,14.43301],[100.25594,14.43377],[100.25933,14.42917],[100.26137,14.42865],[100.26236,14.43],[100.26738,14.42793],[100.26305,14.41964],[100.26755,14.41616],[100.26897,14.41257],[100.27343,14.41166],[100.27423,14.40504],[100.27582,14.40403],[100.27831,14.40634],[100.28662,14.40467],[100.28694,14.40293],[100.29127,14.40024],[100.29102,14.39885],[100.29688,14.39841],[100.30125,14.40258],[100.30296,14.40082],[100.30173,14.39959],[100.30274,14.39843],[100.30713,14.40123],[100.30764,14.40338],[100.3188,14.4045],[100.32147,14.40994],[100.32408,14.41124],[100.32447,14.40881],[100.33986,14.40949],[100.35178,14.40474],[100.35253,14.40631],[100.36048,14.40047],[100.36302,14.40229],[100.36624,14.40049],[100.36651,14.40215],[100.37049,14.40186],[100.37175,14.4045],[100.39,14.40331],[100.38998,14.40456],[100.39546,14.40591],[100.39889,14.40415],[100.40901,14.40714],[100.41019,14.40437],[100.41531,14.40651],[100.41474,14.40927],[100.41608,14.40989],[100.4153,14.41117],[100.41738,14.4117],[100.41703,14.41443],[100.42182,14.41683],[100.41861,14.41892],[100.42144,14.42046],[100.41954,14.42171],[100.42063,14.42291],[100.41837,14.42617],[100.42,14.4274],[100.41909,14.42921],[100.42053,14.43118],[100.41912,14.43124],[100.4182,14.43638],[100.41616,14.43635],[100.41563,14.43875],[100.41872,14.44621],[100.41915,14.45498],[100.41616,14.45501],[100.41838,14.4624],[100.41799,14.46812],[100.4216,14.47145],[100.4182,14.47401],[100.41923,14.47937],[100.41628,14.47984],[100.41662,14.48358],[100.42173,14.48764],[100.4229,14.4923],[100.42885,14.4946],[100.42287,14.49581],[100.42292,14.49792],[100.42117,14.49687],[100.42032,14.49927],[100.4166,14.4998],[100.41082,14.50829],[100.40691,14.50721],[100.40425,14.50878],[100.40343,14.50674],[100.4015,14.50685],[100.40117,14.5085],[100.40004,14.5072],[100.39839,14.509],[100.39607,14.506],[100.39103,14.508],[100.38918,14.50718],[100.38573,14.51199],[100.37127,14.50486],[100.37101,14.49924],[100.35954,14.49944],[100.35996,14.50209],[100.35939,14.50333],[100.35946,14.5022],[100.35564,14.50257],[100.35383,14.50071],[100.34829,14.50026],[100.34613,14.49709],[100.3424,14.49559],[100.33965,14.49613],[100.33912,14.49335],[100.33316,14.49124],[100.33561,14.48593],[100.33075,14.48503],[100.33118,14.48349],[100.32949,14.48466],[100.32823,14.4836],[100.326,14.48589],[100.32733,14.48745],[100.32638,14.48869],[100.32007,14.49161],[100.31474,14.48687],[100.30852,14.49398],[100.30354,14.49215],[100.30282,14.49385],[100.29576,14.49224],[100.29341,14.49366],[100.29273,14.48646],[100.27537,14.4918],[100.27471,14.48975],[100.27109,14.48942],[100.26835,14.48496],[100.26724,14.48909],[100.26168,14.48606],[100.25735,14.48671],[100.25411,14.4841],[100.25304,14.47623],[100.24894,14.46857],[100.24602,14.46866],[100.2444,14.45875]]]}'::jsonb where name = 'ศูนย์บัญชาการเหตุการณ์ อำเภอผักไห่ (สาธิต)';

