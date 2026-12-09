-- Tests for reactions, blocks and reports (PRD 4.9; app store rules for user content).
-- Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(24);

-- ---- Arrange -----------------------------------------------------------------------
-- Ana, Ben and Cleo share Crew; Ana's Sec+ is shared there. Dan is a stranger. Ben and
-- Ana are also friends.
insert into auth.users (id, email) values
  ('a4000000-0000-0000-0000-000000000001', 'ana@react.dev'),
  ('b4000000-0000-0000-0000-000000000002', 'ben@react.dev'),
  ('c4000000-0000-0000-0000-000000000003', 'cleo@react.dev'),
  ('d4000000-0000-0000-0000-000000000004', 'dan@react.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a4000000-0000-0000-0000-000000000001', 'ana_react', 'Ana', 'UTC'),
  ('b4000000-0000-0000-0000-000000000002', 'ben_react', 'Ben', 'UTC'),
  ('c4000000-0000-0000-0000-000000000003', 'cleo_react', 'Cleo', 'UTC'),
  ('d4000000-0000-0000-0000-000000000004', 'dan_react', 'Dan', 'UTC');

insert into public.connections (requester_id, addressee_id) values
  ('a4000000-0000-0000-0000-000000000001', 'b4000000-0000-0000-0000-000000000002');
update public.connections set status = 'accepted' where requester_id = 'a4000000-0000-0000-0000-000000000001';

insert into public.groups (id, name, timezone, owner_id, goal_mode)
values ('94000000-0000-0000-0000-00000000000a', 'Crew', 'UTC', 'a4000000-0000-0000-0000-000000000001', 'individual');
insert into public.group_members (group_id, user_id) values
  ('94000000-0000-0000-0000-00000000000a', 'b4000000-0000-0000-0000-000000000002'),
  ('94000000-0000-0000-0000-00000000000a', 'c4000000-0000-0000-0000-000000000003');

insert into public.goals (id, user_id, title, visibility) values
  ('64000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', 'Sec+', 'groups');
insert into public.goal_groups (goal_id, group_id) values
  ('64000000-0000-0000-0000-000000000001', '94000000-0000-0000-0000-00000000000a');

insert into public.sessions (id, user_id, goal_id, started_at, ended_at, running_since, duration_seconds, end_reason, photo_path) values
  ('74000000-0000-0000-0000-000000000001', 'a4000000-0000-0000-0000-000000000001', '64000000-0000-0000-0000-000000000001',
   now() - interval '3 hours', now() - interval '2 hours', null, 3600, 'stopped',
   'a4000000-0000-0000-0000-000000000001/74000000-0000-0000-0000-000000000001-1765000000000.jpg'),
  ('74000000-0000-0000-0000-000000000002', 'a4000000-0000-0000-0000-000000000001', '64000000-0000-0000-0000-000000000001',
   now() - interval '10 minutes', null, now() - interval '10 minutes', 0, null, null);

insert into storage.objects (bucket_id, name) values
  ('proofs', 'a4000000-0000-0000-0000-000000000001/74000000-0000-0000-0000-000000000001-1765000000000.jpg');

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

create function public.test_proof_count() returns integer language sql as $$
  select count(*)::int from storage.objects where bucket_id = 'proofs' and name like 'a4000000-%';
$$;
grant execute on function public.test_proof_count() to authenticated;

select ok((select relrowsecurity from pg_class where oid = 'public.reactions'::regclass), 'reactions has RLS on');
select ok((select relrowsecurity from pg_class where oid = 'public.blocks'::regclass), 'blocks has RLS on');
select ok((select relrowsecurity from pg_class where oid = 'public.reports'::regclass), 'reports has RLS on');

set local role authenticated;

