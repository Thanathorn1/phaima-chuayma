-- Make the [DEMO] cases look fresh again without deleting anything (Film, 19 Nov: cases sat for 22-23 h
-- and every card turned red "เกินเป้า 30 นาที").
-- Spreads created_at so the newest [DEMO] case is 5 minutes old and the oldest is 40 minutes old, in the same
-- order as before. Status, teams and timeline are not touched; for a full reset use cleanup_demo.sql + seed_demo.sql.
-- Data operation, not a migration. Run right before a demo:
--   npx supabase db query --remote --file supabase/scripts/refresh_demo_times.sql
begin;

with ranked as (
  select id,
         row_number() over (order by created_at desc, id) - 1 as pos,
         count(*) over () as n
    from cases
   where raw_message like '[DEMO]%'
)
update cases c
   set created_at = now() - make_interval(
         mins => case when r.n = 1 then 5 else 5 + round(35.0 * r.pos / (r.n - 1))::int end)
  from ranked r
 where c.id = r.id;

select count(*)                                                         as demo_cases,
       round(min(extract(epoch from now() - created_at) / 60))          as newest_min,
       round(max(extract(epoch from now() - created_at) / 60))          as oldest_min
  from cases
 where raw_message like '[DEMO]%';

commit;
