-- Tests for activity_feed(): who appears in your feed and a group's, photos, blocks, paging.
-- Fixed timestamps. Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(10);

-- ---- Arrange -----------------------------------------------------------------------
-- Crew (individual mode): Ana, Ben, Eve. Ana and Cleo are friends. Dan is a stranger.
insert into auth.users (id, email) values
  ('a5000000-0000-0000-0000-000000000001', 'ana@feed.dev'),
  ('b5000000-0000-0000-0000-000000000002', 'ben@feed.dev'),
  ('c5000000-0000-0000-0000-000000000003', 'cleo@feed.dev'),
  ('d5000000-0000-0000-0000-000000000004', 'dan@feed.dev'),
  ('e5000000-0000-0000-0000-000000000005', 'eve@feed.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a5000000-0000-0000-0000-000000000001', 'ana_feed', 'Ana', 'UTC'),
  ('b5000000-0000-0000-0000-000000000002', 'ben_feed', 'Ben', 'UTC'),
  ('c5000000-0000-0000-0000-000000000003', 'cleo_feed', 'Cleo', 'UTC'),
  ('d5000000-0000-0000-0000-000000000004', 'dan_feed', 'Dan', 'UTC'),
  ('e5000000-0000-0000-0000-000000000005', 'eve_feed', 'Eve', 'UTC');

insert into public.connections (requester_id, addressee_id) values
  ('a5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000003');
update public.connections set status = 'accepted' where requester_id = 'a5000000-0000-0000-0000-000000000001';

insert into public.groups (id, name, timezone, owner_id, goal_mode)
values ('95000000-0000-0000-0000-000000000001', 'Crew', 'UTC', 'a5000000-0000-0000-0000-000000000001', 'individual');
insert into public.group_members (group_id, user_id) values
  ('95000000-0000-0000-0000-000000000001', 'b5000000-0000-0000-0000-000000000002'),
  ('95000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000005');

insert into public.goals (id, user_id, title, visibility) values
  ('65000000-0000-0000-0000-000000000001', 'a5000000-0000-0000-0000-000000000001', 'Ana Sec+', 'friends'),
  ('65000000-0000-0000-0000-000000000002', 'a5000000-0000-0000-0000-000000000001', 'Ana Diary', 'private'),
  ('65000000-0000-0000-0000-000000000003', 'b5000000-0000-0000-0000-000000000002', 'Ben Gym', 'groups'),
  ('65000000-0000-0000-0000-000000000004', 'c5000000-0000-0000-0000-000000000003', 'Cleo Piano', 'friends'),
  ('65000000-0000-0000-0000-000000000005', 'd5000000-0000-0000-0000-000000000004', 'Dan Chess', 'friends'),
  ('65000000-0000-0000-0000-000000000006', 'e5000000-0000-0000-0000-000000000005', 'Eve Run', 'groups');
insert into public.goal_groups (goal_id, group_id) values
  ('65000000-0000-0000-0000-000000000001', '95000000-0000-0000-0000-000000000001'),
  ('65000000-0000-0000-0000-000000000003', '95000000-0000-0000-0000-000000000001'),
  ('65000000-0000-0000-0000-000000000006', '95000000-0000-0000-0000-000000000001');

-- One session per goal, ending an hour apart (Ana Sec+ is newest), Ana Sec+ with a photo.
insert into public.sessions (id, user_id, goal_id, started_at, ended_at, duration_seconds, end_reason, photo_path)
select s.id, s.user_id, s.goal_id,
       timestamptz '2026-11-20 12:00Z' - make_interval(hours => s.n) - interval '30 minutes',
       timestamptz '2026-11-20 12:00Z' - make_interval(hours => s.n), 1800, 'stopped', s.photo
