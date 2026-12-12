-- Demo data for the pitch (fake people, fake LINE ids, made-up teams). Safe to run more than once.
-- Data operation, not a migration: run with
--   npx supabase db query --remote --file supabase/scripts/seed_demo.sql
-- Remove with supabase/scripts/cleanup_demo.sql.
--
-- Demo scene (ai-context/00_PROJECT.md): leader-b (ทีม 4, no boat) accepts the roof case → requests a boat
-- → leader-a (ทีม 3, has a boat) joins → map shows 2 teams on one case.
begin;

-- Teams: the 5 seed teams from the bootcamp triage rules (ทีม 3 and ทีม 4 already exist, test members)
-- + ทีม 6, a made-up Bangkok team for the road-cameras demo. Expect teams = 6, demo_cases = 7 after a clean run.
insert into teams (name, zone, capabilities, status, lat, lng)
select v.name, v.zone, v.caps, v.status::team_status, v.lat, v.lng
from (values
  ('ทีม 1 มูลนิธิสว่างเมือง', 'อ.เมือง',   '{stretcher}'::text[],       'available', 18.7950, 98.9900),
  ('ทีม 2 อาสาแม่ริม',       'อ.แม่ริม',  '{boat,stretcher}'::text[],  'busy',      18.9100, 98.9500),
  ('ทีม 3 กู้ภัยสารภี',        'อ.สารภี',   '{boat,stretcher}'::text[],  'available', 18.7700, 99.0050),
  ('ทีม 4 USAR เชียงใหม่',     'อ.เมือง',   '{usar,stretcher}'::text[],  'available', 18.8100, 98.9700),
  ('ทีม 5 อาสาสันทราย',       'อ.สันทราย', '{4x4,boat}'::text[],         'available', 18.8500, 99.0400),
  -- Bangkok, for the road-cameras demo only (.kiro/specs/road-cameras: cameras are dense there).
  -- Made-up team, about 9 km from both Bangkok demo cases so distances look real.
  ('ทีม 6 กู้ภัยดินแดง (จำลอง กทม.)', 'กทม. เขตดินแดง', '{boat,stretcher}'::text[], 'available', 13.7700, 100.5550)
) v(name, zone, caps, status, lat, lng)
where not exists (select 1 from teams t where t.name = v.name);

-- Pending cases. created_at is staggered so the queue shows different wait times.
create temp table demo_cases on commit drop as
select * from (values
  ('[DEMO] ติดอยู่บนหลังคา น้ำท่วม มีเด็ก 2 คน ช่วยด้วย', 'flood'::hazard_type, 5, 'ติดบนหลังคา น้ำท่วมสูง มีเด็ก 2 คน',
   18.7097, 99.0386, 'บ้านเลขที่ 12 ต.ยางเนิ้ง อ.สารภี', 3, '{child}'::text[], 'self'::reporter_type, 'Udemo0001', 25),
  ('[DEMO] แม่ติดเตียง เดินไม่ได้ น้ำถึงอกแล้วและกำลังขึ้น', 'flood', 5, 'ผู้สูงอายุติดเตียง น้ำระดับอกและกำลังขึ้น',
   18.7883, 98.9853, 'ซอยวัดเกตุ อ.เมือง', 2, '{elderly,bedridden}', 'on_behalf', 'Udemo0002', 40),
  ('[DEMO] น้ำท่วมถึงเข่า ออกจากบ้านไม่ได้ ขอน้ำดื่ม', 'flood', 2, 'น้ำระดับเข่า ต้องการน้ำดื่ม',
   18.6878, 98.9205, 'หมู่ 4 อ.หางดง', 4, '{}', 'self', 'Udemo0003', 15),
  ('[DEMO] แผ่นดินไหว ตึกร้าว มีคนติดอยู่ชั้น 3 ได้ยินเสียงตอบ', 'earthquake', 4, 'อาคารร้าว คนติดชั้น 3 ยังได้ยินเสียง',
   18.9136, 98.9443, 'หอพักใกล้ตลาด อ.แม่ริม', 1, '{}', 'on_behalf', 'Udemo0004', 10),
  ('[DEMO] ดินสไลด์ปิดทาง รถออกไม่ได้ มีคนท้อง', 'landslide', 4, 'ดินสไลด์ปิดถนน มีหญิงตั้งครรภ์',
   18.8494, 99.0410, 'บ้านป่าไผ่ อ.สันทราย', 5, '{pregnant}', 'self', 'Udemo0005', 5),
  -- Bangkok (road-cameras demo). Pins are within ~0.5 km of cameras in camera.longdo.com/feed (19 Nov):
  -- ประชาชื่น ← แยกประชานิเวศน์ / ประชานุกูล cameras · พระราม 4 คลองเตย ← แยกทางด่วนพระราม4 cameras.
  ('[DEMO] น้ำท่วมถนนสูง รถดับกลางถนน มีผู้สูงอายุในรถ ออกมาไม่ได้', 'flood', 4, 'รถดับกลางน้ำท่วม มีผู้สูงอายุติดในรถ',
   13.8380, 100.5435, 'ถนนประชาชื่น ใกล้แยกประชานิเวศน์ เขตจตุจักร กทม.', 2, '{elderly}', 'on_behalf', 'Udemo0006', 20),
  ('[DEMO] น้ำท่วมเข้าบ้านถึงเอว มีเด็กเล็ก ออกจากซอยไม่ได้', 'flood', 4, 'น้ำระดับเอว มีเด็กเล็ก ออกจากซอยไม่ได้',
   13.7200, 100.5560, 'ชุมชนริมถนนพระราม 4 เขตคลองเตย กทม.', 4, '{child}', 'self', 'Udemo0007', 35)
) v(raw_message, hazard_type, urgency, summary, lat, lng, address, people_count, vulnerable, reporter_type,
    line_uid, minutes_ago);

