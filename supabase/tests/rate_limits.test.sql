-- Tests for rate limits on the app's own actions (PRD 5, build order step 12).
-- Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(12);

-- ---- Arrange -----------------------------------------------------------------------
-- Ana and Ben each have a private goal. Ana is the admin of Crew.
insert into auth.users (id, email) values
  ('ad000000-0000-0000-0000-000000000001', 'ana@limits.dev'),
  ('bd000000-0000-0000-0000-000000000002', 'ben@limits.dev');

insert into public.profiles (id, username, display_name, timezone) values
  ('ad000000-0000-0000-0000-000000000001', 'ana_rl', 'Ana', 'UTC'),
  ('bd000000-0000-0000-0000-000000000002', 'ben_rl', 'Ben', 'UTC');

insert into public.goals (id, user_id, title, visibility) values
  ('9d000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000001', 'Piano', 'private'),
  ('9d000000-0000-0000-0000-000000000002', 'bd000000-0000-0000-0000-000000000002', 'Gym', 'private');

create function public.test_act_as(user_id uuid) returns void language sql as $$
  select set_config(
    'request.jwt.claims',
    json_build_object('sub', user_id, 'role', 'authenticated')::text,
    true
  );
$$;
grant execute on function public.test_act_as(uuid) to authenticated;

-- ---- The table and counter are out of reach -----------------------------------------
select ok(
  (select relrowsecurity from pg_class where oid = 'public.rate_limits'::regclass),
  'rate_limits has row-level security on'
);

select ok(
  not has_function_privilege('authenticated', 'private.hit_rate_limit(text)', 'execute'),
  'signed-in users cannot add to or reset their own counts directly'
);

select ok(
  not has_function_privilege('authenticated', 'private.start_session_unlimited(uuid)', 'execute'),
  'signed-in users cannot call the unlimited timer function behind the limit'
);

set local role authenticated;
select public.test_act_as('ad000000-0000-0000-0000-000000000001');

select throws_ok(
  $$ select * from public.rate_limits $$,
  '42501', null,
  'signed-in users cannot read the rate_limits table'
);

-- ---- Timer: 30 per minute ----------------------------------------------------------
select lives_ok(
  $$ do $do$ begin
       for i in 1..15 loop
         perform public.start_session('9d000000-0000-0000-0000-000000000001');
         perform public.end_session();
       end loop;
     end $do$ $$,
  'Ana can start and end her timer 30 times in a minute'
);

select throws_ok(
  $$ select public.start_session('9d000000-0000-0000-0000-000000000001') $$,
  'LDRAT', null,
  'the 31st timer action in the same minute is refused'
);

select lives_ok(
  $$ select public.save_goal('Piano', 'private', '{}', null, null, '9d000000-0000-0000-0000-000000000001') $$,
  'each action has its own limit: Ana can still save a goal'
);

select public.test_act_as('bd000000-0000-0000-0000-000000000002');

select lives_ok(
  $$ select public.start_session('9d000000-0000-0000-0000-000000000002') $$,
  'limits are per person: Ben can still start his timer'
);

-- A minute later, Ana's count starts over and the old window is cleared away.
reset role;
update public.rate_limits set window_start = window_start - interval '1 minute'
where user_id = 'ad000000-0000-0000-0000-000000000001' and action = 'timer';
set local role authenticated;
select public.test_act_as('ad000000-0000-0000-0000-000000000001');

select lives_ok(
  $$ select public.start_session('9d000000-0000-0000-0000-000000000001') $$,
  'in the next minute Ana can use her timer again'
);

reset role;
select results_eq(
  $$ select count(*)::int, sum(count)::int from public.rate_limits
     where user_id = 'ad000000-0000-0000-0000-000000000001' and action = 'timer' $$,
  $$ values (1, 1) $$,
  'only the current window is kept'
);
set local role authenticated;

-- ---- Friend requests: unknown usernames count too ----------------------------------
select is(
  (select count(*)::int from generate_series(1, 30) as i
   where public.send_connection_request('nobody_' || i) is null),
  30,
  'requests to 30 unknown usernames each return null'
);

select throws_ok(
  $$ select public.send_connection_request('ben_rl') $$,
  'LDRAT', null,
  'so checking which usernames exist is capped: the 31st request in the hour is refused'
);

select * from finish();
rollback;
