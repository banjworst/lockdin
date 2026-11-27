-- RLS, privacy, and cap tests for groups and group_members.
-- Run with `npm run test:db` (needs Docker running for the local Supabase stack).
begin;

create extension if not exists pgtap with schema extensions;

select plan(25);

-- Arrange: Alice (will create a group), Bob (will join it), Carol (outsider).
-- Rows are looked up by the test users' fixed ids, never by name, so leftover local
-- data (e.g. from e2e runs) cannot interfere.
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-000000000001', 'alice@test.dev'),
  ('b0000000-0000-0000-0000-000000000002', 'bob@test.dev'),
  ('c0000000-0000-0000-0000-000000000003', 'carol@test.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a0000000-0000-0000-0000-000000000001', 'alice', 'Alice', 'America/New_York'),
  ('b0000000-0000-0000-0000-000000000002', 'bob', 'Bob', 'America/Chicago'),
  ('c0000000-0000-0000-0000-000000000003', 'carol', 'Carol', 'America/Los_Angeles');

-- Switches the simulated signed-in user. Created inside the test transaction, so the
-- final rollback removes it.
create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

set local role authenticated;

-- ---- Creating a group -----------------------------------------------------
select public.test_act_as('a0000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ insert into public.groups (name, description, timezone)
     values ('  Cert Crew  ', 'Security+ by March', 'America/New_York') $$,
  'a user can create a group'
);

select results_eq(
  $$ select name, owner_id from public.groups $$,
  $$ values ('Cert Crew'::text, 'a0000000-0000-0000-0000-000000000001'::uuid) $$,
  'the creator owns the group and its name is trimmed'
);

select results_eq(
  $$ select user_id, role from public.group_members $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid, 'admin'::text) $$,
  'the creator is added as the group''s admin'
);

select throws_ok(
  $$ insert into public.groups (name, timezone, owner_id)
     values ('Spoofed', 'UTC', 'b0000000-0000-0000-0000-000000000002') $$,
  '42501',
  null,
  'a user cannot create a group owned by someone else'
);

select throws_ok(
  $$ insert into public.groups (name, timezone) values ('Bad Zone', 'Mars/Olympus') $$,
  '22023',
  null,
  'a group with an unknown timezone is rejected'
);

select throws_ok(
  $$ insert into public.groups (name, timezone) values ('   ', 'UTC') $$,
  '23514',
  null,
  'a group with a blank name is rejected'
);

select throws_ok(
  $$ insert into public.group_members (group_id, user_id)
     select id, 'c0000000-0000-0000-0000-000000000003' from public.groups where owner_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'members cannot be added directly by clients (invites come in step 4)'
);

-- Bob joins (simulating the step 4 invite flow).
reset role;
insert into public.group_members (group_id, user_id)
select id, 'b0000000-0000-0000-0000-000000000002' from public.groups where owner_id = 'a0000000-0000-0000-0000-000000000001';
set local role authenticated;

-- ---- What members and outsiders can see ------------------------------------
select public.test_act_as('b0000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select name from public.groups $$,
  $$ values ('Cert Crew'::text) $$,
  'a member can see the group'
);

select results_eq(
  $$ select count(*)::int from public.group_members $$,
  $$ values (2) $$,
  'a member can see everyone in the group'
);

select results_eq(
  $$ select username from public.profiles order by username $$,
  $$ values ('alice'::text), ('bob'::text) $$,
  'a member can see the profiles of people in their groups, and no one else'
);

select public.test_act_as('c0000000-0000-0000-0000-000000000003');

select is_empty($$ select 1 from public.groups $$, 'an outsider cannot see the group');
select is_empty($$ select 1 from public.group_members $$, 'an outsider cannot see its members');
select results_eq(
  $$ select username from public.profiles $$,
  $$ values ('carol'::text) $$,
  'an outsider can see only their own profile'
);

-- ---- Who can change what -------------------------------------------------
select public.test_act_as('b0000000-0000-0000-0000-000000000002');

select is_empty(
  $$ update public.groups set name = 'Bob''s Crew' returning id $$,
  'a regular member cannot rename the group'
);

select is_empty(
  $$ update public.groups set description = 'Bob was here', timezone = 'UTC' returning id $$,
  'a regular member cannot change the description or timezone'
);

select is_empty(
  $$ update public.group_members set role = 'admin'
     where user_id = 'b0000000-0000-0000-0000-000000000002' returning user_id $$,
  'a regular member cannot make themselves admin'
);

select is_empty(
  $$ delete from public.groups returning id $$,
  'a regular member cannot delete the group'
);

select public.test_act_as('c0000000-0000-0000-0000-000000000003');

select is_empty(
  $$ delete from public.group_members
     where user_id = 'b0000000-0000-0000-0000-000000000002' returning user_id $$,
  'an outsider cannot remove a member'
);

select public.test_act_as('a0000000-0000-0000-0000-000000000001');

select results_eq(
  $$ update public.groups set name = 'Cert Crew 2026' returning name $$,
  $$ values ('Cert Crew 2026'::text) $$,
  'an admin can rename the group'
);

select results_eq(
  $$ update public.groups set description = 'Exam on March 3', timezone = 'America/Denver'
     returning description, timezone $$,
  $$ values ('Exam on March 3'::text, 'America/Denver'::text) $$,
  'an admin can change the description and timezone'
);

select throws_ok(
  $$ update public.groups set timezone = 'Mars/Olympus' $$,
  '22023',
  null,
  'an admin cannot set an unknown timezone'
);

select throws_ok(
  $$ update public.groups set owner_id = 'b0000000-0000-0000-0000-000000000002' $$,
  '42501',
  null,
  'nobody can change a group''s owner directly'
);

select public.test_act_as('b0000000-0000-0000-0000-000000000002');

select results_eq(
  $$ delete from public.group_members
     where user_id = 'b0000000-0000-0000-0000-000000000002' returning user_id $$,
  $$ values ('b0000000-0000-0000-0000-000000000002'::uuid) $$,
  'a member can leave a group'
);

-- ---- 25-member cap ----------------------------------------------------------
reset role;

-- Fill the group to the cap: Alice plus 24 generated members.
with new_users as (
  insert into auth.users (id, email)
  select gen_random_uuid(), 'filler' || n || '@test.dev' from generate_series(1, 25) n
  returning id, email
), new_profiles as (
  insert into public.profiles (id, username, display_name, timezone)
  select id, split_part(email, '@', 1), 'Filler', 'UTC' from new_users
  returning id, username
)
insert into public.group_members (group_id, user_id)
select g.id, p.id
from public.groups g, new_profiles p
where g.owner_id = 'a0000000-0000-0000-0000-000000000001' and p.username <> 'filler25';

select results_eq(
  $$ select count(*)::int from public.group_members m
     join public.groups g on g.id = m.group_id where g.owner_id = 'a0000000-0000-0000-0000-000000000001' $$,
  $$ values (25) $$,
  'a group can hold 25 members'
);

select throws_ok(
  $$ insert into public.group_members (group_id, user_id)
     select g.id, p.id from public.groups g, public.profiles p
     where g.owner_id = 'a0000000-0000-0000-0000-000000000001' and p.username = 'filler25' $$,
  'LDFUL',
  'Group is full (25 members max)',
  'a 26th member is rejected'
);

select * from finish();
rollback;