with ins as (
  insert into cases (raw_message, hazard_type, urgency, summary, lat, lng, address, people_count, vulnerable,
                     reporter_type, reporter_line_uid, credibility, created_at)
  select d.raw_message, d.hazard_type, d.urgency, d.summary, d.lat, d.lng, d.address, d.people_count, d.vulnerable,
         d.reporter_type, d.line_uid, 'medium', now() - make_interval(mins => d.minutes_ago)
    from demo_cases d
   where not exists (select 1 from cases c where c.raw_message = d.raw_message)
  returning id, raw_message, reporter_line_uid
)
insert into case_sources (case_id, channel, raw_message, line_user_id)
select id, 'line', raw_message, reporter_line_uid from ins;

-- ─── command dispatch (migration 20261119040000) ──────────
-- The row that holds the demo กอ.ปภ. centre's staff (the centre itself is command_centers, seeded by the migration).
-- Dispatcher accounts: `npm run make-dispatcher` in backend/ (no passwords in this file).
insert into teams (name, zone, kind, capabilities, status, lat, lng)
select 'กอ.ปภ. จังหวัดเชียงใหม่ (จำลอง)', 'จ.เชียงใหม่', 'command', '{}', 'available', 18.7883, 98.9853
 where not exists (select 1 from teams where kind = 'command');

-- unit kinds + stock lists (made up), only where the unit has no list yet
update teams set kind = 'boat' where name in ('ทีม 3 กู้ภัยสารภี', 'ทีม 6 กู้ภัยดินแดง (จำลอง กทม.)') and kind = 'rescue';
update teams set kind = 'usar' where name = 'ทีม 4 USAR เชียงใหม่' and kind = 'rescue';
insert into team_equipment (team_id, item, qty)
select t.id, v.item, v.qty
  from (values
    ('ทีม 1 มูลนิธิสว่างเมือง', 'stretcher', 2), ('ทีม 1 มูลนิธิสว่างเมือง', 'ambulance', 1),
    ('ทีม 2 อาสาแม่ริม', 'boat', 1), ('ทีม 2 อาสาแม่ริม', 'stretcher', 1),
    ('ทีม 3 กู้ภัยสารภี', 'boat', 2), ('ทีม 3 กู้ภัยสารภี', 'stretcher', 2), ('ทีม 3 กู้ภัยสารภี', 'oxygen', 1),
    ('ทีม 4 USAR เชียงใหม่', 'usar', 1), ('ทีม 4 USAR เชียงใหม่', 'stretcher', 3), ('ทีม 4 USAR เชียงใหม่', 'heavy_machinery', 1),
    ('ทีม 5 อาสาสันทราย', 'boat', 1), ('ทีม 5 อาสาสันทราย', '4x4', 2),
    ('ทีม 6 กู้ภัยดินแดง (จำลอง กทม.)', 'boat', 2), ('ทีม 6 กู้ภัยดินแดง (จำลอง กทม.)', 'stretcher', 2)
  ) v(team, item, qty)
  join teams t on t.name = v.team
 where not exists (select 1 from team_equipment e where e.team_id = t.id);

