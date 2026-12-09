-- Tests for my_status_people(): group mates and accepted friends only.
-- Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email) values
  ('a7000000-0000-0000-0000-000000000001', 'ana@status.dev'),
  ('b7000000-0000-0000-0000-000000000002', 'ben@status.dev'),
  ('c7000000-0000-0000-0000-000000000003', 'cleo@status.dev'),
  ('d7000000-0000-0000-0000-000000000004', 'dan@status.dev'),
  ('e7000000-0000-0000-0000-000000000005', 'eve@status.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a7000000-0000-0000-0000-000000000001', 'ana_status', 'Ana', 'UTC'),
  ('b7000000-0000-0000-0000-000000000002', 'ben_status', 'Ben', 'UTC'),
  ('c7000000-0000-0000-0000-000000000003', 'cleo_status', 'Cleo', 'UTC'),
  ('d7000000-0000-0000-0000-000000000004', 'dan_status', 'Dan', 'UTC'),
  ('e7000000-0000-0000-0000-000000000005', 'eve_status', 'Eve', 'UTC');

-- Ana and Ben share a group; Ana and Cleo are friends; Eve has only asked to be Ana's friend.
insert into public.groups (id, name, timezone, owner_id)
values ('97000000-0000-0000-0000-000000000001', 'Crew', 'UTC', 'a7000000-0000-0000-0000-000000000001');
insert into public.group_members (group_id, user_id)
values ('97000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000002');
insert into public.connections (requester_id, addressee_id) values
  ('a7000000-0000-0000-0000-000000000001', 'c7000000-0000-0000-0000-000000000003'),
  ('e7000000-0000-0000-0000-000000000005', 'a7000000-0000-0000-0000-000000000001');
update public.connections set status = 'accepted' where addressee_id = 'c7000000-0000-0000-0000-000000000003';

-- A second group in common mode with a common goal; and a common goal Ana's not part of.
insert into public.groups (id, name, timezone, owner_id, goal_mode) values
  ('97000000-0000-0000-0000-000000000002', 'Team', 'UTC', 'a7000000-0000-0000-0000-000000000001', 'common'),
  ('97000000-0000-0000-0000-000000000003', 'Other', 'UTC', 'd7000000-0000-0000-0000-000000000004', 'common');
insert into public.goals (id, group_id, title) values
  ('67000000-0000-0000-0000-000000000001', '97000000-0000-0000-0000-000000000002', 'Team Sec+'),
  ('67000000-0000-0000-0000-000000000002', '97000000-0000-0000-0000-000000000003', 'Other goal');

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

set local role authenticated;

select public.test_act_as('a7000000-0000-0000-0000-000000000001');
select results_eq(
  $$ select display_name from public.my_status_people() $$,
  $$ values ('Ben'), ('Cleo') $$,
  'Ana sees her group mate and her friend, by name; not a stranger or a pending request'
);

select public.test_act_as('d7000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.my_status_people()), 0, 'Someone with no groups or friends sees no one');

select public.test_act_as('b7000000-0000-0000-0000-000000000002');
select results_eq(
  $$ select display_name from public.my_status_people() $$,
  $$ values ('Ana') $$,
  'Ben sees only Ana, not her friends'
);

select public.test_act_as('a7000000-0000-0000-0000-000000000001');
select results_eq(
  $$ select title, group_name from public.my_common_goals() $$,
  $$ values ('Team Sec+', 'Team') $$,
  'Ana can log to her common-mode group''s goal, not another group''s'
);
select public.test_act_as('b7000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.my_common_goals()), 0, 'Ben isn''t in Team, so he has no common goals');

select * from finish();
rollback;
