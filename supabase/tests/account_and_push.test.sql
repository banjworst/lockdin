-- Tests for push subscriptions (owner-only RLS), sending the check-in push, and account
-- deletion (PRD 4.1, 5). Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(18);

-- ---- Arrange -----------------------------------------------------------------------
-- Ana and Ben share Crew; Ana created it, so she is its only admin.
insert into auth.users (id, email) values
  ('a1000000-0000-0000-0000-000000000001', 'ana@push.dev'),
  ('b1000000-0000-0000-0000-000000000002', 'ben@push.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('a1000000-0000-0000-0000-000000000001', 'ana_push', 'Ana', 'UTC'),
  ('b1000000-0000-0000-0000-000000000002', 'ben_push', 'Ben', 'UTC');

insert into public.groups (id, name, timezone, owner_id)
values ('91000000-0000-0000-0000-000000000001', 'Crew', 'UTC', 'a1000000-0000-0000-0000-000000000001');
insert into public.group_members (group_id, user_id)
values ('91000000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000002');

insert into public.goals (id, user_id, title, visibility)
values ('61000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'Piano', 'private');

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

-- ---- Push subscriptions: owner only ------------------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.push_subscriptions'::regclass),
  'push_subscriptions has row-level security on'
);

set local role authenticated;
select public.test_act_as('a1000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ insert into public.push_subscriptions (endpoint, p256dh, auth)
     values ('https://push.example/ana-laptop', 'key-ana', 'auth-ana') $$,
  'Ana can save her own subscription'
);

select throws_ok(
  $$ insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
     values ('b1000000-0000-0000-0000-000000000002', 'https://push.example/fake', 'k', 'a') $$,
  '42501',
  null,
  'Ana cannot save a subscription for Ben'
);

select throws_ok(
  $$ insert into public.push_subscriptions (endpoint, p256dh, auth)
     values ('http://push.example/not-https', 'k', 'a') $$,
  '23514',
  null,
  'Endpoints must be https'
);

select public.test_act_as('b1000000-0000-0000-0000-000000000002');

select is(
  (select count(*)::int from public.push_subscriptions),
  0,
  'Ben, a group mate, cannot see Ana''s subscription'
);

select results_eq(
  $$ with removed as (delete from public.push_subscriptions returning 1) select count(*)::int from removed $$,
  array[0],
  'Ben cannot delete Ana''s subscription'
);

select results_eq(
  $$ with changed as (update public.push_subscriptions set auth = 'stolen' returning 1) select count(*)::int from changed $$,
  array[0],
  'Ben cannot change Ana''s subscription'
);

reset role;
set local role anon;
select throws_ok(
  $$ select count(*) from public.push_subscriptions $$,
  '42501',
  null,
  'Signed-out visitors cannot read push subscriptions at all'
);
reset role;

select is(
  (select auth from public.push_subscriptions where endpoint = 'https://push.example/ana-laptop'),
  'auth-ana',
  'Ana''s subscription is untouched'
);

-- A shared computer: Ben turns notifications on in the browser Ana used.
set local role authenticated;
select public.test_act_as('b1000000-0000-0000-0000-000000000002');
select public.save_push_subscription('https://push.example/ana-laptop', 'key-ben', 'auth-ben');
reset role;

select is(
  (select user_id::text from public.push_subscriptions where endpoint = 'https://push.example/ana-laptop'),
  'b1000000-0000-0000-0000-000000000002',
  'The browser now belongs to Ben, so Ana''s notifications stop showing there'
);

-- ---- Sending -----------------------------------------------------------------------
-- Replaces any set up for local development (rolled back at the end).
delete from vault.secrets where name in ('push_function_url', 'push_send_secret');
select vault.create_secret('http://push.test/functions/v1/send-push', 'push_function_url');
select vault.create_secret('test-secret', 'push_send_secret');

create temporary table queued_before as select count(*) as n from net.http_request_queue;

select private.send_push('a1000000-0000-0000-0000-000000000001', private.check_in_push_payload());
select is(
  (select count(*) from net.http_request_queue) - (select n from queued_before),
  0::bigint,
  'No request is sent for a user with no subscriptions'
);

-- Ana turns notifications on again on her phone, then her session runs past 2 hours.
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
values ('a1000000-0000-0000-0000-000000000001', 'https://push.example/ana-phone', 'key', 'auth');
insert into public.sessions (user_id, goal_id, started_at, running_since)
values (
  'a1000000-0000-0000-0000-000000000001',
  '61000000-0000-0000-0000-000000000001',
  now() - interval '125 minutes',
  now() - interval '125 minutes'
);

select private.settle_sessions();

select is(
  (select count(*) from net.http_request_queue) - (select n from queued_before),
  1::bigint,
  'Pausing Ana''s session at 2 hours queues one push request'
);

select is(
  (select convert_from(body, 'UTF8')::jsonb from net.http_request_queue order by id desc limit 1),
  jsonb_build_object(
    'user_id', 'a1000000-0000-0000-0000-000000000001',
    'payload', private.check_in_push_payload()
  ),
  'The request names Ana and carries the "Still Lockd In?" reminder'
);

select private.settle_sessions();
select is(
  (select count(*) from net.http_request_queue) - (select n from queued_before),
  1::bigint,
  'An already paused session is not pushed again'
);

-- ---- Account deletion --------------------------------------------------------------
select ok(
  not has_function_privilege('anon', 'public.delete_own_account(text)', 'execute'),
  'Signed-out visitors cannot call delete_own_account'
);

set local role authenticated;
select public.test_act_as('a1000000-0000-0000-0000-000000000001');

select throws_ok(
  $$ select public.delete_own_account('ben_push') $$,
  'LDCNF',
  null,
  'Deleting needs the caller''s own username typed exactly'
);

select public.delete_own_account(' Ana_Push ');
reset role;

select is(
  (select count(*)::int from auth.users where id = 'a1000000-0000-0000-0000-000000000001')
    + (select count(*)::int from public.profiles where id = 'a1000000-0000-0000-0000-000000000001')
    + (select count(*)::int from public.goals where user_id = 'a1000000-0000-0000-0000-000000000001')
    + (select count(*)::int from public.sessions where user_id = 'a1000000-0000-0000-0000-000000000001')
    + (select count(*)::int from public.push_subscriptions where user_id = 'a1000000-0000-0000-0000-000000000001'),
  0,
  'Ana''s account, profile, goals, sessions, and subscriptions are all gone'
);

select is(
  (select role::text from public.group_members
   where group_id = '91000000-0000-0000-0000-000000000001' and user_id = 'b1000000-0000-0000-0000-000000000002'),
  'admin',
  'Crew keeps going: Ben becomes its admin'
);

select * from finish();
rollback;
