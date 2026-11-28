-- Tests for weekly totals and the group leaderboard: Monday-to-Sunday weeks on the
-- group's (or user's) clock, which goals count, ranking, and who can see what.
-- Run with `npm run test:db` (needs Docker running).
--
-- now() is fixed for the whole test transaction, so "this week" sessions end at now()
-- and "last week" sessions end one second before this week starts. Weeks count each
-- session's running stretches, so every finished session here gets the stretch the
-- timer would have recorded.
begin;

create extension if not exists pgtap with schema extensions;

select plan(30);

-- ---- Week edges --------------------------------------------------------------------
select results_eq(
  $$ select starts_at, ends_at, first_day, last_day
     from private.week_bounds('America/Chicago', '2026-11-30 05:59:59+00') $$,
  $$ values ('2026-11-23 06:00:00+00'::timestamptz, '2026-11-30 06:00:00+00'::timestamptz,
             '2026-11-23'::date, '2026-11-29'::date) $$,
  'Sunday 11:59:59 PM Central Time is still in the week that began the Monday before'
);

select results_eq(
  $$ select starts_at, first_day from private.week_bounds('America/Chicago', '2026-11-30 06:00:00+00') $$,
  $$ values ('2026-11-30 06:00:00+00'::timestamptz, '2026-11-30'::date) $$,
  'the week resets at Monday midnight on the given clock'
);

select results_eq(
  $$ select starts_at, ends_at, ends_at - starts_at
     from private.week_bounds('America/Chicago', '2026-03-05 12:00:00+00') $$,
  $$ values ('2026-03-02 06:00:00+00'::timestamptz, '2026-03-09 05:00:00+00'::timestamptz, interval '167 hours') $$,
  'a week with the spring DST change still runs Monday midnight to Monday midnight local time'
);

select results_eq(
  $$ select first_day, last_day from private.week_bounds('Asia/Tokyo', '2026-11-29 16:00:00+00', 1) $$,
  $$ values ('2026-11-23'::date, '2026-11-29'::date) $$,
  'weeks_ago moves back whole weeks (Monday 1 AM in Tokyo, one week back)'
);

select results_eq(
  $$ select first_day from private.week_bounds('UTC', '2026-11-27 12:00:00+00', -3) $$,
  $$ values ('2026-11-23'::date) $$,
  'a negative weeks_ago is treated as this week, never a future week'
);

