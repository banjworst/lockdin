-- Tests for session history: your own sessions, a group's history, and who sees what.
-- Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(13);

-- ---- Arrange -----------------------------------------------------------------------
-- Ana and Ben share Study Hall (individual mode). Ana, Ben, and Dee share Cert Crew
-- (common mode). Cleo is in neither.
insert into auth.users (id, email) values
  ('a9000000-0000-0000-0000-000000000001', 'ana@hist.dev'),
  ('b9000000-0000-0000-0000-000000000002', 'ben@hist.dev'),
  ('c9000000-0000-0000-0000-000000000003', 'cleo@hist.dev'),
  ('d9000000-0000-0000-0000-000000000004', 'dee@hist.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a9000000-0000-0000-0000-000000000001', 'ana_h', 'Ana', 'UTC'),
  ('b9000000-0000-0000-0000-000000000002', 'ben_h', 'Ben', 'UTC'),
  ('c9000000-0000-0000-0000-000000000003', 'cleo_h', 'Cleo', 'UTC'),
  ('d9000000-0000-0000-0000-000000000004', 'dee_h', 'Dee', 'UTC');

insert into public.groups (id, name, timezone, owner_id, goal_mode) values
  ('99000000-0000-0000-0000-000000000001', 'Study Hall', 'UTC', 'a9000000-0000-0000-0000-000000000001', 'individual'),
  ('99000000-0000-0000-0000-000000000002', 'Cert Crew', 'UTC', 'a9000000-0000-0000-0000-000000000001', 'common');
insert into public.group_members (group_id, user_id) values
  ('99000000-0000-0000-0000-000000000001', 'b9000000-0000-0000-0000-000000000002'),
  ('99000000-0000-0000-0000-000000000002', 'b9000000-0000-0000-0000-000000000002'),
  ('99000000-0000-0000-0000-000000000002', 'd9000000-0000-0000-0000-000000000004');

insert into public.goals (id, user_id, title, visibility) values
  ('9a000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000001', 'Security+', 'groups'),
  ('9a000000-0000-0000-0000-000000000002', 'a9000000-0000-0000-0000-000000000001', 'Journal', 'private'),
  ('9a000000-0000-0000-0000-000000000003', 'b9000000-0000-0000-0000-000000000002', 'Gym', 'groups'),
  ('9a000000-0000-0000-0000-000000000004', 'b9000000-0000-0000-0000-000000000002', 'Piano', 'groups');
insert into public.goals (id, group_id, title)
values ('9a000000-0000-0000-0000-000000000005', '99000000-0000-0000-0000-000000000002', 'Team Sec+');

-- Security+ and Gym are shared to Study Hall; Piano isn't shared anywhere. Security+ is
-- also shared to Cert Crew, where common mode hides it.
insert into public.goal_groups (goal_id, group_id) values
  ('9a000000-0000-0000-0000-000000000001', '99000000-0000-0000-0000-000000000001'),
  ('9a000000-0000-0000-0000-000000000003', '99000000-0000-0000-0000-000000000001'),
  ('9a000000-0000-0000-0000-000000000001', '99000000-0000-0000-0000-000000000002');

insert into public.sessions (id, user_id, goal_id, started_at, ended_at, duration_seconds, end_reason) values
  ('9b000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000001', '9a000000-0000-0000-0000-000000000001', now() - interval '5 hours', now() - interval '4 hours', 3600, 'stopped'),
  ('9b000000-0000-0000-0000-000000000002', 'a9000000-0000-0000-0000-000000000001', '9a000000-0000-0000-0000-000000000002', now() - interval '3 hours', now() - interval '2 hours', 3600, 'stopped'),
  ('9b000000-0000-0000-0000-000000000003', 'b9000000-0000-0000-0000-000000000002', '9a000000-0000-0000-0000-000000000003', now() - interval '2 hours', now() - interval '1 hour', 3600, 'expired'),
  ('9b000000-0000-0000-0000-000000000004', 'b9000000-0000-0000-0000-000000000002', '9a000000-0000-0000-0000-000000000004', now() - interval '6 hours', now() - interval '5 hours', 3600, 'stopped'),
  ('9b000000-0000-0000-0000-000000000005', 'a9000000-0000-0000-0000-000000000001', '9a000000-0000-0000-0000-000000000005', now() - interval '7 hours', now() - interval '6 hours', 3600, 'stopped'),
  ('9b000000-0000-0000-0000-000000000006', 'd9000000-0000-0000-0000-000000000004', '9a000000-0000-0000-0000-000000000005', now() - interval '8 hours', now() - interval '7 hours', 3600, 'stopped');

insert into public.session_stretches (session_id, user_id, goal_id, started_at, ended_at)
values ('9b000000-0000-0000-0000-000000000001', 'a9000000-0000-0000-0000-000000000001', '9a000000-0000-0000-0000-000000000001',
        now() - interval '5 hours', now() - interval '4 hours');