from (values
  ('75000000-0000-0000-0000-000000000001'::uuid, 'a5000000-0000-0000-0000-000000000001'::uuid, '65000000-0000-0000-0000-000000000001'::uuid, 0,
   'a5000000-0000-0000-0000-000000000001/75000000-0000-0000-0000-000000000001-1765000000000.jpg'),
  ('75000000-0000-0000-0000-000000000002', 'a5000000-0000-0000-0000-000000000001', '65000000-0000-0000-0000-000000000002', 1, null),
  ('75000000-0000-0000-0000-000000000003', 'b5000000-0000-0000-0000-000000000002', '65000000-0000-0000-0000-000000000003', 2, null),
  ('75000000-0000-0000-0000-000000000004', 'c5000000-0000-0000-0000-000000000003', '65000000-0000-0000-0000-000000000004', 3, null),
  ('75000000-0000-0000-0000-000000000005', 'd5000000-0000-0000-0000-000000000004', '65000000-0000-0000-0000-000000000005', 4, null),
  ('75000000-0000-0000-0000-000000000006', 'e5000000-0000-0000-0000-000000000005', '65000000-0000-0000-0000-000000000006', 5, null)
) as s (id, user_id, goal_id, n, photo);

-- Ana blocked Eve.
insert into public.blocks (blocker_id, blocked_id)
values ('a5000000-0000-0000-0000-000000000001', 'e5000000-0000-0000-0000-000000000005');

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

set local role authenticated;

-- ---- Ana's own feed ----------------------------------------------------------------
select public.test_act_as('a5000000-0000-0000-0000-000000000001');
select results_eq(
  $$ select goal_title from public.activity_feed() $$,
  $$ values ('Ana Sec+'), ('Ana Diary'), ('Ben Gym'), ('Cleo Piano') $$,
  'Ana sees her own, her group mate''s and her friend''s sessions, newest first; not a stranger''s or someone she blocked'
);
select results_eq(
  $$ select goal_title from public.activity_feed(null, '2026-11-20 11:00Z', '75000000-0000-0000-0000-000000000002', 2) $$,
  $$ values ('Ben Gym'), ('Cleo Piano') $$,
  'Paging continues after the cursor'
);
select isnt(
  (select photo_path from public.activity_feed() where session_id = '75000000-0000-0000-0000-000000000001'),
  null,
  'Ana sees her own photo path'
);

-- ---- A group's feed ----------------------------------------------------------------
select results_eq(
  $$ select goal_title from public.activity_feed('95000000-0000-0000-0000-000000000001') $$,
  $$ values ('Ana Sec+'), ('Ben Gym') $$,
  'Crew''s feed shows only goals shared to it, and not Eve whom Ana blocked'
);

select public.test_act_as('b5000000-0000-0000-0000-000000000002');
select results_eq(
  $$ select goal_title from public.activity_feed('95000000-0000-0000-0000-000000000001') $$,
  $$ values ('Ana Sec+'), ('Ben Gym'), ('Eve Run') $$,
  'Ben, who blocked no one, sees all of Crew''s shared sessions'
);
select isnt(
  (select photo_path from public.activity_feed('95000000-0000-0000-0000-000000000001')
   where session_id = '75000000-0000-0000-0000-000000000001'),
  null,
  'Ben sees the photo on Ana''s session shared to the group'
);
select ok(
  not exists (select 1 from public.activity_feed() where goal_title in ('Ana Diary', 'Cleo Piano', 'Dan Chess')),
  'Ben''s own feed has no private goals, nor friends of friends'
);

-- ---- Friends and strangers ---------------------------------------------------------
select public.test_act_as('c5000000-0000-0000-0000-000000000003');
select is(
  (select photo_path from public.activity_feed() where session_id = '75000000-0000-0000-0000-000000000001'),
  null,
  'Cleo sees Ana''s Friends-goal session but not its photo'
);

select public.test_act_as('d5000000-0000-0000-0000-000000000004');
select is(
  (select count(*)::int from public.activity_feed('95000000-0000-0000-0000-000000000001')),
  0,
  'A non-member gets an empty group feed'
);
select results_eq(
  $$ select goal_title from public.activity_feed() $$,
  $$ values ('Dan Chess') $$,
  'A stranger''s feed has only their own sessions'
);

select * from finish();
rollback;
