-- Delete data created by backend/scripts/e2e.mjs. Keeps the real teams and members (needed to rerun e2e).
-- Data operation, not a migration: run with
--   npx supabase db query --remote --file supabase/scripts/cleanup_e2e.sql
-- Matches only: case messages starting with "[E2E", beacons uploaded by relays named "e2e-relay-*",
-- hazard zones / destinations / units / members named "[E2E]...", auth users e2e-join-* / e2e-op-* @test.local,
-- LINE drafts of Ue2e* users.
-- Order matters: cases first (their jobs, GPS trail, timeline and units go with them), then members, then units.
begin;

-- ─── cases + zones ────────────────────────────────────────
create temp table e2e_cases on commit drop as
select id from cases
 where raw_message like '[E2E%'
    or beacon_user_id in (select beacon_user_id from beacon_reports where relay_id like 'e2e-relay-%');

create temp table e2e_zones on commit drop as
select id from hazard_zones where name like '[E2E]%';

delete from audit_log      where case_id in (select id from e2e_cases);
delete from audit_log      where action in ('zone_declare', 'zone_end')
                             and (details->>'zone_id')::uuid in (select id from e2e_zones);
delete from beacon_reports where relay_id like 'e2e-relay-%';
-- clear links first so merged e2e cases can be deleted in any order
update cases set merged_into = null where id in (select id from e2e_cases);
delete from cases          where id in (select id from e2e_cases);  -- cascades to sources, units, assignments, updates, merge_suggestions, case_dispatches (+ team_positions)
delete from hazard_zones   where id in (select id from e2e_zones);
delete from destinations   where name like '[E2E]%';
delete from line_drafts    where line_user_id like 'Ue2e%';

-- ─── members + auth users (leader-tools R2, command-center dispatcher / registered unit) ──
create temp table e2e_members on commit drop as
select id, auth_user_id from members where name like '[E2E]%';
delete from audit_log where actor_id in (select id from e2e_members)
                         or (action in ('member_add', 'member_update', 'invite_regenerate', 'member_join')
                             and (details->>'member_id')::uuid in (select id from e2e_members));
-- jobs on non-e2e cases that point at an e2e member (should be none)
delete from case_dispatches where dispatched_by in (select id from e2e_members)
                               or requested_by in (select id from e2e_members)
                               or accepted_by  in (select id from e2e_members);
-- other rows that point at an e2e member with no cascade (e.g. the e2e dispatcher registered a unit,
-- made an invite, toggled self-accept, added a destination): drop the link or the row
delete from member_invites  where member_id  in (select id from e2e_members)
                               or created_by in (select id from e2e_members);
delete from backup_requests where requested_by in (select id from e2e_members);
update backup_requests   set accepted_by   = null where accepted_by   in (select id from e2e_members);
update teams             set registered_by = null where registered_by in (select id from e2e_members);
update dispatch_settings set updated_by    = null where updated_by    in (select id from e2e_members);
update destinations      set created_by    = null where created_by    in (select id from e2e_members);
update hazard_zones      set declared_by   = null where declared_by   in (select id from e2e_members);
update merge_suggestions set reviewed_by   = null where reviewed_by   in (select id from e2e_members);
update case_units        set joined_by     = null where joined_by     in (select id from e2e_members);
delete from case_assignments where member_id in (select id from e2e_members) or assigned_by in (select id from e2e_members);
delete from case_updates     where member_id in (select id from e2e_members);
delete from members    where id in (select id from e2e_members);
delete from auth.users where email like 'e2e-op-%@test.local' or email like 'e2e-join-%@test.local'
                          or email like 'late-e2e-join-%@test.local' or email like 'xe2e-join-%@test.local'
                          or email like 'e2e-unit-%@test.local';
-- e2e makes 5 /api/join tries per run (limit 10 per IP per 15 min): reset all rate-limit counters
delete from join_attempts;

-- ─── units registered by the e2e ──────────────────────────
delete from audit_log where action in ('unit_register', 'counts_change', 'team_withdraw')
                        and (details->>'team_id')::uuid in (select id from teams where name like '[E2E]%');
delete from teams where name like '[E2E]%'
   and not exists (select 1 from members m where m.team_id = teams.id)
   and not exists (select 1 from case_units u where u.team_id = teams.id)
   and not exists (select 1 from case_dispatches d where d.team_id = teams.id);   -- cascades to team_equipment

select (select count(*) from cases)             as cases_left,
       (select count(*) from beacon_reports)    as beacon_reports_left,
       (select count(*) from merge_suggestions) as merge_suggestions_left,
       (select count(*) from hazard_zones)      as hazard_zones_left,
       (select count(*) from teams)             as teams_kept,
       (select count(*) from members)           as members_kept,
       (select count(*) from members where name like '[E2E]%') as e2e_members_left,
       (select count(*) from teams where name like '[E2E]%')   as e2e_teams_left;

commit;