-- Ben is working on Gym right now; running sessions aren't history yet.
insert into public.sessions (user_id, goal_id, started_at, running_since)
values ('b9000000-0000-0000-0000-000000000002', '9a000000-0000-0000-0000-000000000003', now() - interval '10 minutes', now() - interval '10 minutes');

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

select ok(
  not has_function_privilege('anon', 'public.group_session_history(uuid, timestamptz, uuid, integer)', 'execute'),
  'signed-out visitors cannot read group history'
);

set local role authenticated;

-- ---- Your own history --------------------------------------------------------------
select public.test_act_as('a9000000-0000-0000-0000-000000000001');

select results_eq(
  $$ select id from public.sessions
     where user_id = 'a9000000-0000-0000-0000-000000000001' and ended_at is not null
     order by started_at desc $$,
  $$ values ('9b000000-0000-0000-0000-000000000002'::uuid),
            ('9b000000-0000-0000-0000-000000000001'::uuid),
            ('9b000000-0000-0000-0000-000000000005'::uuid) $$,
  'you see all of your own sessions, private goals included'
);

-- ---- Individual mode ---------------------------------------------------------------
select results_eq(
  $$ select session_id, display_name, goal_title, end_reason
     from public.group_session_history('99000000-0000-0000-0000-000000000001') $$,
  $$ values ('9b000000-0000-0000-0000-000000000003'::uuid, 'Ben'::text, 'Gym'::text, 'expired'::text),
            ('9b000000-0000-0000-0000-000000000001'::uuid, 'Ana'::text, 'Security+'::text, 'stopped'::text) $$,
  'a group''s history has finished sessions on goals shared to it, newest first (no private, unshared, or running sessions)'
);

select results_eq(
  $$ select session_id from public.group_session_history('99000000-0000-0000-0000-000000000001', null, null, 1) $$,
  $$ values ('9b000000-0000-0000-0000-000000000003'::uuid) $$,
  'p_limit sets the page size'
);

select results_eq(
  $$ select session_id from public.group_session_history(
       '99000000-0000-0000-0000-000000000001',
       (select started_at from public.sessions where id = '9b000000-0000-0000-0000-000000000003'),
       '9b000000-0000-0000-0000-000000000003') $$,
  $$ values ('9b000000-0000-0000-0000-000000000001'::uuid) $$,
  'passing the last row''s start and id returns the next page'
);

select is(
  (select count(*)::int from public.group_session_history('99000000-0000-0000-0000-000000000001', null, null, 100000)),
  2,
  'a huge page size is capped, not an error'
);

select public.test_act_as('b9000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select session_id from public.group_session_history('99000000-0000-0000-0000-000000000001') $$,
  $$ values ('9b000000-0000-0000-0000-000000000003'::uuid), ('9b000000-0000-0000-0000-000000000001'::uuid) $$,
  'every member sees the same history'
);

select results_eq(
  $$ select count(*)::int from public.session_stretches where session_id = '9b000000-0000-0000-0000-000000000001' $$,
  $$ values (1) $$,
  'a group mate can read the stretches of a session shared to the group (for its detail page)'
);

-- ---- Common mode -------------------------------------------------------------------
select results_eq(
  $$ select session_id, display_name from public.group_session_history('99000000-0000-0000-0000-000000000002') $$,
  $$ values ('9b000000-0000-0000-0000-000000000005'::uuid, 'Ana'::text),
            ('9b000000-0000-0000-0000-000000000006'::uuid, 'Dee'::text) $$,
  'in common mode only the common goal''s sessions show, from every member'
);

-- ---- Outsiders and leavers ---------------------------------------------------------
select public.test_act_as('c9000000-0000-0000-0000-000000000003');

select is(
  (select count(*)::int from public.group_session_history('99000000-0000-0000-0000-000000000001')),
  0,
  'someone outside the group gets no history'
);

select is(
  (select count(*)::int from public.sessions where user_id <> 'c9000000-0000-0000-0000-000000000003')
    + (select count(*)::int from public.session_stretches where user_id <> 'c9000000-0000-0000-0000-000000000003'),
  0,
  'or anyone''s sessions or their stretches directly'
);

reset role;
delete from public.group_members
where group_id = '99000000-0000-0000-0000-000000000002' and user_id = 'd9000000-0000-0000-0000-000000000004';
set local role authenticated;

select public.test_act_as('a9000000-0000-0000-0000-000000000001');

select results_eq(
  $$ select session_id from public.group_session_history('99000000-0000-0000-0000-000000000002') $$,
  $$ values ('9b000000-0000-0000-0000-000000000005'::uuid) $$,
  'someone who left drops out of the group''s history'
);

select public.test_act_as('d9000000-0000-0000-0000-000000000004');

select is(
  (select count(*)::int from public.group_session_history('99000000-0000-0000-0000-000000000002')),
  0,
  'and can no longer read it'
);

select * from finish();
rollback;
