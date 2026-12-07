-- Tests for profile pictures in the private avatars bucket (PRD 4.1, 5).
-- Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(10);

-- ---- Arrange -----------------------------------------------------------------------
-- Ana and Ben share Crew. Fay is Ana's friend. Cleo knows no one.
insert into auth.users (id, email) values
  ('ae000000-0000-0000-0000-000000000001', 'ana@avatars.dev'),
  ('be000000-0000-0000-0000-000000000002', 'ben@avatars.dev'),
  ('fe000000-0000-0000-0000-000000000003', 'fay@avatars.dev'),
  ('ce000000-0000-0000-0000-000000000004', 'cleo@avatars.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('ae000000-0000-0000-0000-000000000001', 'ana_av', 'Ana', 'UTC'),
  ('be000000-0000-0000-0000-000000000002', 'ben_av', 'Ben', 'UTC'),
  ('fe000000-0000-0000-0000-000000000003', 'fay_av', 'Fay', 'UTC'),
  ('ce000000-0000-0000-0000-000000000004', 'cleo_av', 'Cleo', 'UTC');

insert into public.groups (id, name, timezone, owner_id)
values ('9e000000-0000-0000-0000-000000000001', 'Crew', 'UTC', 'ae000000-0000-0000-0000-000000000001');
insert into public.group_members (group_id, user_id)
values ('9e000000-0000-0000-0000-000000000001', 'be000000-0000-0000-0000-000000000002');

insert into public.connections (requester_id, addressee_id)
values ('ae000000-0000-0000-0000-000000000001', 'fe000000-0000-0000-0000-000000000003');
update public.connections set status = 'accepted'
where requester_id = 'ae000000-0000-0000-0000-000000000001';

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

select ok(
  (select not public from storage.buckets where id = 'avatars'),
  'the avatars bucket is private, so photos are only reachable through signed links'
);

-- ---- Uploading: only into your own folder ------------------------------------------
set local role authenticated;
select public.test_act_as('ae000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'ae000000-0000-0000-0000-000000000001/1.jpg') $$,
  'Ana can upload a photo into her own folder'
);

select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'be000000-0000-0000-0000-000000000002/1.jpg') $$,
  '42501', null,
  'Ana cannot upload into Ben''s folder'
);

select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'loose.jpg') $$,
  '42501', null,
  'a file outside any user folder is refused'
);

select lives_ok(
  $$ update public.profiles set avatar_path = 'ae000000-0000-0000-0000-000000000001/1.jpg'
     where id = 'ae000000-0000-0000-0000-000000000001' $$,
  'Ana can set her own photo'
);

select throws_ok(
  $$ update public.profiles set avatar_path = 'be000000-0000-0000-0000-000000000002/1.jpg'
     where id = 'ae000000-0000-0000-0000-000000000001' $$,
  '23514', null,
  'her profile can only point at a file in her own folder'
);

-- ---- Seeing it: whoever can see the profile ----------------------------------------
select public.test_act_as('be000000-0000-0000-0000-000000000002');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'),
  1,
  'Ben, in Ana''s group, can see her photo'
);

select public.test_act_as('fe000000-0000-0000-0000-000000000003');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'),
  1,
  'Fay, Ana''s friend, can see her photo'
);

select public.test_act_as('ce000000-0000-0000-0000-000000000004');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'avatars'),
  0,
  'Cleo, a stranger, cannot see it'
);

select public.test_act_as('be000000-0000-0000-0000-000000000002');
select results_eq(
  $$ with changed as (
       update storage.objects set name = 'be000000-0000-0000-0000-000000000002/stolen.jpg'
       where bucket_id = 'avatars' returning 1)
     select count(*)::int from changed $$,
  $$ values (0) $$,
  'Ben can see Ana''s photo but cannot replace or move it'
);

select * from finish();
rollback;
