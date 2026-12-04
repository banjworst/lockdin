-- Tests for the timer: sessions, the 2-hour "Still Lockd In?" pause, live status,
-- and goal progress. Run with `npm run test:db` (needs Docker running).
--
-- now() is fixed for the whole test transaction, so times are arranged by moving
-- a session's timestamps into the past (as the postgres role) rather than waiting.
begin;

create extension if not exists pgtap with schema extensions;

select plan(40);

-- Arrange: Ana (admin) and Ben share Cert Crew (common goal mode); Cleo is an outsider.
insert into auth.users (id, email) values
  ('a4000000-0000-0000-0000-000000000001', 'ana@test.dev'),
  ('b4000000-0000-0000-0000-000000000002', 'ben@test.dev'),
  ('c4000000-0000-0000-0000-000000000003', 'cleo@test.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a4000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'UTC'),
  ('b4000000-0000-0000-0000-000000000002', 'ben', 'Ben', 'UTC'),
  ('c4000000-0000-0000-0000-000000000003', 'cleo', 'Cleo', 'UTC');

-- Ana's clock reads about noon whenever this runs, so backdating her session by a few
-- hours never crosses her local midnight (which would end a paused session).
update public.profiles
set timezone = case
  when 12 - extract(hour from now() at time zone 'UTC')::int > 0
    then 'Etc/GMT-' || (12 - extract(hour from now() at time zone 'UTC')::int)
  when 12 - extract(hour from now() at time zone 'UTC')::int < 0
    then 'Etc/GMT+' || (extract(hour from now() at time zone 'UTC')::int - 12)
  else 'Etc/GMT'
end
where id = 'a4000000-0000-0000-0000-000000000001';

insert into public.groups (id, name, timezone, owner_id, goal_mode)
values ('95000000-0000-0000-0000-000000000001', 'Cert Crew', 'UTC', 'a4000000-0000-0000-0000-000000000001', 'common');
insert into public.group_members (group_id, user_id)
values ('95000000-0000-0000-0000-000000000001', 'b4000000-0000-0000-0000-000000000002');

-- Ana's goals: one private, one shared. The group's common goal. A goal of Cleo's.
insert into public.goals (id, user_id, title, visibility) values
  ('96000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'Journal', 'private'),
  ('96000000-0000-0000-0000-000000000002', 'a4000000-0000-0000-0000-000000000001', 'Security+', 'groups'),
  ('96000000-0000-0000-0000-000000000009', 'c4000000-0000-0000-0000-000000000003', 'Cleo''s goal', 'private');
insert into public.goals (id, group_id, title)
values ('96000000-0000-0000-0000-000000000003', '95000000-0000-0000-0000-000000000001', 'Team Security+');

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

-- Moves Ana's open session's running stretch into the past (test-only helper).
create function public.test_shift_running(user_id uuid, ago interval) returns void language sql as $$
  update public.sessions set started_at = now() - ago, running_since = now() - ago
  where sessions.user_id = test_shift_running.user_id and running_since is not null;
$$;

-- ---- Database setup ----------------------------------------------------------------
select is(
  (select count(*)::int from cron.job where jobname = 'lockdin-settle-sessions' and schedule = '* * * * *'),
  1,
  'a once-a-minute job pauses and ends forgotten sessions even when no one has the app open'
);

select is(
  (select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'user_statuses'),
  1,
  'live status changes are published over Realtime'
);

select ok(
  not has_function_privilege('anon', 'public.start_session(uuid)', 'execute'),
  'signed-out visitors cannot start sessions'
);

select ok(
  not has_function_privilege('authenticated', 'private.settle_sessions(uuid)', 'execute'),
  'signed-in users cannot run the settle job for other people'
);

-- ---- Start and end -----------------------------------------------------------------
set local role authenticated;
select public.test_act_as('a4000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ select public.start_session('96000000-0000-0000-0000-000000000002') $$,
  'Ana starts a session on her own goal'
);

select results_eq(
  $$ select goal_id, running_since = now(), paused_at is null, ended_at is null, duration_seconds
     from public.sessions $$,
  $$ values ('96000000-0000-0000-0000-000000000002'::uuid, true, true, true, 0) $$,
  'the new session is running from the server''s clock'
);

select results_eq(
  $$ select state from public.user_statuses where user_id = 'a4000000-0000-0000-0000-000000000001' $$,
  $$ values ('locked_in'::text) $$,
  'starting a session sets her status to Locked In'
);

select throws_ok(
  $$ select public.start_session('96000000-0000-0000-0000-000000000001') $$,
  'LDACT', null, 'only one session can be open at a time'
);

reset role;
select public.test_shift_running('a4000000-0000-0000-0000-000000000001', interval '90 minutes');
set local role authenticated;

select lives_ok($$ select public.end_session() $$, 'Ana ends her session');

select results_eq(
  $$ select duration_seconds, end_reason, ended_at = now(), running_since is null from public.sessions $$,
  $$ values (5400, 'stopped'::text, true, true) $$,
  'the session counts the time between start and end, from server timestamps'
);

select results_eq(
  $$ select count(*)::int, sum(extract(epoch from st.ended_at - st.started_at))::int
     from public.session_stretches st join public.sessions s on s.id = st.session_id
     where s.end_reason = 'stopped' and s.duration_seconds = 5400 $$,
  $$ values (1, 5400) $$,
  'ending a session records its running stretch'
);

select results_eq(
  $$ select state from public.user_statuses where user_id = 'a4000000-0000-0000-0000-000000000001' $$,
  $$ values ('off_the_clock'::text) $$,
  'ending a session sets her status to Off the Clock'
);

select lives_ok($$ select public.end_session() $$, 'ending again with nothing open is harmless');

-- ---- Which goals can take time -----------------------------------------------------
select throws_ok(
  $$ select public.start_session('96000000-0000-0000-0000-000000000009') $$,
  'LDGOL', null, 'nobody can log time to someone else''s goal'
);

select throws_ok(
  $$ select public.start_session(gen_random_uuid()) $$,
  'LDGOL', null, 'a goal that does not exist is rejected'
);

select public.test_act_as('b4000000-0000-0000-0000-000000000002');

select lives_ok(
  $$ select public.start_session('96000000-0000-0000-0000-000000000003') $$,
  'a member can log time to their group''s common goal'
);
select public.end_session();

reset role;
update public.groups set goal_mode = 'individual' where id = '95000000-0000-0000-0000-000000000001';
set local role authenticated;

select throws_ok(
  $$ select public.start_session('96000000-0000-0000-0000-000000000003') $$,
  'LDGOL', null, 'a common goal takes new time only while the group is in common mode'
);

reset role;
update public.groups set goal_mode = 'common' where id = '95000000-0000-0000-0000-000000000001';
set local role authenticated;

-- ---- The 2-hour "Still Lockd In?" pause --------------------------------------------
select public.test_act_as('a4000000-0000-0000-0000-000000000001');
select public.start_session('96000000-0000-0000-0000-000000000002');
reset role;
select public.test_shift_running('a4000000-0000-0000-0000-000000000001', interval '2 hours 30 minutes');
set local role authenticated;

select lives_ok($$ select public.sync_my_timer() $$, 'syncing settles the session');

select results_eq(
  $$ select paused_at = now() - interval '30 minutes', running_since is null, duration_seconds, ended_at is null
     from public.sessions where ended_at is null $$,
  $$ values (true, true, 7200, true) $$,
  'after 2 hours without a check-in the session pauses at the 2-hour mark and keeps those 2 hours'
);

select results_eq(
  $$ select state from public.user_statuses where user_id = 'a4000000-0000-0000-0000-000000000001' $$,
  $$ values ('off_the_clock'::text) $$,
  'a paused session shows as Off the Clock'
);

select results_eq(
  $$ select public.resume_session() $$,
  $$ values (true) $$,
  'answering "Yes" resumes the paused session'
);

select results_eq(
  $$ select running_since = now(), paused_at is null, duration_seconds from public.sessions where ended_at is null $$,
  $$ values (true, true, 7200) $$,
  'the resumed session keeps its 2 hours and the paused gap does not count'
);

select results_eq(
  $$ select state from public.user_statuses where user_id = 'a4000000-0000-0000-0000-000000000001' $$,
  $$ values ('locked_in'::text) $$,
  'resuming sets her back to Locked In'
);

-- Pause again, then answer "No".
reset role;
select public.test_shift_running('a4000000-0000-0000-0000-000000000001', interval '3 hours');
set local role authenticated;
select public.end_session();

select results_eq(
  $$ select duration_seconds, end_reason, ended_at = now() - interval '1 hour'
     from public.sessions where started_at = now() - interval '3 hours' $$,
  $$ values (14400, 'stopped'::text, true) $$,
  'answering "No" ends the session at the pause, with 2 + 2 hours counted'
);

select results_eq(
  $$ select count(*)::int, sum(extract(epoch from st.ended_at - st.started_at))::int
     from public.session_stretches st join public.sessions s on s.id = st.session_id
     where s.started_at = now() - interval '3 hours' $$,
  $$ values (2, 14400) $$,
  'each pause records the stretch before it, so the paused gaps are never in a stretch'
);

-- A paused session left alone ends after the owner's local midnight.
select public.start_session('96000000-0000-0000-0000-000000000002');
reset role;
update public.sessions set started_at = now() - interval '3 days', running_since = null,
  paused_at = now() - interval '2 days', duration_seconds = 3600
where user_id = 'a4000000-0000-0000-0000-000000000001' and ended_at is null;
set local role authenticated;
select public.sync_my_timer();

select results_eq(
  $$ select end_reason, ended_at = now() - interval '2 days', duration_seconds
     from public.sessions where started_at = now() - interval '3 days' $$,
  $$ values ('expired'::text, true, 3600) $$,
  'an unanswered pause ends the session after midnight, keeping the time before the pause'
);

select results_eq(
  $$ select public.resume_session() $$,
  $$ values (false) $$,
  'an ended session cannot be resumed'
);

-- ---- Resting -------------------------------------------------------------------------
select lives_ok($$ select public.set_resting(true) $$, 'Ana sets herself to Resting');

select results_eq(
  $$ select state from public.user_statuses where user_id = 'a4000000-0000-0000-0000-000000000001' $$,
  $$ values ('resting'::text) $$,
  'her status is Resting'
);

select public.start_session('96000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select state from public.user_statuses where user_id = 'a4000000-0000-0000-0000-000000000001' $$,
  $$ values ('locked_in'::text) $$,
  'starting a session ends Resting'
);

select throws_ok(
  $$ select public.set_resting(true) $$,
  'LDACT', null, 'she cannot switch to Resting with a session open'
);
select public.end_session();

-- ---- Privacy -------------------------------------------------------------------------
select throws_ok(
  $$ insert into public.sessions (user_id, goal_id, started_at, running_since)
     values ('a4000000-0000-0000-0000-000000000001', '96000000-0000-0000-0000-000000000002', now() - interval '9 hours', now() - interval '9 hours') $$,
  '42501', null, 'sessions cannot be written directly, only through the timer'
);

select throws_ok(
  $$ update public.sessions set duration_seconds = 999999 $$,
  '42501', null, 'logged time cannot be changed afterward'
);

-- A private-goal session for Ana, to check who sees what.
select public.start_session('96000000-0000-0000-0000-000000000001');
select public.end_session();

select public.test_act_as('b4000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select state from public.user_statuses where user_id = 'a4000000-0000-0000-0000-000000000001' $$,
  $$ values ('off_the_clock'::text) $$,
  'a group mate sees Ana''s live status'
);

select is_empty(
  $$ select 1 from public.sessions where goal_id = '96000000-0000-0000-0000-000000000001' $$,
  'a group mate cannot see sessions on Ana''s private goal'
);

select public.test_act_as('c4000000-0000-0000-0000-000000000003');

select is_empty($$ select 1 from public.user_statuses where user_id <> auth.uid() $$, 'outsiders see no one''s status');
select is_empty($$ select 1 from public.sessions $$, 'outsiders see no sessions');

-- ---- Goal progress -----------------------------------------------------------------
select public.test_act_as('a4000000-0000-0000-0000-000000000001');
select public.start_session('96000000-0000-0000-0000-000000000003');
reset role;
select public.test_shift_running('a4000000-0000-0000-0000-000000000001', interval '1 hour');
set local role authenticated;
select public.end_session();

select public.test_act_as('b4000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select logged_seconds from public.goal_progress where goal_id = '96000000-0000-0000-0000-000000000003' $$,
  $$ values (3600::bigint) $$,
  'a common goal adds up every member''s time'
);

select is_empty(
  $$ select 1 from public.goal_progress where goal_id = '96000000-0000-0000-0000-000000000001' $$,
  'progress on a private goal stays private'
);

-- ---- Deleting a goal mid-session -------------------------------------------------------
select public.test_act_as('a4000000-0000-0000-0000-000000000001');
select public.start_session('96000000-0000-0000-0000-000000000001');
delete from public.goals where id = '96000000-0000-0000-0000-000000000001';

select results_eq(
  $$ select state from public.user_statuses where user_id = 'a4000000-0000-0000-0000-000000000001' $$,
  $$ values ('off_the_clock'::text) $$,
  'deleting the goal of a running session sets her Off the Clock'
);

select * from finish();
rollback;