-- command-center R2: where each unit comes from + people count (made up), only where not set yet
update teams t set people_total = v.n, org_name = coalesce(t.org_name, v.org)
  from (values ('ทีม 1 มูลนิธิสว่างเมือง', 6, 'มูลนิธิสว่างเมือง อ.เมือง'), ('ทีม 2 อาสาแม่ริม', 5, 'อาสาสมัคร อ.แม่ริม'),
               ('ทีม 3 กู้ภัยสารภี', 8, 'เทศบาลตำบลสารภี'), ('ทีม 4 USAR เชียงใหม่', 10, 'USAR จังหวัดเชียงใหม่'),
               ('ทีม 5 อาสาสันทราย', 6, 'อาสาสมัคร อ.สันทราย'), ('ทีม 6 กู้ภัยดินแดง (จำลอง กทม.)', 8, 'จำลอง กทม.')) v(name, n, org)
 where t.name = v.name and t.people_total is null;

-- R6b hospitals / shelters (made up "(จำลอง)" names on real-ish spots), only if the centre has none yet
insert into destinations (name, kind, lat, lng, phone, capacity, status)
select v.name, v.kind, v.lat, v.lng, v.phone, v.cap, 'open'
  from (values
    ('รพ.นครพิงค์ (จำลอง)', 'hospital', 18.8467, 98.9786, '053999200', null::int),
    ('รพ.มหาราชนครเชียงใหม่ (จำลอง)', 'hospital', 18.7898, 98.9739, '053936150', null),
    ('ศูนย์พักพิงชั่วคราว ม.แม่โจ้ (จำลอง)', 'shelter', 18.8960, 99.0120, null, 200),
    ('ศูนย์พักพิงวัดสารภี (จำลอง)', 'shelter', 18.7090, 99.0390, null, 80),
    ('จุดแจกเสบียง อบต.หนองหาร (จำลอง)', 'supply_point', 18.9010, 99.0040, null, null)
  ) v(name, kind, lat, lng, phone, cap)
 where not exists (select 1 from destinations);

-- readable case codes (จังหวัด · จุดสังเกต · อำเภอ · ตำบล · NNN); new real cases get theirs from Longdo
select assign_case_code(c.id, v.province, v.landmark, v.district, v.subdistrict)
  from (values
    ('[DEMO] ติดอยู่บนหลังคา%', 'เชียงใหม่', null, 'สารภี', 'ยางเนิ้ง'),
    ('[DEMO] แม่ติดเตียง%', 'เชียงใหม่', 'วัดเกตุ', 'เมืองเชียงใหม่', 'วัดเกต'),
    ('[DEMO] น้ำท่วมถึงเข่า%', 'เชียงใหม่', null, 'หางดง', 'หางดง'),
    ('[DEMO] แผ่นดินไหว%', 'เชียงใหม่', 'ตลาดแม่ริม', 'แม่ริม', 'ริมใต้'),
    ('[DEMO] ดินสไลด์%', 'เชียงใหม่', 'บ้านป่าไผ่', 'สันทราย', 'ป่าไผ่'),
    ('[DEMO] น้ำท่วมถนนสูง%', 'กรุงเทพมหานคร', 'แยกประชานิเวศน์', 'เขตจตุจักร', 'แขวงลาดยาว'),
    ('[DEMO] น้ำท่วมเข้าบ้านถึงเอว%', 'กรุงเทพมหานคร', 'ถนนพระราม 4', 'เขตคลองเตย', 'แขวงคลองเตย')
  ) v(pattern, province, landmark, district, subdistrict)
  join cases c on c.raw_message like v.pattern and c.code is null;

select (select count(*) from teams where kind <> 'command')            as teams,
       (select count(*) from teams where kind = 'command')             as command_centres,
       (select count(*) from cases where raw_message like '[DEMO]%')   as demo_cases,
       (select count(*) from cases where raw_message like '[DEMO]%' and code is not null) as demo_codes,
       (select count(*) from case_sources)                             as sources;

commit;
