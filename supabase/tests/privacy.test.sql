-- Privacy pass (build step 8): nothing about a person is visible until two users share
-- a group or have an accepted connection (PRD 5). Goals follow their own visibility.
--
-- 1. Guards that hold for every table, view, and function, including future ones.
-- 2. One person's data seen from every kind of viewer: a stranger, a connection, both
--    sides of a pending request, a group mate, someone who left the group, and a
--    group's creator after they leave it.
--
-- Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(53);

-- ---- 1. Guards -----------------------------------------------------------------------
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity),
  null,
  'every table in public has row-level security enabled'
);

select is(
  (select array_agg(distinct table_name::text) from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('anon', 'PUBLIC')),
  null,
  'signed-out visitors have no access to any table or view'
);

select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname in ('public', 'private') and has_function_privilege('anon', p.oid, 'execute')),
  null,
  'signed-out visitors cannot call any function'
);

select ok(
  not has_schema_privilege('anon', 'private', 'usage'),
  'the private helper schema is closed to signed-out visitors'
);

-- A view runs as its owner unless it says otherwise, which skips row-level security.
-- Each view must either run as the caller or be listed here with its own filter.
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('v', 'm')
     and not coalesce('security_invoker=true' = any (c.reloptions), false)
  ),
  null,
  'every view runs as the caller'
);

select is(
  (select array_agg(tablename::text) from pg_publication_tables p
   join pg_class c on c.relname = p.tablename
   join pg_namespace n on n.oid = c.relnamespace and n.nspname = p.schemaname
   where p.pubname = 'supabase_realtime' and not c.relrowsecurity),
  null,
  'every table sent over Realtime has row-level security, which Realtime applies per viewer'
);

select is(
  (select count(*)::int from storage.buckets where public),
  0,
  'there are no public storage buckets'
);

