-- Delete the demo cases from seed_demo.sql (and anything done to them during a demo run).
-- Keeps teams so test members still work. Run with
--   npx supabase db query --remote --file supabase/scripts/cleanup_demo.sql
begin;

create temp table demo_ids on commit drop as
select id from cases where raw_message like '[DEMO]%';

-- demo case numbers start again from 001 after a reseed
delete from case_code_counters
 where prefix in (select regexp_replace(code, ' · [0-9]+$', '') from cases where id in (select id from demo_ids) and code is not null);
delete from audit_log where case_id in (select id from demo_ids);
delete from cases     where id in (select id from demo_ids);  -- cascades to sources, units, assignments, updates

-- teams may have been marked busy during the demo
update teams set status = 'available' where name <> 'ทีม 2 อาสาแม่ริม' and status = 'busy';

select (select count(*) from cases where raw_message like '[DEMO]%') as demo_cases_left;

commit;
