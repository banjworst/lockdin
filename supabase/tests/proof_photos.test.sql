-- Tests for proof-of-work photos (PRD 4.6, 5): who can attach one, and who can see it.
-- Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(17);

-- ---- Arrange -----------------------------------------------------------------------
-- Ana and Ben share Crew (individual mode) and Team (common mode). Cleo is Ana's friend
-- but in no group with her. Dan is a stranger.
insert into auth.users (id, email) values
  ('a3000000-0000-0000-0000-000000000001', 'ana@proof.dev'),
  ('b3000000-0000-0000-0000-000000000002', 'ben@proof.dev'),
  ('c3000000-0000-0000-0000-000000000003', 'cleo@proof.dev'),
  ('d3000000-0000-0000-0000-000000000004', 'dan@proof.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a3000000-0000-0000-0000-000000000001', 'ana_proof', 'Ana', 'UTC'),
  ('b3000000-0000-0000-0000-000000000002', 'ben_proof', 'Ben', 'UTC'),
  ('c3000000-0000-0000-0000-000000000003', 'cleo_proof', 'Cleo', 'UTC'),
  ('d3000000-0000-0000-0000-000000000004', 'dan_proof', 'Dan', 'UTC');

insert into public.connections (requester_id, addressee_id) values
  ('a3000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000003');
update public.connections set status = 'accepted' where requester_id = 'a3000000-0000-0000-0000-000000000001';

insert into public.groups (id, name, timezone, owner_id, goal_mode) values
  ('93000000-0000-0000-0000-000000000001', 'Crew', 'UTC', 'a3000000-0000-0000-0000-000000000001', 'individual'),
  ('93000000-0000-0000-0000-000000000002', 'Team', 'UTC', 'a3000000-0000-0000-0000-000000000001', 'common');
insert into public.group_members (group_id, user_id) values
  ('93000000-0000-0000-0000-000000000001', 'b3000000-0000-0000-0000-000000000002'),
  ('93000000-0000-0000-0000-000000000002', 'b3000000-0000-0000-0000-000000000002');

-- Ana's Sec+ is a Friends goal shared to Crew, so Cleo (friend) and Ben (Crew) both see it.
insert into public.goals (id, user_id, title, visibility) values
  ('63000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', 'Sec+', 'friends');
insert into public.goal_groups (goal_id, group_id) values
  ('63000000-0000-0000-0000-000000000001', '93000000-0000-0000-0000-000000000001');
insert into public.goals (id, group_id, title)
values ('63000000-0000-0000-0000-000000000002', '93000000-0000-0000-0000-000000000002', 'Team goal');

insert into public.sessions (id, user_id, goal_id, started_at, ended_at, running_since, duration_seconds, end_reason) values
  -- Ana, finished, on Sec+.
  ('73000000-0000-0000-0000-000000000001', 'a3000000-0000-0000-0000-000000000001', '63000000-0000-0000-0000-000000000001',
   now() - interval '3 hours', now() - interval '2 hours', null, 3600, 'stopped'),
  -- Ben, finished, on Team's common goal.
  ('73000000-0000-0000-0000-000000000002', 'b3000000-0000-0000-0000-000000000002', '63000000-0000-0000-0000-000000000002',
   now() - interval '3 hours', now() - interval '2 hours', null, 3600, 'stopped'),
  -- Ana, still running.
  ('73000000-0000-0000-0000-000000000003', 'a3000000-0000-0000-0000-000000000001', '63000000-0000-0000-0000-000000000001',
   now() - interval '10 minutes', null, now() - interval '10 minutes', 0, null);

-- The uploaded files (Storage would write these rows on upload).
insert into storage.objects (bucket_id, name) values
  ('proofs', 'a3000000-0000-0000-0000-000000000001/73000000-0000-0000-0000-000000000001-1765000000000.jpg'),
  ('proofs', 'a3000000-0000-0000-0000-000000000001/73000000-0000-0000-0000-000000000001-1765000000001.jpg'),
  ('proofs', 'b3000000-0000-0000-0000-000000000002/73000000-0000-0000-0000-000000000002-1765000000000.jpg');

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

create function public.test_visible_proofs() returns setof text language sql as $$
  select name from storage.objects where bucket_id = 'proofs' order by name;
$$;
grant execute on function public.test_visible_proofs() to authenticated;

select ok(
  (select not public from storage.buckets where id = 'proofs'),
  'The proofs bucket is private'
);

set local role authenticated;

