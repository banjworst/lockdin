-- Tests for group goal modes: individual goals vs one common goal.
-- Run with `npm run test:db` (needs Docker running for the local Supabase stack).
begin;

create extension if not exists pgtap with schema extensions;

select plan(18);

-- Arrange: Ana (admin) and Ben share Cert Crew; Cleo is an outsider.
insert into auth.users (id, email) values
  ('a3000000-0000-0000-0000-000000000001', 'ana@test.dev'),
  ('b3000000-0000-0000-0000-000000000002', 'ben@test.dev'),
  ('c3000000-0000-0000-0000-000000000003', 'cleo@test.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a3000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'UTC'),
  ('b3000000-0000-0000-0000-000000000002', 'ben', 'Ben', 'UTC'),
  ('c3000000-0000-0000-0000-000000000003', 'cleo', 'Cleo', 'UTC');

insert into public.groups (id, name, timezone, owner_id)
values ('94000000-0000-0000-0000-000000000001', 'Cert Crew', 'UTC', 'a3000000-0000-0000-0000-000000000001');
insert into public.group_members (group_id, user_id)
values ('94000000-0000-0000-0000-000000000001', 'b3000000-0000-0000-0000-000000000002');

-- Switches the simulated signed-in user. Rolled back with the test.
create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

select is(
  (select goal_mode from public.groups where id = '94000000-0000-0000-0000-000000000001'),
  'individual',
  'new groups start in individual mode'
);

set local role authenticated;

-- Ben shares a personal goal to the group.
select public.test_act_as('b3000000-0000-0000-0000-000000000002');
select from public.save_goal(p_title => 'Ben''s Security+', p_visibility => 'groups',
  p_group_ids => array['94000000-0000-0000-0000-000000000001'::uuid]);

select public.test_act_as('a3000000-0000-0000-0000-000000000001');

select results_eq(
  $$ select title from public.goals $$,
  $$ values ('Ben''s Security+'::text) $$,
  'in individual mode, members see each other''s shared goals'
);

-- ---- Switching modes -----------------------------------------------------------------
select public.test_act_as('b3000000-0000-0000-0000-000000000002');

select is_empty(
  $$ update public.groups set goal_mode = 'common' returning id $$,
  'a regular member cannot change the group''s goal mode'
);

select throws_ok(
  $$ select public.save_group_goal('94000000-0000-0000-0000-000000000001', 'Takeover') $$,
  'LDPRM', null, 'a regular member cannot set the common goal'
);

select public.test_act_as('a3000000-0000-0000-0000-000000000001');

select results_eq(
  $$ update public.groups set goal_mode = 'common' returning goal_mode $$,
  $$ values ('common'::text) $$,
  'an admin can switch the group to a common goal'
);

select is_empty(
  $$ select 1 from public.goals where title = 'Ben''s Security+' $$,
  'in common mode, members'' personal goals are hidden from the group'
);

select is_empty(
  $$ select 1 from public.goal_groups $$,
  'in common mode, where personal goals were shared is hidden too'
);

select public.test_act_as('b3000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select count(*)::int from public.goal_groups $$,
  $$ values (1) $$,
  'the goal''s owner still sees their own sharing choice (it is kept, not deleted)'
);

-- ---- The common goal ---------------------------------------------------------------
select public.test_act_as('a3000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ select public.save_group_goal('94000000-0000-0000-0000-000000000001', 'Security+ together', 500, '2027-03-01') $$,
  'an admin can set the common goal'
);

select results_eq(
  $$ select public.save_group_goal('94000000-0000-0000-0000-000000000001', 'Security+ as a team', 600)
     = (select id from public.goals where group_id = '94000000-0000-0000-0000-000000000001') $$,
  $$ values (true) $$,
  'setting it again updates the same goal (one per group)'
);

select results_eq(
  $$ select title, target_hours, user_id is null, visibility from public.goals
     where group_id = '94000000-0000-0000-0000-000000000001' $$,
  $$ values ('Security+ as a team'::text, 600.00::numeric, true, 'groups'::text) $$,
  'the common goal belongs to the group, not a person'
);

select public.test_act_as('b3000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select title from public.goals where group_id is not null $$,
  $$ values ('Security+ as a team'::text) $$,
  'members see the common goal'
);

select is_empty(
  $$ delete from public.goals where group_id is not null returning id $$,
  'a regular member cannot delete the common goal'
);

select public.test_act_as('c3000000-0000-0000-0000-000000000003');

select is_empty($$ select 1 from public.goals $$, 'outsiders cannot see the common goal');

-- ---- Rules the database enforces for everyone --------------------------------------
reset role;

select throws_ok(
  $$ insert into public.goals (group_id, title) values ('94000000-0000-0000-0000-000000000001', 'Second') $$,
  '23505', null, 'a group cannot have two common goals'
);

select throws_ok(
  $$ update public.groups set goal_mode = 'both' where id = '94000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'an unknown goal mode is rejected'
);

-- ---- Switching back -------------------------------------------------------------------
set local role authenticated;
select public.test_act_as('a3000000-0000-0000-0000-000000000001');
update public.groups set goal_mode = 'individual' where id = '94000000-0000-0000-0000-000000000001';

select results_eq(
  $$ select title from public.goals where user_id is not null $$,
  $$ values ('Ben''s Security+'::text) $$,
  'switching back to individual mode shows members'' shared goals again'
);

select results_eq(
  $$ delete from public.goals where group_id is not null returning title $$,
  $$ values ('Security+ as a team'::text) $$,
  'an admin can delete the common goal'
);

reset role;
select * from finish();
rollback;
