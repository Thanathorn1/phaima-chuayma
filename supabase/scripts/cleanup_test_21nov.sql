-- Clean up test data before the 22 Nov demo (FLOW.md "ต้องทำก่อนเดโม" #3, Film 21 Nov 02:00).
-- Data operation, not a migration. Run from phaima-chuayma/:
--   npx supabase db query --remote --file supabase/scripts/cleanup_test_21nov.sql
-- Then reseed the pitch cases:
--   npx supabase db query --remote --file supabase/scripts/seed_demo.sql
--
-- Removes ONLY the rows listed by id below (checked in the DB on 21 Nov). Keeps the seed teams (ทีม 1–6),
-- the command centre, the dispatcher login, destinations and every case not listed.
-- One transaction: if anything fails, nothing is deleted.
begin;

-- ─── what to remove ───────────────────────────────────────
create temp table x_teams on commit drop as
select id from teams where id in (
  -- 10 made-up Bangkok units (21 Nov 01:02)
  '97cf74af-f813-432a-bfe7-05b2d6e3cfd3', -- หน่วยแพทย์พญาไท (จำลอง)
  'c9462b15-a025-4e1a-9ad1-9f64121b29df', -- กู้ภัยบางซื่อ (จำลอง)
  '2b848d9a-1c0f-4feb-8b8a-f3becf7086ba', -- กู้ภัยห้วยขวาง (จำลอง)
  'c47c234e-8cb6-4627-a220-cbe2702bd582', -- กู้ภัยจตุจักร (จำลอง)  (open job on the road-route test case)
  '67d73e02-0042-45fb-9fd1-3b0b47d05dee', -- กู้ภัยราชเทวี (จำลอง)
  '3581dcea-0a80-40e0-89bd-b02cc8ce5303', -- กู้ภัยลาดพร้าว (จำลอง)
  'f6e41547-d97e-41d4-a8bc-d41f65dc70fc', -- กู้ภัยบางกะปิ (จำลอง)
  '9bdc5574-a14a-4722-b04c-d754b9585177', -- กู้ภัยคลองเตย (จำลอง)
  '18321d51-c0ee-41b2-8671-ef6dd147ac8e', -- กู้ภัยดอนเมือง (จำลอง)
  '0e42cbc9-9ef7-4902-9979-53e316b42341', -- กู้ภัยธนบุรี (จำลอง)
  -- system test units
  'd3392f73-71f6-4550-80f6-1582a4486bd2', -- หน่วยทดสอบระบบ 1
  'c00def7f-ae74-4e8a-8b8c-520b084319da', -- หน่วยทดสอบระบบ 2
  '70377509-472a-4884-90de-2f66db89a45c', -- หน่วยทดสอบระบบ 3
  '659394e1-215e-4bdb-a210-d1faa13a6e92'  -- กู้ภัยทดสอบ ดินแดง (ทดสอบ)
);

create temp table x_cases on commit drop as
select id from cases where id in (
  '390b21f1-d456-481d-8b8d-e38afc72254d'  -- ทดสอบ เส้นทางตามถนน (stuck at accepted)
);

create temp table x_members on commit drop as
select id, auth_user_id from members where team_id in (select id from x_teams);

-- ─── cases ────────────────────────────────────────────────
delete from audit_log where case_id in (select id from x_cases);
update cases set merged_into = null where merged_into in (select id from x_cases);
delete from cases where id in (select id from x_cases);   -- cascades: jobs, GPS trail, units, updates, sources

-- ─── what the units left on other cases ───────────────────
delete from team_positions   where team_id in (select id from x_teams);
delete from case_dispatches  where team_id in (select id from x_teams);
delete from case_assignments where team_id in (select id from x_teams);
delete from case_updates     where team_id in (select id from x_teams);
delete from case_units       where team_id in (select id from x_teams);
delete from backup_requests  where team_id in (select id from x_teams);
update backup_requests set accepted_team_id = null, accepted_by = null where accepted_team_id in (select id from x_teams);
update cases set lead_team_id = null where lead_team_id in (select id from x_teams);

-- ─── the units' leader rows (no logins left; refs have no cascade) ──
delete from member_invites  where member_id in (select id from x_members) or created_by in (select id from x_members);
update case_dispatches   set accepted_by = null   where accepted_by   in (select id from x_members);
update case_dispatches   set requested_by = null  where requested_by  in (select id from x_members);
update case_dispatches   set dispatched_by = null where dispatched_by in (select id from x_members);
update teams             set registered_by = null where registered_by in (select id from x_members);
update case_units        set joined_by = null     where joined_by     in (select id from x_members);
update hazard_zones      set declared_by = null   where declared_by   in (select id from x_members);
update merge_suggestions set reviewed_by = null   where reviewed_by   in (select id from x_members);
update destinations      set created_by = null    where created_by    in (select id from x_members);
update dispatch_settings set updated_by = null    where updated_by    in (select id from x_members);
delete from case_assignments where member_id in (select id from x_members) or assigned_by in (select id from x_members);
delete from case_updates     where member_id in (select id from x_members);
delete from audit_log        where actor_id  in (select id from x_members);
delete from members where id in (select id from x_members);
delete from auth.users where id in (select auth_user_id from x_members where auth_user_id is not null);

-- ─── the units ────────────────────────────────────────────
delete from audit_log where action in ('unit_register', 'counts_change', 'team_withdraw')
                        and (details->>'team_id')::uuid in (select id from x_teams);
delete from teams where id in (select id from x_teams);   -- cascades: team_equipment

select (select count(*) from teams where kind <> 'command') as units_left,
       (select count(*) from cases)                         as cases_left,
       (select count(*) from case_dispatches where status not in ('completed', 'declined', 'cancelled')) as open_jobs,
       (select count(*) from auth.users)                    as logins;

commit;
