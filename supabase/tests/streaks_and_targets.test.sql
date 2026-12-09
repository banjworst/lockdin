-- Tests for weekly targets (owner only), Resting history, and streak days (PRD 4.9;
-- decisions P1-P3). Fixed timestamps, so the result doesn't depend on when it runs.
-- Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(14);

-- ---- Arrange -----------------------------------------------------------------------
-- Ana is on Central Time; Ben on UTC. They share a group, so they can see each other's sessions.
insert into auth.users (id, email) values
  ('a2000000-0000-0000-0000-000000000001', 'ana@streak.dev'),
  ('b2000000-0000-0000-0000-000000000002', 'ben@streak.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a2000000-0000-0000-0000-000000000001', 'ana_streak', 'Ana', 'America/Chicago'),
  ('b2000000-0000-0000-0000-000000000002', 'ben_streak', 'Ben', 'UTC');

insert into public.groups (id, name, timezone, owner_id)
values ('92000000-0000-0000-0000-000000000001', 'Crew', 'UTC', 'a2000000-0000-0000-0000-000000000001');
insert into public.group_members (group_id, user_id)
values ('92000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000002');

insert into public.goals (id, user_id, title, visibility) values
  ('62000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', 'Piano', 'groups'),
  ('62000000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000002', 'Chess', 'groups');
insert into public.goal_groups (goal_id, group_id) values
  ('62000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001'),
  ('62000000-0000-0000-0000-000000000002', '92000000-0000-0000-0000-000000000001');

-- Ana: Nov 2 (Chicago); one session from 23:30 Nov 3 to 00:30 Nov 4 (Chicago); and a
-- paused, unfinished session on Nov 6 that doesn't count yet.
insert into public.sessions (id, user_id, goal_id, started_at, ended_at, paused_at, duration_seconds, end_reason) values
  ('72000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001',
   '2026-11-02 15:00Z', '2026-11-02 16:00Z', null, 3600, 'stopped'),
  ('72000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001',
   '2026-11-04 05:30Z', '2026-11-04 06:30Z', null, 3600, 'stopped'),
  ('72000000-0000-0000-0000-000000000003', 'a2000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001',
   '2026-11-06 15:00Z', null, '2026-11-06 16:00Z', 3600, null),
  ('72000000-0000-0000-0000-000000000004', 'b2000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000002',
   '2026-11-10 15:00Z', '2026-11-10 16:00Z', null, 3600, 'stopped');

insert into public.session_stretches (session_id, user_id, goal_id, started_at, ended_at) values
  ('72000000-0000-0000-0000-000000000001', 'a2000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001',
   '2026-11-02 15:00Z', '2026-11-02 16:00Z'),
  ('72000000-0000-0000-0000-000000000002', 'a2000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001',
   '2026-11-04 05:30Z', '2026-11-04 06:30Z'),
  ('72000000-0000-0000-0000-000000000003', 'a2000000-0000-0000-0000-000000000001', '62000000-0000-0000-0000-000000000001',
   '2026-11-06 15:00Z', '2026-11-06 16:00Z'),
  ('72000000-0000-0000-0000-000000000004', 'b2000000-0000-0000-0000-000000000002', '62000000-0000-0000-0000-000000000002',
   '2026-11-10 15:00Z', '2026-11-10 16:00Z');

-- Ana rests from noon Nov 8 to noon Nov 9 (UTC), which is Nov 8 and Nov 9 in Chicago.
insert into public.user_statuses (user_id, state, updated_at)
values ('a2000000-0000-0000-0000-000000000001', 'resting', '2026-11-08 12:00Z');
update public.user_statuses set state = 'off_the_clock', updated_at = '2026-11-09 12:00Z'
where user_id = 'a2000000-0000-0000-0000-000000000001';
-- Ben starts Resting and is still Resting.
insert into public.user_statuses (user_id, state, updated_at)
values ('b2000000-0000-0000-0000-000000000002', 'resting', now() - interval '1 hour');

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

-- ---- Row-level security on ----------------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.weekly_targets'::regclass),
  'weekly_targets has row-level security on'
);
select ok(
  (select relrowsecurity from pg_class where oid = 'public.resting_periods'::regclass),
  'resting_periods has row-level security on'
);

-- ---- Resting history ---------------------------------------------------------------
select results_eq(
  $$ select started_at, ended_at from public.resting_periods
     where user_id = 'a2000000-0000-0000-0000-000000000001' $$,
  $$ values ('2026-11-08 12:00Z'::timestamptz, '2026-11-09 12:00Z'::timestamptz) $$,
  'Going Resting and back records one closed period'
);
select is(
  (select count(*)::int from public.resting_periods
   where user_id = 'b2000000-0000-0000-0000-000000000002' and ended_at is null),
  1,
  'Someone still Resting has an open period'
);

-- ---- Weekly target: owner only -----------------------------------------------------
set local role authenticated;
select public.test_act_as('a2000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ insert into public.weekly_targets (target_hours) values (10) $$,
  'Ana can set her weekly target'
);
select throws_ok(
  $$ insert into public.weekly_targets (user_id, target_hours) values ('b2000000-0000-0000-0000-000000000002', 5) $$,
  '42501',
  null,
  'Ana cannot set a target for Ben'
);
select throws_ok(
  $$ update public.weekly_targets set target_hours = 169 $$,
  '23514',
  null,
  'A weekly target is at most 168 hours'
);
select throws_ok(
  $$ insert into public.resting_periods (user_id) values ('a2000000-0000-0000-0000-000000000001') $$,
  '42501',
  null,
  'Nobody writes resting periods directly'
);

-- ---- Streak days -------------------------------------------------------------------
select results_eq(
  $$ select day, kind from public.my_streak_days() $$,
  $$ values
       ('2026-11-02'::date, 'active'),
       ('2026-11-03'::date, 'active'),
       ('2026-11-04'::date, 'active'),
       ('2026-11-08'::date, 'resting'),
       ('2026-11-09'::date, 'resting') $$,
  'Ana''s days are on her calendar: a session past midnight counts on both days; an unfinished one not yet'
);

select public.test_act_as('b2000000-0000-0000-0000-000000000002');

select is(
  (select count(*)::int from public.weekly_targets),
  0,
  'Ben cannot see Ana''s weekly target'
);
select is(
  (select count(*)::int from public.resting_periods where user_id = 'a2000000-0000-0000-0000-000000000001'),
  0,
  'Ben cannot see when Ana was Resting'
);
select ok(
  (select bool_and(day >= '2026-11-10') from public.my_streak_days()),
  'Ben''s streak days are only his own, though he can see Ana''s sessions'
);
select ok(
  exists (select 1 from public.my_streak_days() where kind = 'resting' and day = (now() at time zone 'UTC')::date),
  'An open Resting period counts through today'
);

reset role;
select is(
  (select count(*)::int from public.resting_periods
   where user_id in ('a2000000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000002')),
  2,
  'Exactly two periods were recorded'
);

select * from finish();
rollback;
