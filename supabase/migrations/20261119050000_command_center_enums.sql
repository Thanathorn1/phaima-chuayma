-- Film's spec .kiro/specs/command-center (19 Nov, field visit Mae Jo). Enum changes go first, in their own
-- migration, because a new enum value cannot be used in the same transaction that adds it.
alter type member_role rename value 'operator' to 'dispatcher';   -- R1: role name in the spec

-- R3 case status flow: pending → dispatched → accepted → on_scene → (transporting) → done · any active → problem
alter type case_status add value if not exists 'dispatched' after 'pending';
alter type case_status add value if not exists 'on_scene' after 'in_progress';
alter type case_status add value if not exists 'transporting' after 'on_scene';
alter type case_status add value if not exists 'problem' after 'transporting';

alter type dispatch_status add value if not exists 'transporting' after 'on_scene';