-- ---- Reactions ---------------------------------------------------------------------
select public.test_act_as('b4000000-0000-0000-0000-000000000002');
select is(public.toggle_reaction('74000000-0000-0000-0000-000000000001', 'clap'), true, 'Ben claps for Ana''s session');
select is(public.toggle_reaction('74000000-0000-0000-0000-000000000001', 'fire'), true, 'and adds fire');
select is(public.toggle_reaction('74000000-0000-0000-0000-000000000001', 'fire'), false, 'tapping fire again takes it back');
select throws_ok(
  $$ select public.toggle_reaction('74000000-0000-0000-0000-000000000001', 'heart') $$,
  '23514', null, 'Only the fixed kinds are allowed'
);
select throws_ok(
  $$ select public.toggle_reaction('74000000-0000-0000-0000-000000000002', 'clap') $$,
  'LDSNF', null, 'A running session can''t be reacted to yet'
);
select throws_ok(
  $$ insert into public.reactions (session_id, user_id, kind)
     values ('74000000-0000-0000-0000-000000000001', 'b4000000-0000-0000-0000-000000000002', 'strong') $$,
  '42501', null, 'Reactions are only written through toggle_reaction'
);

select public.test_act_as('a4000000-0000-0000-0000-000000000001');
select throws_ok(
  $$ select public.toggle_reaction('74000000-0000-0000-0000-000000000001', 'clap') $$,
  'LDSNF', null, 'Ana can''t react to her own session'
);
select is(
  (select count(*)::int from public.reactions where session_id = '74000000-0000-0000-0000-000000000001'),
  1, 'Ana sees Ben''s clap on her session'
);

select public.test_act_as('d4000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.toggle_reaction('74000000-0000-0000-0000-000000000001', 'clap') $$,
  'LDSNF', null, 'A stranger can''t react'
);
select is((select count(*)::int from public.reactions), 0, 'A stranger sees no reactions');

-- ---- Blocking ----------------------------------------------------------------------
select public.test_act_as('a4000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.block_user('b4000000-0000-0000-0000-000000000002') $$, 'Ana blocks Ben');
select is(
  (select count(*)::int from public.connections
   where 'b4000000-0000-0000-0000-000000000002' in (requester_id, addressee_id)),
  0, 'Blocking removes their friend connection'
);
select is(
  (select count(*)::int from public.reactions where session_id = '74000000-0000-0000-0000-000000000001'),
  0, 'Ana no longer sees Ben''s reactions'
);
select throws_ok(
  $$ select public.block_user('a4000000-0000-0000-0000-000000000001') $$,
  'LDSLF', null, 'You can''t block yourself'
);

select public.test_act_as('b4000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.blocks), 0, 'Ben can''t see that Ana blocked him');
select throws_ok(
  $$ select public.toggle_reaction('74000000-0000-0000-0000-000000000001', 'strong') $$,
  'LDBLK', null, 'Ben can''t react to Ana''s sessions any more'
);
select throws_ok(
  $$ select public.send_connection_request('ana_react') $$,
  'LDBLK', null, 'Ben can''t send Ana a friend request'
);

select public.test_act_as('c4000000-0000-0000-0000-000000000003');
select is(public.test_proof_count(), 1, 'Cleo, in the group, still sees Ana''s photo');

-- ---- Reports -----------------------------------------------------------------------
select lives_ok(
  $$ select public.report_user('a4000000-0000-0000-0000-000000000001', 'inappropriate_photo',
       '74000000-0000-0000-0000-000000000001', '  not a desk  ') $$,
  'Cleo reports Ana''s photo'
);
select is(
  (select details from public.reports where reporter_id = 'c4000000-0000-0000-0000-000000000003'),
  'not a desk', 'Cleo can read her own report'
);

select public.test_act_as('d4000000-0000-0000-0000-000000000004');
select throws_ok(
  $$ select public.report_user('a4000000-0000-0000-0000-000000000001', 'spam') $$,
  'LDNOU', null, 'A stranger can''t report someone they can''t see'
);

select * from finish();
rollback;
