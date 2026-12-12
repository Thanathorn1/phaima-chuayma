-- Fresh cases for testing the unit screen (/unit) and the กอ.ปภ. screen (/command) with the test unit
-- "หน่วยทดสอบ (ทดสอบ)" (backend: npm run make-test-unit). Asked by Film/Donnie, 20 Nov.
-- No LINE id on these cases → no LINE push, no OA quota. Fake phone, fake place names.
-- Safe to run again: it first removes the previous test cases (and their jobs), then makes 3 new pending ones.
-- Touches nothing else (real cases, other units, [DEMO] pitch cases stay as they are).
-- Run from phaima-chuayma/:
--   npx supabase db query --remote --file supabase/scripts/seed_unit_test.sql
begin;

create temp table old_test on commit drop as
select id from cases where raw_message like '[DEMO][ทดสอบหน่วย]%';

delete from audit_log where case_id in (select id from old_test);
update cases set merged_into = null where merged_into in (select id from old_test);
delete from cases where id in (select id from old_test);   -- cascades to jobs, GPS trail, units, updates

-- the test unit is free again (its jobs went with the old cases)
update teams set status = 'available' where name = 'หน่วยทดสอบ (ทดสอบ)' and status = 'busy';

-- 3 pending cases 1–3 km from the test unit's base (18.79, 98.99)
insert into cases (raw_message, hazard_type, urgency, summary, lat, lng, address, people_count, vulnerable,
                   reporter_type, reporter_contact, reporter_line_uid, credibility, created_at)
values
  ('[DEMO][ทดสอบหน่วย] น้ำท่วมถึงเอว ติดอยู่ในบ้าน มีผู้สูงอายุ', 'flood', 5, 'น้ำระดับเอว ผู้สูงอายุติดในบ้าน',
   18.7985, 98.9985, '(ทดสอบ) ซอยจำลอง 1', 2, '{elderly}', 'self', '0800000001', null, 'medium', now() - interval '6 minutes'),
  ('[DEMO][ทดสอบหน่วย] น้ำเข้าบ้าน มีเด็กเล็ก ขอเรือ', 'flood', 4, 'น้ำเข้าบ้าน มีเด็กเล็ก ต้องการเรือ',
   18.7810, 99.0050, '(ทดสอบ) ชุมชนจำลอง 2', 3, '{child}', 'on_behalf', '0800000002', null, 'medium', now() - interval '3 minutes'),
  ('[DEMO][ทดสอบหน่วย] น้ำท่วมถนน ขอน้ำดื่ม', 'flood', 2, 'น้ำท่วมถนน ต้องการน้ำดื่ม',
   18.8020, 98.9800, '(ทดสอบ) ถนนจำลอง 3', 4, '{}', 'self', '0800000003', null, 'medium', now() - interval '1 minute');

select assign_case_code(c.id, 'ทดสอบ', null, 'หน่วยทดสอบ', null)
  from cases c where c.raw_message like '[DEMO][ทดสอบหน่วย]%' and c.code is null;

select code, summary, status, reporter_line_uid is null as no_line
  from cases where raw_message like '[DEMO][ทดสอบหน่วย]%' order by created_at;

commit;
