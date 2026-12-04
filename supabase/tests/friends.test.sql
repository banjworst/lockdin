-- Tests for Friends goal visibility and friend requests (PRD 4.3, 4.4, 5).
-- Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

-- ---- Arrange -----------------------------------------------------------------------
-- Ana and Fay are friends (accepted) with no group in common. Ana and Gil share Crew
-- (individual mode) but aren't friends. Ivy has sent Ana a request Ana hasn't answered.
-- Hal knows no one.
insert into auth.users (id, email) values
  ('ac000000-0000-0000-0000-000000000001', 'ana@friends.dev'),
  ('fc000000-0000-0000-0000-000000000002', 'fay@friends.dev'),
  ('cc000000-0000-0000-0000-000000000003', 'gil@friends.dev'),
  ('dc000000-0000-0000-0000-000000000004', 'hal@friends.dev'),
  ('ec000000-0000-0000-0000-000000000005', 'ivy@friends.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('ac000000-0000-0000-0000-000000000001', 'ana_f', 'Ana', 'UTC'),
  ('fc000000-0000-0000-0000-000000000002', 'fay_f', 'Fay', 'UTC'),
  ('cc000000-0000-0000-0000-000000000003', 'gil_f', 'Gil', 'UTC'),
  ('dc000000-0000-0000-0000-000000000004', 'hal_f', 'Hal', 'UTC'),
  ('ec000000-0000-0000-0000-000000000005', 'ivy_f', 'Ivy', 'UTC');

insert into public.connections (requester_id, addressee_id) values
  ('ac000000-0000-0000-0000-000000000001', 'fc000000-0000-0000-0000-000000000002'),
  ('ec000000-0000-0000-0000-000000000005', 'ac000000-0000-0000-0000-000000000001');
update public.connections set status = 'accepted'
where addressee_id = 'fc000000-0000-0000-0000-000000000002';

insert into public.groups (id, name, timezone, owner_id, goal_mode)
values ('9c000000-0000-0000-0000-000000000001', 'Crew', 'UTC', 'ac000000-0000-0000-0000-000000000001', 'individual');
insert into public.group_members (group_id, user_id)
values ('9c000000-0000-0000-0000-000000000001', 'cc000000-0000-0000-0000-000000000003');

-- Ana's goals: Sec+ (friends, shared to Crew), Gym (groups, shared to Crew),
-- Journal (private), Piano (friends, not shared to any group).
insert into public.goals (id, user_id, title, visibility) values
  ('8c000000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000001', 'Sec+', 'friends'),
  ('8c000000-0000-0000-0000-000000000002', 'ac000000-0000-0000-0000-000000000001', 'Gym', 'groups'),
  ('8c000000-0000-0000-0000-000000000003', 'ac000000-0000-0000-0000-000000000001', 'Journal', 'private'),
  ('8c000000-0000-0000-0000-000000000004', 'ac000000-0000-0000-0000-000000000001', 'Piano', 'friends');
insert into public.goal_groups (goal_id, group_id) values
  ('8c000000-0000-0000-0000-000000000001', '9c000000-0000-0000-0000-000000000001'),
  ('8c000000-0000-0000-0000-000000000002', '9c000000-0000-0000-0000-000000000001');

-- Ten minutes on each goal, within the last hour (so in this week on the leaderboard).
insert into public.sessions (user_id, goal_id, started_at, ended_at, duration_seconds, end_reason)
select 'ac000000-0000-0000-0000-000000000001', g.id,
       now() - interval '1 minute' * (10 * n + 10), now() - interval '1 minute' * (10 * n), 600, 'stopped'
from (values
  ('8c000000-0000-0000-0000-000000000001'::uuid, 0),
  ('8c000000-0000-0000-0000-000000000002'::uuid, 1),
  ('8c000000-0000-0000-0000-000000000003'::uuid, 2),
  ('8c000000-0000-0000-0000-000000000004'::uuid, 3)
) as g(id, n);
insert into public.session_stretches (session_id, user_id, goal_id, started_at, ended_at)
select id, user_id, goal_id, started_at, ended_at from public.sessions
where user_id = 'ac000000-0000-0000-0000-000000000001'
  and not exists (select 1 from public.session_stretches st where st.session_id = sessions.id);

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

set local role authenticated;

-- ---- A friend sees Friends goals and their sessions, nothing else ------------------
select public.test_act_as('fc000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select title from public.goals order by title $$,
  $$ values ('Piano'::text), ('Sec+'::text) $$,
  'a friend sees Ana''s Friends goals, shared to a group or not, but not her group-only or private goals'
);

select results_eq(
  $$ select g.title from public.sessions s join public.goals g on g.id = s.goal_id order by g.title $$,
  $$ values ('Piano'::text), ('Sec+'::text) $$,
  'a friend sees sessions on Friends goals only'
);

select is(
  (select count(*)::int from public.session_stretches),
  2,
  'a friend sees the stretches of those sessions only'
);

select results_eq(
  $$ select logged_seconds from public.goal_progress order by goal_id $$,
  $$ values (600::bigint), (600::bigint) $$,
  'a friend sees the totals of Friends goals'
);

select is_empty(
  $$ select 1 from public.goal_groups $$,
  'a friend outside the group does not learn which groups a Friends goal is shared to'
);

select is_empty(
  $$ select 1 from public.groups $$,
  'or see the group itself'
);

-- ---- A group mate sees groups and Friends goals shared to the group ----------------
select public.test_act_as('cc000000-0000-0000-0000-000000000003');

select results_eq(
  $$ select title from public.goals order by title $$,
  $$ values ('Gym'::text), ('Sec+'::text) $$,
  'a group mate who is not a friend sees goals shared to the group, Friends ones included, but not Piano'
);

select is(
  (select total_seconds from public.group_leaderboard('9c000000-0000-0000-0000-000000000001')
   where user_id = 'ac000000-0000-0000-0000-000000000001'),
  1200::bigint,
  'the group leaderboard counts a Friends goal shared to the group'
);

select results_eq(
  $$ select goal_title from public.group_session_history('9c000000-0000-0000-0000-000000000001') order by goal_title $$,
  $$ values ('Gym'::text), ('Sec+'::text) $$,
  'the group''s session history includes sessions on a Friends goal shared to it'
);

-- ---- No connection, or only a pending one, sees nothing ----------------------------
select public.test_act_as('dc000000-0000-0000-0000-000000000004');

select is(
  (select count(*)::int from public.goals) + (select count(*)::int from public.sessions),
  0,
  'a stranger sees no goals or sessions'
);

select public.test_act_as('ec000000-0000-0000-0000-000000000005');

select is(
  (select count(*)::int from public.goals) + (select count(*)::int from public.sessions),
  0,
  'someone whose request is still pending sees no goals or sessions'
);

-- ---- Unfriending hides Friends goals again -----------------------------------------
select public.test_act_as('ac000000-0000-0000-0000-000000000001');
delete from public.connections where addressee_id = 'fc000000-0000-0000-0000-000000000002';

select public.test_act_as('fc000000-0000-0000-0000-000000000002');

select is(
  (select count(*)::int from public.goals) + (select count(*)::int from public.sessions),
  0,
  'after unfriending, the former friend sees no goals or sessions'
);

-- ---- send_connection_request -------------------------------------------------------
select public.test_act_as('dc000000-0000-0000-0000-000000000004');

select is(
  public.send_connection_request('nobody_here'),
  null,
  'an unknown username sends nothing (null, so the attempt still counts toward the rate limit)'
);

select throws_ok(
  $$ select public.send_connection_request(' HAL_F ') $$,
  'LDSLF', null,
  'you cannot send a request to yourself (username is trimmed and case-insensitive)'
);

select lives_ok(
  $$ select public.send_connection_request('gil_f') $$,
  'a user can send a request by username'
);

select throws_ok(
  $$ select public.send_connection_request('gil_f') $$,
  'LDDUP', null,
  'sending the same request twice is rejected'
);

select results_eq(
  $$ select username, display_name, status, direction from public.my_connections() $$,
  $$ values ('gil_f'::text, null::text, 'pending'::text, 'outgoing'::text) $$,
  'a sent request shows the username but not the recipient''s profile'
);

select public.test_act_as('cc000000-0000-0000-0000-000000000003');

select results_eq(
  $$ select username, display_name, status, direction from public.my_connections() $$,
  $$ values ('hal_f'::text, 'Hal'::text, 'pending'::text, 'incoming'::text) $$,
  'the recipient sees who is asking'
);

select lives_ok(
  $$ select public.send_connection_request('hal_f') $$,
  'sending a request to someone who already asked you accepts theirs'
);

select results_eq(
  $$ select status from public.connections $$,
  $$ values ('accepted'::text) $$,
  'so the two are now friends, with one connection between them'
);

select * from finish();
rollback;
