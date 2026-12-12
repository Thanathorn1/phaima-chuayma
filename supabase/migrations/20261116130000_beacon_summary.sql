-- Review 16 พ.ย.: a beacon does not know the hazard, so status 3 must not say "under debris".
-- Only the summary text changes. No table, column or API change. Safe to run more than once.
-- Owner: อั้ม (02).

create or replace function ingest_beacon_reports(p_relay_id text, p_reports jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  v_report_id uuid;
  v_case cases;
  v_user text;
  v_status smallint;
  v_battery smallint;
  v_lat double precision;
  v_lng double precision;
  v_obs timestamptz;
  v_urgency smallint;
  n_accepted int := 0;
  n_duplicate int := 0;
  n_created int := 0;
  n_updated int := 0;
begin
  if jsonb_typeof(p_reports) <> 'array' then
    raise exception 'VALIDATION: reports must be an array';
  end if;

  -- oldest first, so the latest packet ends up on the case
  for r in
    select value from jsonb_array_elements(p_reports) order by (value->>'observed_at')::timestamptz
  loop
    v_user    := r->>'beacon_user_id';
    v_status  := (r->>'status_code')::smallint;
    v_battery := (r->>'battery')::smallint;
    v_lat     := (r->>'lat')::double precision;
    v_lng     := (r->>'lng')::double precision;
    v_obs     := (r->>'observed_at')::timestamptz;

    v_report_id := null;
    insert into beacon_reports (beacon_user_id, status_code, battery, lat, lng, observed_at, seen_at,
                                rssi, relay_id, raw_payload)
    values (v_user, v_status, v_battery, v_lat, v_lng, v_obs, (r->>'seen_at')::timestamptz,
            (r->>'rssi')::smallint, p_relay_id, r->>'raw_payload')
    on conflict (beacon_user_id, observed_at) do nothing
    returning id into v_report_id;

    if v_report_id is null then
      n_duplicate := n_duplicate + 1;
      continue;
    end if;
    n_accepted := n_accepted + 1;

    v_case := null;
    if v_status >= 2 then
      v_urgency := case when v_status = 3 then 5 else 4 end;

      insert into cases (hazard_type, status, urgency, summary, lat, lng, people_count, reporter_type,
                         credibility, beacon_user_id, beacon_status, beacon_battery, beacon_last_seen_at)
      values ('other', 'pending', v_urgency,
              case when v_status = 3 then 'สัญญาณ SOS: ติดอยู่ ออกเองไม่ได้'
                   else 'สัญญาณ SOS: บาดเจ็บ ต้องการความช่วยเหลือ' end,
              v_lat, v_lng, 1, 'self', 'needs_review', v_user, v_status, v_battery, v_obs)
      on conflict (beacon_user_id) where beacon_user_id is not null and status <> 'done' do nothing
      returning * into v_case;

      if v_case.id is not null then
        n_created := n_created + 1;
        insert into case_sources (case_id, channel, raw_message) values (v_case.id, 'ble', r->>'raw_payload');
        insert into audit_log (action, case_id, details)
          values ('beacon_create', v_case.id, jsonb_build_object('relay_id', p_relay_id, 'beacon_user_id', v_user));
      else
        select * into v_case from cases
         where beacon_user_id = v_user and status <> 'done'
         for update;
        if v_obs > coalesce(v_case.beacon_last_seen_at, '-infinity'::timestamptz) then
          update cases
             set lat = v_lat, lng = v_lng,
                 beacon_status = v_status, beacon_battery = v_battery, beacon_last_seen_at = v_obs,
                 urgency = greatest(urgency, v_urgency)
           where id = v_case.id;
          n_updated := n_updated + 1;
        end if;
      end if;
    else
      -- status 1 (safe): keep the position on an open case, but never close it automatically
      update cases
         set lat = v_lat, lng = v_lng,
             beacon_status = v_status, beacon_battery = v_battery, beacon_last_seen_at = v_obs
       where beacon_user_id = v_user and status <> 'done'
         and v_obs > coalesce(beacon_last_seen_at, '-infinity'::timestamptz)
      returning * into v_case;
      if v_case.id is not null then n_updated := n_updated + 1; end if;
    end if;

    if v_case.id is not null then
      update beacon_reports set case_id = v_case.id where id = v_report_id;
    end if;
  end loop;

  return jsonb_build_object('accepted', n_accepted, 'duplicates', n_duplicate,
                            'cases_created', n_created, 'cases_updated', n_updated);
end $$;

-- create or replace keeps grants, but restate them so this file stands on its own
revoke execute on function ingest_beacon_reports(text, jsonb) from public, anon, authenticated;
grant execute on function ingest_beacon_reports(text, jsonb) to service_role;

-- existing beacon cases with the old wording
update cases
   set summary = 'สัญญาณ SOS: ติดอยู่ ออกเองไม่ได้'
 where beacon_user_id is not null
   and summary = 'สัญญาณ SOS: ติดอยู่ใต้ซากอาคาร';