-- ---- Arrange -----------------------------------------------------------------------
-- Ana is the person being looked at.
-- Ben: shares Crew (individual mode) with Ana. Cleo: a stranger. Dan: accepted connection.
-- Eve: sent Ana a request Ana hasn't answered. Fay: Ana sent her a request she hasn't answered.
-- Gus: logged time to Team's common goal, then left Team. Hal: created Old, then left it.
insert into auth.users (id, email) values
  ('a8000000-0000-0000-0000-000000000001', 'ana@test.dev'),
  ('b8000000-0000-0000-0000-000000000002', 'ben@test.dev'),
  ('c8000000-0000-0000-0000-000000000003', 'cleo@test.dev'),
  ('d8000000-0000-0000-0000-000000000004', 'dan@test.dev'),
  ('e8000000-0000-0000-0000-000000000005', 'eve@test.dev'),
  ('f8000000-0000-0000-0000-000000000006', 'fay@test.dev'),
  ('18000000-0000-0000-0000-000000000007', 'gus@test.dev'),
  ('28000000-0000-0000-0000-000000000008', 'hal@test.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a8000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'UTC'),
  ('b8000000-0000-0000-0000-000000000002', 'ben', 'Ben', 'UTC'),
  ('c8000000-0000-0000-0000-000000000003', 'cleo', 'Cleo', 'UTC'),
  ('d8000000-0000-0000-0000-000000000004', 'dan', 'Dan', 'UTC'),
  ('e8000000-0000-0000-0000-000000000005', 'eve', 'Eve', 'UTC'),
  ('f8000000-0000-0000-0000-000000000006', 'fay', 'Fay', 'UTC'),
  ('18000000-0000-0000-0000-000000000007', 'gus', 'Gus', 'UTC'),
  ('28000000-0000-0000-0000-000000000008', 'hal', 'Hal', 'UTC');

insert into public.groups (id, name, timezone, owner_id, goal_mode) values
  ('81000000-0000-0000-0000-000000000001', 'Crew', 'UTC', 'a8000000-0000-0000-0000-000000000001', 'individual'),
  ('81000000-0000-0000-0000-000000000002', 'Team', 'UTC', 'b8000000-0000-0000-0000-000000000002', 'common'),
  ('81000000-0000-0000-0000-000000000003', 'Old', 'UTC', '28000000-0000-0000-0000-000000000008', 'individual');
insert into public.group_members (group_id, user_id) values
  ('81000000-0000-0000-0000-000000000001', 'b8000000-0000-0000-0000-000000000002'),
  ('81000000-0000-0000-0000-000000000002', 'a8000000-0000-0000-0000-000000000001'),
  ('81000000-0000-0000-0000-000000000002', '18000000-0000-0000-0000-000000000007'),
  ('81000000-0000-0000-0000-000000000003', 'a8000000-0000-0000-0000-000000000001');

insert into public.connections (requester_id, addressee_id, status) values
  ('a8000000-0000-0000-0000-000000000001', 'd8000000-0000-0000-0000-000000000004', 'accepted'),
  ('e8000000-0000-0000-0000-000000000005', 'a8000000-0000-0000-0000-000000000001', 'pending'),
  ('a8000000-0000-0000-0000-000000000001', 'f8000000-0000-0000-0000-000000000006', 'pending');
-- New requests always start pending (a trigger enforces it); Dan accepts Ana's.
update public.connections set status = 'accepted'
where requester_id = 'a8000000-0000-0000-0000-000000000001' and addressee_id = 'd8000000-0000-0000-0000-000000000004';

insert into public.goals (id, user_id, title, visibility) values
  ('82000000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001', 'Security+', 'groups'),
  ('82000000-0000-0000-0000-000000000002', 'a8000000-0000-0000-0000-000000000001', 'Diary', 'private');
insert into public.goals (id, group_id, title)
values ('82000000-0000-0000-0000-000000000003', '81000000-0000-0000-0000-000000000002', 'Team goal');
insert into public.goal_groups (goal_id, group_id)
values ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001');

insert into public.sessions (user_id, goal_id, started_at, ended_at, duration_seconds, end_reason) values
  ('a8000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001', now() - interval '1 hour', now(), 3600, 'stopped'),
  ('a8000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000002', now() - interval '1 hour', now(), 3600, 'stopped'),
  ('b8000000-0000-0000-0000-000000000002', '82000000-0000-0000-0000-000000000003', now() - interval '1 hour', now(), 1000, 'stopped'),
  ('18000000-0000-0000-0000-000000000007', '82000000-0000-0000-0000-000000000003', now() - interval '1 hour', now(), 500, 'stopped');

-- Each finished session's running stretch, as the timer records it.
insert into public.session_stretches (session_id, user_id, goal_id, started_at, ended_at)
select id, user_id, goal_id, ended_at - make_interval(secs => duration_seconds), ended_at
from public.sessions s
where ended_at is not null
  and not exists (select 1 from public.session_stretches st where st.session_id = s.id);

insert into public.user_statuses (user_id, state) values
  ('a8000000-0000-0000-0000-000000000001', 'locked_in'),
  ('e8000000-0000-0000-0000-000000000005', 'locked_in'),
  ('18000000-0000-0000-0000-000000000007', 'resting');

-- Gus leaves Team; Hal leaves Old (Ana becomes its admin).
delete from public.group_members
where (group_id, user_id) in (
  ('81000000-0000-0000-0000-000000000002'::uuid, '18000000-0000-0000-0000-000000000007'::uuid),
  ('81000000-0000-0000-0000-000000000003'::uuid, '28000000-0000-0000-0000-000000000008'::uuid)
);

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

-- What one viewer can see of Ana, table by table (row counts).
create function public.test_sees_of_ana() returns table (what text, n int) language sql as $$
  select 'profile', count(*)::int from public.profiles where id = 'a8000000-0000-0000-0000-000000000001'
  union all select 'status', count(*)::int from public.user_statuses where user_id = 'a8000000-0000-0000-0000-000000000001'
  union all select 'goals', count(*)::int from public.goals where user_id = 'a8000000-0000-0000-0000-000000000001'
  union all select 'sharing', count(*)::int from public.goal_groups gg
    where gg.goal_id in ('82000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000002')
  union all select 'sessions', count(*)::int from public.sessions where user_id = 'a8000000-0000-0000-0000-000000000001'
  union all select 'stretches', count(*)::int from public.session_stretches where user_id = 'a8000000-0000-0000-0000-000000000001'
  union all select 'progress', count(*)::int from public.goal_progress
    where goal_id in ('82000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000002')
  union all select 'groups', count(*)::int from public.groups where id = '81000000-0000-0000-0000-000000000001'
  union all select 'members', count(*)::int from public.group_members where user_id = 'a8000000-0000-0000-0000-000000000001'
  union all select 'connections', count(*)::int from public.connections
    where 'a8000000-0000-0000-0000-000000000001' in (requester_id, addressee_id)
$$;
grant execute on function public.test_sees_of_ana() to authenticated;

set local role authenticated;

-- ---- 2a. A stranger sees nothing ---------------------------------------------------
select public.test_act_as('c8000000-0000-0000-0000-000000000003');

select results_eq(
  $$ select what, n from public.test_sees_of_ana() $$,
  $$ values ('profile', 0), ('status', 0), ('goals', 0), ('sharing', 0), ('sessions', 0), ('stretches', 0),
            ('progress', 0), ('groups', 0), ('members', 0), ('connections', 0) $$,
  'a stranger sees nothing about Ana: no profile, status, goals, sessions, groups, or connections'
);

select is(
  (select count(*)::int from public.group_leaderboard('81000000-0000-0000-0000-000000000001')),
  0,
  'a stranger cannot read Ana''s group leaderboard'
);

select is(
  (select count(*)::int from public.profiles where id <> 'c8000000-0000-0000-0000-000000000003'),
  0,
  'a stranger sees no one''s profile but their own'
);

select is(
  (select count(*)::int from public.group_invites) + (select count(*)::int from public.group_invite_links),
  0,
  'a stranger sees no invites or invite links'
);

-- ---- 2b. An accepted connection sees the person, not their goals or groups --------
select public.test_act_as('d8000000-0000-0000-0000-000000000004');

select results_eq(
  $$ select what, n from public.test_sees_of_ana() $$,
  $$ values ('profile', 1), ('status', 1), ('goals', 0), ('sharing', 0), ('sessions', 0), ('stretches', 0),
            ('progress', 0), ('groups', 0), ('members', 0), ('connections', 1) $$,
  'a connection sees Ana''s profile and live status, but not her goals, sessions, or groups'
);

-- ---- 2c. Pending requests ------------------------------------------------------------
select public.test_act_as('a8000000-0000-0000-0000-000000000001');

select is(
  (select count(*)::int from public.profiles where id = 'e8000000-0000-0000-0000-000000000005'),
  1,
  'Ana can see the profile of someone asking to connect, so she knows who it is'
);

select is(
  (select count(*)::int from public.user_statuses where user_id = 'e8000000-0000-0000-0000-000000000005'),
  0,
  'but not their live status until she accepts'
);

select is(
  (select count(*)::int from public.profiles where id = 'f8000000-0000-0000-0000-000000000006')
    + (select count(*)::int from public.user_statuses where user_id = 'f8000000-0000-0000-0000-000000000006'),
  0,
  'sending a request reveals nothing about the person asked'
);

select public.test_act_as('e8000000-0000-0000-0000-000000000005');

select results_eq(
  $$ select what, n from public.test_sees_of_ana() $$,
  $$ values ('profile', 0), ('status', 0), ('goals', 0), ('sharing', 0), ('sessions', 0), ('stretches', 0),
            ('progress', 0), ('groups', 0), ('members', 0), ('connections', 1) $$,
  'someone whose request is pending sees nothing about Ana but their own request'
);

-- ---- 2d. A group mate sees what the group shares ----------------------------------
select public.test_act_as('b8000000-0000-0000-0000-000000000002');

select results_eq(
  $$ select what, n from public.test_sees_of_ana() $$,
  $$ values ('profile', 1), ('status', 1), ('goals', 1), ('sharing', 1), ('sessions', 1), ('stretches', 1),
            ('progress', 1), ('groups', 1), ('members', 2), ('connections', 0) $$,
  'a group mate sees Ana''s profile, status, shared goal with its sessions, and her memberships in groups they share (Crew and Team, not Old), but not her private goal or connections'
);

select is(
  (select title from public.goals where user_id = 'a8000000-0000-0000-0000-000000000001'),
  'Security+',
  'the goal a group mate sees is the shared one'
);

select is(
  (select count(*)::int from public.goals where id = '82000000-0000-0000-0000-000000000002')
    + (select count(*)::int from public.sessions where goal_id = '82000000-0000-0000-0000-000000000002')
    + (select count(*)::int from public.goal_progress where goal_id = '82000000-0000-0000-0000-000000000002'),
  0,
  'a private goal, its sessions, and its total are hidden from group mates'
);

-- ---- 2e. Someone who left a group ----------------------------------------------------
select is(
  (select count(*)::int from public.profiles where id = '18000000-0000-0000-0000-000000000007')
    + (select count(*)::int from public.user_statuses where user_id = '18000000-0000-0000-0000-000000000007'),
  0,
  'after Gus leaves, his former group mates can''t see his profile or status'
);

select is(
  (select count(*)::int from public.sessions where user_id = '18000000-0000-0000-0000-000000000007')
    + (select count(*)::int from public.session_stretches where user_id = '18000000-0000-0000-0000-000000000007'),
  0,
  'or his sessions on the group''s common goal'
);

select is(
  (select logged_seconds::int from public.goal_progress where goal_id = '82000000-0000-0000-0000-000000000003'),
  1000,
  'the common goal''s total drops the time Gus logged before leaving'
);

select results_eq(
  $$ select username, total_seconds from public.group_leaderboard('81000000-0000-0000-0000-000000000002') $$,
  $$ values ('ben'::text, 1000::bigint), ('ana'::text, 0::bigint) $$,
  'the leaderboard lists only current members'
);

select public.test_act_as('18000000-0000-0000-0000-000000000007');

select results_eq(
  $$ select
       (select count(*)::int from public.groups where id = '81000000-0000-0000-0000-000000000002'),
       (select count(*)::int from public.group_members where group_id = '81000000-0000-0000-0000-000000000002'),
       (select count(*)::int from public.goals where id = '82000000-0000-0000-0000-000000000003'),
       (select coalesce(sum(logged_seconds), 0)::int - 500 from public.goal_progress where goal_id = '82000000-0000-0000-0000-000000000003'),
       (select count(*)::int from public.sessions where user_id <> '18000000-0000-0000-0000-000000000007'),
       (select count(*)::int from public.profiles where id <> '18000000-0000-0000-0000-000000000007') $$,
  $$ values (0, 0, 0, 0, 0, 0) $$,
  'Gus no longer sees the group, its members, its goal, anyone else''s sessions or time on it, or anyone''s profile'
);

select is(
  (select count(*)::int from public.sessions where user_id = '18000000-0000-0000-0000-000000000007'),
  1,
  'Gus still sees his own sessions'
);

-- ---- 2f. A group's creator after they leave ----------------------------------------
select public.test_act_as('28000000-0000-0000-0000-000000000008');

select is(
  (select count(*)::int from public.groups where id = '81000000-0000-0000-0000-000000000003'),
  0,
  'after Hal leaves the group he created, he can no longer see it'
);

select is(
  (select count(*)::int from public.group_members where group_id = '81000000-0000-0000-0000-000000000003')
    + (select count(*)::int from public.profiles where id = 'a8000000-0000-0000-0000-000000000001'),
  0,
  'or its members'
);

select lives_ok(
  $$ update public.groups set name = 'Mine again' where id = '81000000-0000-0000-0000-000000000003' $$,
  'Hal''s update to the group he left runs'
);

select lives_ok(
  $$ delete from public.groups where id = '81000000-0000-0000-0000-000000000003' $$,
  'Hal''s delete of the group he left runs'
);

reset role;
select is(
  (select name from public.groups where id = '81000000-0000-0000-0000-000000000003'),
  'Old',
  'but neither changes the group he left'
);
set local role authenticated;
select public.test_act_as('28000000-0000-0000-0000-000000000008');

-- The app creates a group with insert ... returning, which needs the creator to read it back.
select lives_ok(
  $$ insert into public.groups (name, timezone) values ('Hal''s new group', 'UTC') returning id $$,
  'creating a group still returns the new group to its creator'
);

select is(
  (select count(*)::int from public.group_members m
   join public.groups g on g.id = m.group_id
   where g.name = 'Hal''s new group' and m.user_id = '28000000-0000-0000-0000-000000000008' and m.role = 'admin'),
  1,
  'and makes them its admin, so they keep seeing it as a member'
);

-- ---- 2g. Writes are limited to your own rows ---------------------------------------
select public.test_act_as('c8000000-0000-0000-0000-000000000003');

select lives_ok(
  $$ update public.profiles set display_name = 'Hacked' where id = 'a8000000-0000-0000-0000-000000000001' $$,
  'a stranger''s update to Ana''s profile runs'
);
select lives_ok(
  $$ delete from public.goals where user_id = 'a8000000-0000-0000-0000-000000000001' $$,
  'a stranger''s delete of Ana''s goals runs'
);
select lives_ok(
  $$ delete from public.group_members where group_id = '81000000-0000-0000-0000-000000000001' $$,
  'a stranger''s delete of Crew''s members runs'
);
select lives_ok(
  $$ delete from public.connections $$,
  'a stranger''s delete of all connections runs'
);

reset role;
select results_eq(
  $$ select
       (select display_name from public.profiles where id = 'a8000000-0000-0000-0000-000000000001'),
       (select count(*)::int from public.goals where user_id = 'a8000000-0000-0000-0000-000000000001'),
       (select count(*)::int from public.group_members where group_id = '81000000-0000-0000-0000-000000000001'),
       (select count(*)::int from public.connections
        where 'a8000000-0000-0000-0000-000000000001' in (requester_id, addressee_id)) $$,
  $$ values ('Ana'::text, 2, 2, 3) $$,
  'but none of them change anything'
);
set local role authenticated;

select throws_ok(
  $$ insert into public.sessions (user_id, goal_id, ended_at, duration_seconds, end_reason)
     values ('c8000000-0000-0000-0000-000000000003', '82000000-0000-0000-0000-000000000001', now(), 99999, 'stopped') $$,
  '42501', null,
  'no one can write sessions directly; time is only logged through the timer functions'
);

select throws_ok(
  $$ update public.sessions set duration_seconds = 99999 $$,
  '42501', null,
  'and no one can edit a session''s time'
);

select throws_ok(
  $$ insert into public.user_statuses (user_id, state) values ('a8000000-0000-0000-0000-000000000001', 'resting') $$,
  '42501', null,
  'no one can set someone else''s status (or their own, except through the timer functions)'
);

select throws_ok(
  $$ insert into public.goal_groups (goal_id, group_id)
     values ('82000000-0000-0000-0000-000000000002', '81000000-0000-0000-0000-000000000001') $$,
  '42501', null,
  'sharing goes only through save_goal, which checks ownership and membership'
);

select throws_ok(
  $$ insert into public.group_members (group_id, user_id)
     values ('81000000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000003') $$,
  '42501', null,
  'no one can add themselves to a group; joining takes an invite or link'
);

select throws_ok(
  $$ select public.save_goal('Sneaky', 'groups', array['81000000-0000-0000-0000-000000000001'::uuid]) $$,
  'LDGRP', null,
  'a stranger cannot share a goal into a group they are not in'
);

select throws_ok(
  $$ select public.start_session('82000000-0000-0000-0000-000000000001') $$,
  'LDGOL', null,
  'or log time to someone else''s goal'
);

select throws_ok(
  $$ select public.save_group_goal('81000000-0000-0000-0000-000000000002', 'Takeover') $$,
  'LDPRM', null,
  'or set another group''s common goal'
);

select throws_ok(
  $$ select public.invite_to_group('81000000-0000-0000-0000-000000000001', 'cleo') $$,
  'LDPRM', null,
  'or invite people to a group they are not an admin of'
);

select throws_ok(
  $$ select public.reset_group_invite_link('81000000-0000-0000-0000-000000000001') $$,
  'LDPRM', null,
  'or create an invite link for it'
);

select throws_ok(
  $$ select public.group_pending_invites('81000000-0000-0000-0000-000000000001') $$,
  'LDPRM', null,
  'or list its pending invites'
);

select is(
  (select count(*)::int from public.my_group_invites()),
  0,
  'and their own invite list only has invites sent to them'
);

-- ---- 2h. Group admins act only on their own groups ---------------------------------
select public.test_act_as('b8000000-0000-0000-0000-000000000002');

select lives_ok(
  $$ update public.groups set name = 'Taken' where id = '81000000-0000-0000-0000-000000000001' $$,
  'Ben (a member, not an admin, of Crew) runs an update to Crew'
);
select lives_ok(
  $$ update public.group_members set role = 'admin' where group_id = '81000000-0000-0000-0000-000000000001' $$,
  'and tries to make himself admin'
);

reset role;
select results_eq(
  $$ select
       (select name from public.groups where id = '81000000-0000-0000-0000-000000000001'),
       (select role from public.group_members
        where group_id = '81000000-0000-0000-0000-000000000001' and user_id = 'b8000000-0000-0000-0000-000000000002') $$,
  $$ values ('Crew'::text, 'member'::text) $$,
  'neither works: only admins change a group or its roles'
);
set local role authenticated;

select public.test_act_as('b8000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.group_invite_links where group_id = '81000000-0000-0000-0000-000000000001'),
  0,
  'members who aren''t admins can''t see their group''s invite link'
);

select * from finish();
rollback;
