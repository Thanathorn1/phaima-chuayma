-- Photos / videos / notes on a case from the reporter and the units (21 Nov, replaces road cameras).
-- Optional for everyone. Files live in a PRIVATE Supabase Storage bucket; nobody gets a public link:
-- the API hands out short-lived signed URLs (upload: 2 h, view: 10 min).
-- Limits (also checked in the API): photo ≤ 10 MB, video ≤ 25 MB (~30 s at 720p), note ≤ 1000 chars,
-- at most 30 items per case and 10 from the reporter.

-- ─── bucket (no storage.objects policies = only the service role can touch it) ───
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('case-media', 'case-media', false, 26214400,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif',
              'video/mp4', 'video/quicktime', 'video/webm', 'video/3gpp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ─── table ────────────────────────────────────────────────
create table case_media (
  id           uuid primary key default gen_random_uuid(),
  case_id      uuid not null references cases(id) on delete cascade,
  kind         text not null check (kind in ('photo', 'video', 'note')),
  by_reporter  boolean not null default false,
  member_id    uuid references members(id) on delete set null,   -- null for the reporter
  team_id      uuid references teams(id) on delete set null,
  storage_path text unique check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.[a-z0-9]{2,4}$'),
  content_type text check (length(content_type) <= 40),
  size_bytes   integer check (size_bytes between 1 and 26214400),
  note         text check (length(note) <= 1000),
  status       text not null default 'pending' check (status in ('pending', 'ready')),
  created_at   timestamptz not null default now(),
  ready_at     timestamptz,
  check ((kind = 'note') = (storage_path is null)),
  check (kind <> 'note' or length(btrim(coalesce(note, ''))) > 0)
);
create index case_media_case_idx on case_media (case_id, created_at);
alter table case_media enable row level security;
create policy staff_read on case_media for select to authenticated using (is_staff());
alter publication supabase_realtime add table case_media;

-- ─── add one item (the API checked the token / key for the reporter path) ───
-- p_member_id null = the reporter (via tracking link or the LINE server). Notes are ready at once,
-- files stay 'pending' until the API has seen the uploaded object.
create or replace function add_case_media(p_case_id uuid, p_member_id uuid, p_kind text, p_path text,
                                          p_content_type text, p_size integer, p_note text)
returns case_media
language plpgsql security definer set search_path = public as $$
declare c cases; m members; r case_media; v_total int; v_reporter int;
begin
  select * into c from cases where id = p_case_id;
  if not found or c.merged_into is not null then raise exception 'NOT_FOUND: case not found'; end if;
  if c.status = 'done' and c.closed_at < now() - interval '24 hours' then
    raise exception 'CASE_CLOSED: this case was closed more than a day ago';
  end if;

  if p_member_id is not null then
    m := _active_member(p_member_id);
    if m.role <> 'dispatcher' and not exists (
         select 1 from case_dispatches d where d.case_id = c.id and d.team_id = m.team_id
            and d.status in ('accepted', 'en_route', 'on_scene', 'transporting', 'problem', 'completed'))
       and not exists (select 1 from case_units u where u.case_id = c.id and u.team_id = m.team_id) then
      raise exception 'NOT_IN_CASE: your unit is not on this case';
    end if;
  end if;

  select count(*), count(*) filter (where by_reporter) into v_total, v_reporter
    from case_media where case_id = c.id;
  if v_total >= 30 then raise exception 'MEDIA_LIMIT: this case already has 30 photos/videos/notes'; end if;
  if p_member_id is null and v_reporter >= 10 then
    raise exception 'MEDIA_LIMIT: you can send up to 10 photos/videos/notes for one case';
  end if;

  insert into case_media (case_id, kind, by_reporter, member_id, team_id, storage_path, content_type, size_bytes,
                          note, status, ready_at)
  values (c.id, p_kind, p_member_id is null, m.id, m.team_id, p_path, p_content_type, p_size,
          nullif(btrim(coalesce(p_note, '')), ''),
          case when p_kind = 'note' then 'ready' else 'pending' end,
          case when p_kind = 'note' then now() end)
  returning * into r;
  return r;
end $$;

revoke execute on function add_case_media(uuid, uuid, text, text, text, integer, text) from public, anon, authenticated;
grant execute on function add_case_media(uuid, uuid, text, text, text, integer, text) to service_role;