-- ---- Attaching ---------------------------------------------------------------------
select public.test_act_as('a3000000-0000-0000-0000-000000000001');

select is(
  public.set_session_photo(
    '73000000-0000-0000-0000-000000000001',
    'a3000000-0000-0000-0000-000000000001/73000000-0000-0000-0000-000000000001-1765000000000.jpg'
  ),
  null,
  'Ana attaches a photo to her finished session'
);
select throws_ok(
  $$ select public.set_session_photo('73000000-0000-0000-0000-000000000001',
       'a3000000-0000-0000-0000-000000000001/somewhere-else.jpg') $$,
  'LDPTH', null,
  'The path must be one of this session''s files'
);
select throws_ok(
  $$ select public.set_session_photo('73000000-0000-0000-0000-000000000003',
       'a3000000-0000-0000-0000-000000000001/73000000-0000-0000-0000-000000000003-1765000000000.jpg') $$,
  'LDSNF', null,
  'A running session cannot have a photo yet'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('proofs', 'b3000000-0000-0000-0000-000000000002/73000000-0000-0000-0000-000000000002-1.jpg') $$,
  '42501', null,
  'Ana cannot upload into Ben''s folder'
);

select public.test_act_as('b3000000-0000-0000-0000-000000000002');
select throws_ok(
  $$ select public.set_session_photo('73000000-0000-0000-0000-000000000001', null) $$,
  'LDSNF', null,
  'Ben cannot change Ana''s session'
);
select is(
  public.set_session_photo(
    '73000000-0000-0000-0000-000000000002',
    'b3000000-0000-0000-0000-000000000002/73000000-0000-0000-0000-000000000002-1765000000000.jpg'
  ),
  null,
  'Ben attaches a photo to his common-goal session'
);

-- ---- Seeing ------------------------------------------------------------------------
select ok(
  'a3000000-0000-0000-0000-000000000001/73000000-0000-0000-0000-000000000001-1765000000000.jpg'
    in (select public.test_visible_proofs()),
  'Ben (in the group the goal is shared to) sees Ana''s photo'
);
select ok(
  'a3000000-0000-0000-0000-000000000001/73000000-0000-0000-0000-000000000001-1765000000001.jpg'
    not in (select public.test_visible_proofs()),
  'Ben cannot see Ana''s files that aren''t attached to a session'
);

select public.test_act_as('a3000000-0000-0000-0000-000000000001');
select ok(
  'b3000000-0000-0000-0000-000000000002/73000000-0000-0000-0000-000000000002-1765000000000.jpg'
    in (select public.test_visible_proofs()),
  'Ana sees Ben''s photo on their group''s common goal'
);
select is(
  (select count(*)::int from public.test_visible_proofs() n where n like 'a3000000-%'),
  2,
  'Ana sees every file in her own folder'
);

select public.test_act_as('c3000000-0000-0000-0000-000000000003');
select is(
  (select count(*)::int from public.sessions where id = '73000000-0000-0000-0000-000000000001'),
  1,
  'Cleo, Ana''s friend, can see the session on a Friends goal'
);
select is(
  (select count(*)::int from public.test_visible_proofs()),
  0,
  'but not its photo: proofs go only to the group'
);

select public.test_act_as('d3000000-0000-0000-0000-000000000004');
select is(
  (select count(*)::int from public.test_visible_proofs()),
  0,
  'A stranger sees no photos'
);

-- ---- Replacing and leaving ---------------------------------------------------------
select public.test_act_as('a3000000-0000-0000-0000-000000000001');
select is(
  public.set_session_photo(
    '73000000-0000-0000-0000-000000000001',
    'a3000000-0000-0000-0000-000000000001/73000000-0000-0000-0000-000000000001-1765000000001.jpg'
  ),
  'a3000000-0000-0000-0000-000000000001/73000000-0000-0000-0000-000000000001-1765000000000.jpg',
  'Replacing returns the old path, so the app can delete that file'
);

reset role;
delete from public.group_members
where group_id = '93000000-0000-0000-0000-000000000001' and user_id = 'b3000000-0000-0000-0000-000000000002';
set local role authenticated;
select public.test_act_as('b3000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from public.test_visible_proofs() n where n like 'a3000000-%'),
  0,
  'After Ben leaves Crew, he no longer sees Ana''s photo'
);

reset role;
select ok(
  exists (select 1 from public.sessions where photo_path is not null and photo_path not like user_id::text || '/%') is false,
  'Every attached photo is in its owner''s folder'
);

select * from finish();
rollback;
