-- RLS and privacy tests for connections (friend requests).
-- Run with `npm run test:db` (needs Docker running for the local Supabase stack).
begin;

create extension if not exists pgtap with schema extensions;

select plan(13);

-- Arrange: Dave sends Erin a request; Frank is an outsider.
insert into auth.users (id, email) values
  ('d0000000-0000-0000-0000-000000000004', 'dave@test.dev'),
  ('e0000000-0000-0000-0000-000000000005', 'erin@test.dev'),
  ('f0000000-0000-0000-0000-000000000006', 'frank@test.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('d0000000-0000-0000-0000-000000000004', 'dave', 'Dave', 'UTC'),
  ('e0000000-0000-0000-0000-000000000005', 'erin', 'Erin', 'UTC'),
  ('f0000000-0000-0000-0000-000000000006', 'frank', 'Frank', 'UTC');

-- Switches the simulated signed-in user. Created inside the test transaction, so the
-- final rollback removes it.
create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

set local role authenticated;

-- ---- Sending a request -----------------------------------------------------
select public.test_act_as('d0000000-0000-0000-0000-000000000004');

select lives_ok(
  $$ insert into public.connections (addressee_id) values ('e0000000-0000-0000-0000-000000000005') $$,
  'a user can send a connection request'
);

select results_eq(
  $$ select status, requester_id from public.connections $$,
  $$ values ('pending'::text, 'd0000000-0000-0000-0000-000000000004'::uuid) $$,
  'a new request is pending and sent by the caller'
);

select results_eq(
  $$ select username from public.profiles $$,
  $$ values ('dave'::text) $$,
  'sending a request does not reveal the recipient''s profile'
);

select throws_ok(
  $$ insert into public.connections (addressee_id) values ('d0000000-0000-0000-0000-000000000004') $$,
  '23514',
  null,
  'a user cannot send a request to themselves'
);

select is_empty(
  $$ update public.connections set status = 'accepted' returning id $$,
  'the sender cannot accept their own request'
);

-- ---- Receiving a request ----------------------------------------------------
select public.test_act_as('e0000000-0000-0000-0000-000000000005');

select results_eq(
  $$ select username from public.profiles order by username $$,
  $$ values ('dave'::text), ('erin'::text) $$,
  'the recipient can see who sent them a request'
);

select throws_ok(
  $$ insert into public.connections (addressee_id) values ('d0000000-0000-0000-0000-000000000004') $$,
  '23505',
  null,
  'a second request between the same two users is rejected, in either direction'
);

select results_eq(
  $$ update public.connections set status = 'accepted' returning status, responded_at is not null $$,
  $$ values ('accepted'::text, true) $$,
  'the recipient can accept, which records when they responded'
);

-- ---- After accepting ----------------------------------------------------------
select public.test_act_as('d0000000-0000-0000-0000-000000000004');

select results_eq(
  $$ select username from public.profiles order by username $$,
  $$ values ('dave'::text), ('erin'::text) $$,
  'once accepted, both users can see each other''s profiles'
);

-- ---- Outsiders ----------------------------------------------------------------
select public.test_act_as('f0000000-0000-0000-0000-000000000006');

select is_empty($$ select 1 from public.connections $$, 'an outsider cannot see other people''s connections');
select results_eq(
  $$ select username from public.profiles $$,
  $$ values ('frank'::text) $$,
  'an outsider cannot see connected users'' profiles'
);

-- ---- Removing -----------------------------------------------------------------
select public.test_act_as('e0000000-0000-0000-0000-000000000005');

select results_eq(
  $$ delete from public.connections returning addressee_id $$,
  $$ values ('e0000000-0000-0000-0000-000000000005'::uuid) $$,
  'either user can remove the connection'
);

reset role;
set local role anon;

select throws_ok(
  'select * from public.connections',
  '42501',
  null,
  'signed-out visitors cannot read connections'
);

reset role;

select * from finish();
rollback;
