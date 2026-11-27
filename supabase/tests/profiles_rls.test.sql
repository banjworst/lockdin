-- RLS and constraint tests for public.profiles.
-- Run with `npm run test:db` (needs Docker running for the local Supabase stack).
begin;

create extension if not exists pgtap with schema extensions;

select plan(8);

-- Arrange: three auth users. Alice and Bob have profiles; Carol does not yet.
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'alice@test.dev'),
  ('22222222-2222-2222-2222-222222222222', 'bob@test.dev'),
  ('33333333-3333-3333-3333-333333333333', 'carol@test.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('11111111-1111-1111-1111-111111111111', 'alice', 'Alice', 'America/New_York'),
  ('22222222-2222-2222-2222-222222222222', 'bob', 'Bob', 'Europe/London');

-- Act as Alice.
set local role authenticated;
set local request.jwt.claims = '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

select results_eq(
  'select username from public.profiles',
  $$ values ('alice'::text) $$,
  'a user sees only their own profile'
);

select is_empty(
  $$ update public.profiles set display_name = 'Hacked'
     where id = '22222222-2222-2222-2222-222222222222' returning id $$,
  'a user cannot update someone else''s profile'
);

select lives_ok(
  $$ update public.profiles set display_name = 'Alice A.'
     where id = '11111111-1111-1111-1111-111111111111' $$,
  'a user can update their own profile'
);

select throws_ok(
  $$ insert into public.profiles (id, username, display_name, timezone)
     values ('33333333-3333-3333-3333-333333333333', 'carol', 'Carol', 'UTC') $$,
  '42501',
  null,
  'a user cannot create a profile for someone else'
);

reset role;

-- Constraints apply to everyone, including privileged roles.
select throws_ok(
  $$ insert into public.profiles (id, username, display_name, timezone)
     values ('33333333-3333-3333-3333-333333333333', 'carol', 'Carol', 'Mars/Olympus') $$,
  '22023',
  null,
  'an unknown timezone is rejected'
);

select throws_ok(
  $$ insert into public.profiles (id, username, display_name, timezone)
     values ('33333333-3333-3333-3333-333333333333', 'Carol!', 'Carol', 'UTC') $$,
  '23514',
  null,
  'a username with uppercase or symbols is rejected'
);

select throws_ok(
  $$ insert into public.profiles (id, username, display_name, timezone)
     values ('33333333-3333-3333-3333-333333333333', 'alice', 'Carol', 'UTC') $$,
  '23505',
  null,
  'a duplicate username is rejected'
);

-- Signed-out visitors have no access at all.
set local role anon;

select throws_ok(
  'select * from public.profiles',
  '42501',
  null,
  'signed-out visitors cannot read profiles'
);

reset role;

select * from finish();
rollback;
