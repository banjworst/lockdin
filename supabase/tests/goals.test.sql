-- Tests for step 5: goals, visibility, and sharing to groups.
-- Run with `npm run test:db` (needs Docker running for the local Supabase stack).
begin;

create extension if not exists pgtap with schema extensions;

select plan(24);

-- Arrange: Ana shares Gym (G1) with Ben and Study (G2) with Cleo. Dev runs Chess (G3).
insert into auth.users (id, email) values
  ('a2000000-0000-0000-0000-000000000001', 'ana@test.dev'),
  ('b2000000-0000-0000-0000-000000000002', 'ben@test.dev'),
  ('c2000000-0000-0000-0000-000000000003', 'cleo@test.dev'),
  ('d2000000-0000-0000-0000-000000000004', 'dev@test.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a2000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'UTC'),
  ('b2000000-0000-0000-0000-000000000002', 'ben', 'Ben', 'UTC'),
  ('c2000000-0000-0000-0000-000000000003', 'cleo', 'Cleo', 'UTC'),
  ('d2000000-0000-0000-0000-000000000004', 'dev', 'Dev', 'UTC');

insert into public.groups (id, name, timezone, owner_id) values
  ('91000000-0000-0000-0000-000000000001', 'Gym', 'UTC', 'a2000000-0000-0000-0000-000000000001'),
  ('92000000-0000-0000-0000-000000000002', 'Study', 'UTC', 'a2000000-0000-0000-0000-000000000001'),
  ('93000000-0000-0000-0000-000000000003', 'Chess', 'UTC', 'd2000000-0000-0000-0000-000000000004');

insert into public.group_members (group_id, user_id) values
  ('91000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000002'),
  ('92000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000003');

-- Switches the simulated signed-in user. Rolled back with the test.
create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

set local role authenticated;

-- ---- Creating goals ----------------------------------------------------------
select public.test_act_as('a2000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ select public.save_goal(p_title => 'Journal', p_visibility => 'private', p_group_ids => '{}') $$,
  'a user can create a private goal with no target or deadline'
);

select lives_ok(
  $$ select public.save_goal(p_title => '  Security+  ', p_visibility => 'groups',
       p_group_ids => array['91000000-0000-0000-0000-000000000001'::uuid], p_target_hours => 40, p_deadline => '2027-03-01') $$,
  'a user can create a goal shared to one of their groups'
);

select results_eq(
  $$ select title, target_hours, deadline, visibility from public.goals where title = 'Security+' $$,
  $$ values ('Security+'::text, 40.00::numeric, '2027-03-01'::date, 'groups'::text) $$,
  'the goal is saved with a trimmed title'
);

select throws_ok(
  $$ select public.save_goal(p_title => 'Sneaky', p_visibility => 'groups',
       p_group_ids => array['93000000-0000-0000-0000-000000000003'::uuid]) $$,
  'LDGRP', null, 'a user cannot share a goal to a group they are not in'
);

select throws_ok(
  $$ insert into public.goals (title) values ('Direct') $$,
  '42501', null, 'goals cannot be inserted directly (save_goal manages sharing too)'
);

select throws_ok(
  $$ select public.save_goal(p_title => '   ', p_visibility => 'private', p_group_ids => '{}') $$,
  '23514', null, 'a blank title is rejected'
);

select throws_ok(
  $$ select public.save_goal(p_title => 'Negative', p_visibility => 'private', p_group_ids => '{}', p_target_hours => -5) $$,
  '23514', null, 'a negative target is rejected'
);

select throws_ok(
  $$ select public.save_goal(p_title => 'Odd', p_visibility => 'everyone', p_group_ids => '{}') $$,
  '23514', null, 'an unknown visibility is rejected'
);

-- ---- Who can see what -------------------------------------------------------------
select public.test_act_as('b2000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select title from public.goals $$,
  $$ values ('Security+'::text) $$,
  'a group mate sees goals shared to their group, not private ones'
);

select results_eq(
  $$ select group_id from public.goal_groups $$,
  $$ values ('91000000-0000-0000-0000-000000000001'::uuid) $$,
  'a group mate can see the goal is shared to their group'
);

select public.test_act_as('c2000000-0000-0000-0000-000000000003');

select is_empty($$ select 1 from public.goals $$, 'someone in a different group sees none of them');

select public.test_act_as('d2000000-0000-0000-0000-000000000004');

select is_empty($$ select 1 from public.goals $$, 'an outsider sees no goals');

-- ---- Sharing to more groups, then making it private ---------------------------------
select public.test_act_as('a2000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ select public.save_goal(p_goal_id => (select id from public.goals where title = 'Security+'), p_title => 'Security+',
       p_visibility => 'groups', p_group_ids => array['91000000-0000-0000-0000-000000000001'::uuid, '92000000-0000-0000-0000-000000000002'::uuid], p_target_hours => 40, p_deadline => '2027-03-01') $$,
  'the owner can share a goal to a second group'
);

