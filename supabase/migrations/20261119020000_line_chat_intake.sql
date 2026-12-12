-- LINE chat intake (.kiro/specs/line-chat-intake/requirements.md on main).
-- The bot keeps one draft per LINE user (texts + location) and turns it into a case with POST /api/cases.
-- Later texts can be added to the same case as a follow-up. Backend (service role) only.

create table line_drafts (
  line_user_id  text primary key check (length(line_user_id) between 1 and 100),
  texts         text[] not null default '{}' check (cardinality(texts) <= 20),
  lat           double precision check (lat between -90 and 90),
  lng           double precision check (lng between -180 and 180),
  address       text check (length(address) <= 300),
  reporter_type reporter_type,
  pending_text  text check (length(pending_text) <= 1000),
  last_case_id  uuid references cases(id) on delete set null,
  last_case_at  timestamptz,
  updated_at    timestamptz not null default now()
);
create index line_drafts_updated_idx on line_drafts (updated_at);
-- personal text (PDPA): RLS on, no policy → no client can read it
alter table line_drafts enable row level security;

-- POST /api/cases/:id/followups. Classify runs in the backend first; p_urgency is its result on the whole message.
-- Never changes status, team or location. urgency can go up, never down.
create or replace function add_case_followup(p_case_id uuid, p_line_user_id text, p_text text,
                                             p_reporter_type reporter_type, p_urgency smallint) returns cases
language plpgsql security definer set search_path = public as $$
declare c cases; v_text text;
begin
  select * into c from cases where id = p_case_id for update;
  if not found then raise exception 'NOT_FOUND: case not found'; end if;
  if c.reporter_line_uid is distinct from p_line_user_id then
    raise exception 'NOT_REPORTER: only the person who reported this case can add to it';
  end if;
  if c.status = 'done' then raise exception 'INVALID_STATE: case is closed'; end if;
  v_text := nullif(trim(coalesce(p_text, '')), '');
  if v_text is null and p_reporter_type is null then
    raise exception 'VALIDATION: send text or reporter_type';
  end if;

  if v_text is not null then
    insert into case_sources (case_id, channel, raw_message, line_user_id) values (c.id, 'line', v_text, p_line_user_id);
  end if;
  -- staff cannot read case_sources, so the dashboard sees follow-ups in raw_message (Thai time)
  update cases
     set raw_message   = case when v_text is null then raw_message
                              else concat_ws(E'\n', raw_message,
                                     '[เพิ่มเติม ' || to_char(now() at time zone 'Asia/Bangkok', 'HH24:MI') || '] ' || v_text) end,
         reporter_type = coalesce(p_reporter_type, reporter_type),
         urgency       = greatest(urgency, coalesce(p_urgency, urgency))
   where id = c.id
   returning * into c;
  insert into audit_log (action, case_id, details)
    values ('followup', c.id, jsonb_build_object('has_text', v_text is not null,
                                                 'reporter_type', p_reporter_type, 'urgency', c.urgency));
  return c;
end $$;

revoke execute on function add_case_followup(uuid, text, text, reporter_type, smallint) from public, anon, authenticated;
grant execute on function add_case_followup(uuid, text, text, reporter_type, smallint) to service_role;