-- ---- Arrange -----------------------------------------------------------------------
-- Ana and Ben share Study Hall (individual mode, Central Time) and Cert Crew (common
-- mode, UTC). Cleo is in neither.
insert into auth.users (id, email) values
  ('a7000000-0000-0000-0000-000000000001', 'ana@test.dev'),
  ('b7000000-0000-0000-0000-000000000002', 'ben@test.dev'),
  ('c7000000-0000-0000-0000-000000000003', 'cleo@test.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a7000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'America/Chicago'),
  ('b7000000-0000-0000-0000-000000000002', 'ben', 'Ben', 'UTC'),
  ('c7000000-0000-0000-0000-000000000003', 'cleo', 'Cleo', 'UTC');

insert into public.groups (id, name, timezone, owner_id, goal_mode) values
  ('97000000-0000-0000-0000-000000000001', 'Study Hall', 'America/Chicago', 'a7000000-0000-0000-0000-000000000001', 'individual'),
  ('97000000-0000-0000-0000-000000000002', 'Cert Crew', 'UTC', 'a7000000-0000-0000-0000-000000000001', 'common');
insert into public.group_members (group_id, user_id) values
  ('97000000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000002'),
  ('97000000-0000-0000-0000-000000000002', 'b7000000-0000-0000-0000-000000000002');

insert into public.goals (id, user_id, title, visibility) values
  ('98000000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000001', 'Security+', 'groups'),
  ('98000000-0000-0000-0000-000000000002', 'a7000000-0000-0000-0000-000000000001', 'Journal', 'private'),
  ('98000000-0000-0000-0000-000000000003', 'a7000000-0000-0000-0000-000000000001', 'Spanish', 'groups'),
  ('98000000-0000-0000-0000-000000000004', 'b7000000-0000-0000-0000-000000000002', 'Gym', 'groups');
insert into public.goals (id, group_id, title)
values ('98000000-0000-0000-0000-000000000005', '97000000-0000-0000-0000-000000000002', 'Team Security+');

-- Security+ and Gym are shared to Study Hall. Journal keeps a sharing row while private.
-- Security+ is also shared to Cert Crew, where common mode hides it. Spanish is unshared.
insert into public.goal_groups (goal_id, group_id) values
  ('98000000-0000-0000-0000-000000000001', '97000000-0000-0000-0000-000000000001'),
  ('98000000-0000-0000-0000-000000000004', '97000000-0000-0000-0000-000000000001'),
  ('98000000-0000-0000-0000-000000000002', '97000000-0000-0000-0000-000000000001'),
  ('98000000-0000-0000-0000-000000000001', '97000000-0000-0000-0000-000000000002');

-- Finished sessions: this week (ending now) and last week (ending just before this week).
insert into public.sessions (user_id, goal_id, started_at, ended_at, duration_seconds, end_reason) values
  ('a7000000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000001', now() - interval '1 hour', now(), 3600, 'stopped'),
  ('a7000000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000002', now() - interval '2 hours', now(), 7200, 'stopped'),
  ('a7000000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000003', now() - interval '30 minutes', now(), 1800, 'stopped'),
  ('b7000000-0000-0000-0000-000000000002', '98000000-0000-0000-0000-000000000004', now() - interval '30 minutes', now(), 1800, 'stopped'),
  ('a7000000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000005', now() - interval '1 hour', now(), 3000, 'stopped'),
  ('b7000000-0000-0000-0000-000000000002', '98000000-0000-0000-0000-000000000005', now() - interval '1 hour', now(), 3000, 'stopped');

insert into public.sessions (user_id, goal_id, started_at, ended_at, duration_seconds, end_reason)
select 'a7000000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000001',
       b.starts_at - interval '601 seconds', b.starts_at - interval '1 second', 600, 'stopped'
from private.week_bounds('America/Chicago', now()) b;

-- Ana's Security+ session that ran from 15 minutes before this week's reset (Central
-- Time) to 5 minutes after it.
insert into public.sessions (user_id, goal_id, started_at, ended_at, duration_seconds, end_reason)
select 'a7000000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000001',
       b.starts_at - interval '15 minutes', b.starts_at + interval '5 minutes', 1200, 'stopped'
from private.week_bounds('America/Chicago', now()) b;

insert into public.session_stretches (session_id, user_id, goal_id, started_at, ended_at)
select id, user_id, goal_id, ended_at - make_interval(secs => duration_seconds), ended_at
from public.sessions s
where ended_at is not null
  and not exists (select 1 from public.session_stretches st where st.session_id = s.id);

-- Running now: Ben on Gym for an hour, and Ana on Spanish for 2 hours 30 minutes, past
-- the 2-hour "Still Lockd In?" mark that settling hasn't applied yet.
insert into public.sessions (user_id, goal_id, started_at, running_since) values
  ('b7000000-0000-0000-0000-000000000002', '98000000-0000-0000-0000-000000000004', now() - interval '1 hour', now() - interval '1 hour'),
  ('a7000000-0000-0000-0000-000000000001', '98000000-0000-0000-0000-000000000003', now() - interval '150 minutes', now() - interval '150 minutes');

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

select ok(
  not has_function_privilege('anon', 'public.group_leaderboard(uuid, integer, uuid)', 'execute'),
  'signed-out visitors cannot read leaderboards'
);

select ok(
  not has_function_privilege('anon', 'public.my_weekly_totals(integer)', 'execute'),
  'signed-out visitors cannot read weekly totals'
);

-- ---- Individual mode leaderboard ---------------------------------------------------
set local role authenticated;
select public.test_act_as('a7000000-0000-0000-0000-000000000001');

select results_eq(
  $$ select username, total_seconds, rank from public.group_leaderboard('97000000-0000-0000-0000-000000000001') $$,
  $$ values ('ben'::text, 5400::bigint, 1), ('ana'::text, 3900::bigint, 2) $$,
  'only goals shared to the group count (not private or unshared goals), running time included'
);

select results_eq(
  $$ select username, running_from = now() - interval '1 hour', running_until = now() + interval '1 hour'
     from public.group_leaderboard('97000000-0000-0000-0000-000000000001') where running_from is not null $$,
  $$ values ('ben'::text, true, true) $$,
  'a running session says when it started counting and when its check-in pause will stop it'
);

select results_eq(
  $$ select distinct week_first_day, week_last_day from public.group_leaderboard('97000000-0000-0000-0000-000000000001') $$,
  $$ select first_day, last_day from private.week_bounds('America/Chicago', now()) $$,
  'the leaderboard week is Monday to Sunday on the group''s clock'
);

select results_eq(
  $$ select username, total_seconds, rank from public.group_leaderboard('97000000-0000-0000-0000-000000000001', 1) $$,
  $$ values ('ana'::text, 1500::bigint, 1), ('ben'::text, 0::bigint, null::integer) $$,
  'a session across the reset is split: the 15 minutes before midnight count toward last week, the 5 after toward this week'
);

select results_eq(
  $$ select username, total_seconds, rank
     from public.group_leaderboard('97000000-0000-0000-0000-000000000001', 0, '98000000-0000-0000-0000-000000000004') $$,
  $$ values ('ben'::text, 5400::bigint, 1), ('ana'::text, 0::bigint, null::integer) $$,
  'filtering by one goal counts only that goal'
);

select is(
  (select count(*)::int from public.group_leaderboard('97000000-0000-0000-0000-000000000001', 0, '98000000-0000-0000-0000-000000000002')
   where total_seconds > 0),
  0,
  'filtering by a private goal still counts nothing for the group'
);

select results_eq(
  $$ select distinct weeks_of_history from public.group_leaderboard('97000000-0000-0000-0000-000000000001') $$,
  $$ values (0) $$,
  'a group created this week has no past weeks'
);

select public.test_act_as('b7000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select username, total_seconds, rank from public.group_leaderboard('97000000-0000-0000-0000-000000000001') $$,
  $$ values ('ben'::text, 5400::bigint, 1), ('ana'::text, 3900::bigint, 2) $$,
  'every member sees the same board'
);

-- ---- Common mode leaderboard -------------------------------------------------------
select results_eq(
  $$ select username, total_seconds, rank from public.group_leaderboard('97000000-0000-0000-0000-000000000002') $$,
  $$ values ('ana'::text, 3000::bigint, 1), ('ben'::text, 3000::bigint, 1) $$,
  'in common mode only the common goal counts (not personal goals shared there), and ties share a rank'
);

select results_eq(
  $$ select distinct week_first_day from public.group_leaderboard('97000000-0000-0000-0000-000000000002') $$,
  $$ select first_day from private.week_bounds('UTC', now()) $$,
  'each group uses its own clock'
);

-- ---- Group timezone and history ----------------------------------------------------
select public.test_act_as('a7000000-0000-0000-0000-000000000001');

select throws_ok(
  $$ update public.groups set timezone = 'Asia/Tokyo' where id = '97000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'an admin can''t change the group''s timezone after creating it'
);

select lives_ok(
  $$ update public.groups set name = 'Study Hall 2' where id = '97000000-0000-0000-0000-000000000001' $$,
  'an admin can still rename the group'
);

reset role;
select throws_ok(
  $$ update public.groups set timezone = 'Asia/Tokyo' where id = '97000000-0000-0000-0000-000000000001' $$,
  '42501', null,
  'nothing can change a group''s timezone, not even code that runs as the database owner'
);

-- The write trigger keeps created_at fixed, so step around it to age the group.
alter table public.groups disable trigger groups_before_write;
update public.groups set created_at = now() - interval '3 weeks' where id = '97000000-0000-0000-0000-000000000002';
alter table public.groups enable trigger groups_before_write;
set local role authenticated;

select results_eq(
  $$ select distinct weeks_of_history from public.group_leaderboard('97000000-0000-0000-0000-000000000002') $$,
  $$ values (3) $$,
  'weeks_of_history counts the weeks back to the group''s creation'
);

-- ---- Outsiders ---------------------------------------------------------------------
select public.test_act_as('c7000000-0000-0000-0000-000000000003');

select is(
  (select count(*)::int from public.group_leaderboard('97000000-0000-0000-0000-000000000001')),
  0,
  'someone outside the group gets an empty leaderboard'
);

select is(
  (select count(*)::int from public.group_leaderboard('97000000-0000-0000-0000-000000000002', 1)),
  0,
  'someone outside the group cannot read past weeks either'
);

select is(
  (select count(*)::int from public.my_weekly_totals()),
  0,
  'someone with no sessions has no weekly totals'
);

select is(
  (select count(*)::int from public.session_stretches),
  0,
  'someone outside the group sees none of its members'' running stretches'
);

-- ---- My weekly totals --------------------------------------------------------------
select public.test_act_as('a7000000-0000-0000-0000-000000000001');

select results_eq(
  $$ select goal_title, group_name, total_seconds, running_from from public.my_weekly_totals() $$,
  $$ values ('Spanish'::text, null::text, 9000::bigint, null::timestamptz),
            ('Journal'::text, null::text, 7200::bigint, null::timestamptz),
            ('Security+'::text, null::text, 3900::bigint, null::timestamptz),
            ('Team Security+'::text, 'Cert Crew'::text, 3000::bigint, null::timestamptz) $$,
  'your own totals include every goal, private ones too; a running session past its check-in counts only 2 hours and stops ticking'
);

select results_eq(
  $$ select goal_title, total_seconds from public.my_weekly_totals(1) $$,
  $$ values ('Security+'::text, 1500::bigint) $$,
  'last week''s totals use your own clock and include the part of a session before the reset'
);

select public.test_act_as('b7000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select goal_title, total_seconds, running_until = now() + interval '1 hour' from public.my_weekly_totals() $$,
  $$ values ('Gym'::text, 5400::bigint, true), ('Team Security+'::text, 3000::bigint, null) $$,
  'weekly totals only ever include your own sessions, running ones too'
);

-- Ben leaves Cert Crew: his time there stays his, but the goal's name is no longer his to see.
reset role;
delete from public.group_members
where group_id = '97000000-0000-0000-0000-000000000002' and user_id = 'b7000000-0000-0000-0000-000000000002';
set local role authenticated;
select public.test_act_as('b7000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select goal_title, group_name, total_seconds from public.my_weekly_totals() $$,
  $$ values ('Gym'::text, null::text, 5400::bigint), (null::text, null::text, 3000::bigint) $$,
  'after leaving a group, your time on its common goal still counts in your totals, without its name'
);

select public.test_act_as('a7000000-0000-0000-0000-000000000001');

select results_eq(
  $$ select username, total_seconds from public.group_leaderboard('97000000-0000-0000-0000-000000000002') $$,
  $$ values ('ana'::text, 3000::bigint) $$,
  'and he drops off that group''s leaderboard'
);

select * from finish();
rollback;