select public.test_act_as('c2000000-0000-0000-0000-000000000003');

select results_eq(
  $$ select g.title, gg.group_id from public.goals g join public.goal_groups gg on gg.goal_id = g.id $$,
  $$ values ('Security+'::text, '92000000-0000-0000-0000-000000000002'::uuid) $$,
  'a member sees the goal, and only the group they share with it'
);

select public.test_act_as('a2000000-0000-0000-0000-000000000001');
select from public.save_goal(p_goal_id => (select id from public.goals where title = 'Security+'), p_title => 'Security+',
  p_visibility => 'private', p_group_ids => array['91000000-0000-0000-0000-000000000001'::uuid, '92000000-0000-0000-0000-000000000002'::uuid], p_target_hours => 40, p_deadline => '2027-03-01');
select public.test_act_as('b2000000-0000-0000-0000-000000000002');

select is_empty($$ select 1 from public.goals $$, 'making a goal private hides it from every group');
select is_empty($$ select 1 from public.goal_groups $$, 'a private goal''s sharing is hidden too');

select public.test_act_as('a2000000-0000-0000-0000-000000000001');
select from public.save_goal(p_goal_id => (select id from public.goals where title = 'Security+'), p_title => 'Security+',
  p_visibility => 'groups', p_group_ids => array['91000000-0000-0000-0000-000000000001'::uuid], p_target_hours => 40, p_deadline => '2027-03-01');
select public.test_act_as('b2000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select title from public.goals $$,
  $$ values ('Security+'::text) $$,
  'sharing it again makes it visible again'
);

-- ---- Changing someone else's goal -------------------------------------------------
select throws_ok(
  $$ select public.save_goal(p_goal_id => (select id from public.goals where title = 'Security+'), p_title => 'Hacked', p_visibility => 'groups', p_group_ids => '{}') $$,
  'LDGNF', null, 'a group mate cannot edit someone else''s goal'
);

select is_empty(
  $$ delete from public.goals where title = 'Security+' returning id $$,
  'a group mate cannot delete someone else''s goal'
);

-- ---- Leaving a group unshares your goals ------------------------------------------
select from public.save_goal(p_title => 'Bench 100kg', p_visibility => 'groups',
  p_group_ids => array['91000000-0000-0000-0000-000000000001'::uuid]);
select public.test_act_as('a2000000-0000-0000-0000-000000000001');

select results_eq(
  $$ select title from public.goals where user_id = 'b2000000-0000-0000-0000-000000000002' $$,
  $$ values ('Bench 100kg'::text) $$,
  'a group mate''s shared goal is visible'
);

select public.test_act_as('b2000000-0000-0000-0000-000000000002');
delete from public.group_members where user_id = 'b2000000-0000-0000-0000-000000000002';
select public.test_act_as('a2000000-0000-0000-0000-000000000001');

select is_empty(
  $$ select 1 from public.goals where user_id = 'b2000000-0000-0000-0000-000000000002' $$,
  'after someone leaves a group, their goals are no longer shared there'
);

-- ---- Deleting -----------------------------------------------------------------------
select results_eq(
  $$ delete from public.goals where title = 'Journal' returning title $$,
  $$ values ('Journal'::text) $$,
  'the owner can delete their goal'
);

reset role;

select results_eq(
  $$ select count(*)::int from public.goal_groups gg join public.goals g on g.id = gg.goal_id
     where g.title = 'Bench 100kg' $$,
  $$ values (0) $$,
  'the unshared goal has no sharing rows left'
);

set local role anon;

select throws_ok(
  'select * from public.goals',
  '42501', null, 'signed-out visitors cannot read goals'
);

reset role;
select * from finish();
rollback;
