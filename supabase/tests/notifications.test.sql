-- Tests for notifications: friend went live, cheers, quiet hours, mutes, blocks, throttling,
-- and the streak check. Run with `npm run test:db` (needs Docker running).
begin;

create extension if not exists pgtap with schema extensions;

select plan(16);

-- ---- Arrange -----------------------------------------------------------------------
-- Crew: Ana, Ben, Dan, Eve, Fay, Gus, Hal. Cleo is Ana's friend. Everyone but Dan has
-- notifications on, with no quiet hours (so the test passes at any hour).
insert into auth.users (id, email)
select id::uuid, name || '@notify.dev'
from (values
  ('a6000000-0000-0000-0000-000000000001', 'ana'), ('b6000000-0000-0000-0000-000000000002', 'ben'),
  ('c6000000-0000-0000-0000-000000000003', 'cleo'), ('d6000000-0000-0000-0000-000000000004', 'dan'),
  ('e6000000-0000-0000-0000-000000000005', 'eve'), ('f6000000-0000-0000-0000-000000000006', 'fay'),
  ('16000000-0000-0000-0000-000000000007', 'gus'), ('26000000-0000-0000-0000-000000000008', 'hal')
) as u (id, name);

insert into public.profiles (id, username, display_name, timezone)
select id, split_part(email, '@', 1) || '_ntf', initcap(split_part(email, '@', 1)), 'UTC'
from auth.users where email like '%@notify.dev';

insert into public.groups (id, name, timezone, owner_id)
values ('96000000-0000-0000-0000-000000000001', 'Crew', 'UTC', 'a6000000-0000-0000-0000-000000000001');
insert into public.group_members (group_id, user_id)
select '96000000-0000-0000-0000-000000000001', id from auth.users
where email like '%@notify.dev' and email not in ('ana@notify.dev', 'cleo@notify.dev');

insert into public.connections (requester_id, addressee_id)
values ('a6000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000003');
update public.connections set status = 'accepted' where requester_id = 'a6000000-0000-0000-0000-000000000001';

insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
select id, 'https://push.example/' || id, 'k', 'a' from auth.users
where email like '%@notify.dev' and email <> 'dan@notify.dev';

insert into public.notification_settings (user_id, quiet_start, quiet_end, friend_live)
select id, 0, 0, email <> 'gus@notify.dev' from auth.users where email like '%@notify.dev';

-- Eve muted Ana; Fay blocked Ana; Hal is already working.
insert into public.notification_mutes (user_id, muted_user_id)
values ('e6000000-0000-0000-0000-000000000005', 'a6000000-0000-0000-0000-000000000001');
insert into public.blocks (blocker_id, blocked_id)
values ('f6000000-0000-0000-0000-000000000006', 'a6000000-0000-0000-0000-000000000001');
insert into public.user_statuses (user_id, state) values ('26000000-0000-0000-0000-000000000008', 'locked_in');

delete from vault.secrets where name in ('push_function_url', 'push_send_secret');
select vault.create_secret('http://push.test/functions/v1/send-push', 'push_function_url');
select vault.create_secret('test-secret', 'push_send_secret');

create temporary table queued_before as select count(*) as n from net.http_request_queue;

-- ---- Quiet hours -------------------------------------------------------------------
select ok(private.is_quiet_hour(23, 22, 8), '23:00 is quiet for 22-8');
select ok(private.is_quiet_hour(7, 22, 8), '07:00 is quiet for 22-8');
select ok(not private.is_quiet_hour(8, 22, 8), '08:00 is not quiet for 22-8');
select ok(private.is_quiet_hour(12, 9, 17), 'Midday is quiet for 9-17');
select ok(not private.is_quiet_hour(5, 0, 0), 'Equal start and end means no quiet hours');

-- ---- Friend went live --------------------------------------------------------------
insert into public.user_statuses (user_id, state) values ('a6000000-0000-0000-0000-000000000001', 'locked_in');

select results_eq(
  $$ select p.username from private.push_log l join public.profiles p on p.id = l.user_id
     where l.kind = 'friend_live' and l.about_id = 'a6000000-0000-0000-0000-000000000001' order by 1 $$,
  $$ values ('ben_ntf'), ('cleo_ntf') $$,
  'Ana going live reaches her group mate and her friend; not someone without push, muted, blocked, opted out, or already working'
);
select is(
  (select count(*)::int from net.http_request_queue) - (select n from queued_before)::int,
  2,
  'Two pushes were queued'
);
select is(
  (select convert_from(body, 'UTF8')::jsonb -> 'payload' from net.http_request_queue
   where convert_from(body, 'UTF8')::jsonb ->> 'user_id' = 'b6000000-0000-0000-0000-000000000002'
   order by id desc limit 1),
  jsonb_build_object(
    'title', 'Ana is Locked In',
    'body', '1 other is Locked In too. Join in: start a session of your own.',
    'url', '/dashboard?join=ana_ntf',
    'tag', 'friend-live'
  ),
  'Ben''s push names Ana, counts others he can see Locked In (Hal), links to join in, and never names a goal'
);

update public.user_statuses set state = 'off_the_clock' where user_id = 'a6000000-0000-0000-0000-000000000001';
update public.user_statuses set state = 'locked_in' where user_id = 'a6000000-0000-0000-0000-000000000001';
select is(
  (select count(*)::int from private.push_log where kind = 'friend_live' and about_id = 'a6000000-0000-0000-0000-000000000001'),
  2,
  'Going live again within the hour sends nothing new'
);

-- ---- Cheers ------------------------------------------------------------------------
insert into public.goals (id, user_id, title, visibility)
values ('66000000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001', 'Sec+', 'groups');
insert into public.goal_groups (goal_id, group_id)
values ('66000000-0000-0000-0000-000000000001', '96000000-0000-0000-0000-000000000001');
insert into public.sessions (id, user_id, goal_id, started_at, ended_at, duration_seconds, end_reason)
values ('76000000-0000-0000-0000-000000000001', 'a6000000-0000-0000-0000-000000000001',
        '66000000-0000-0000-0000-000000000001', now() - interval '2 hours', now() - interval '1 hour', 3600, 'stopped');

insert into public.reactions (session_id, user_id, kind)
values ('76000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000002', 'clap');
select is(
  (select convert_from(body, 'UTF8')::jsonb -> 'payload' ->> 'title' from net.http_request_queue order by id desc limit 1),
  'Ben cheered you on',
  'Ana hears about Ben''s cheer'
);
insert into public.reactions (session_id, user_id, kind)
values ('76000000-0000-0000-0000-000000000001', '16000000-0000-0000-0000-000000000007', 'fire');
select is(
  (select count(*)::int from private.push_log where kind = 'cheer' and user_id = 'a6000000-0000-0000-0000-000000000001'),
  1,
  'A second cheer within 10 minutes doesn''t send another push'
);

update public.notification_settings set cheers = false where user_id = 'b6000000-0000-0000-0000-000000000002';
select ok(not private.wants_push('b6000000-0000-0000-0000-000000000002', 'cheers'), 'Turning cheers off is respected');
select ok(not private.wants_push('d6000000-0000-0000-0000-000000000004', 'cheers'), 'No push without a subscription');

-- ---- Streak at risk ----------------------------------------------------------------
-- Ben worked yesterday (UTC) and not today.
insert into public.goals (id, user_id, title, visibility)
values ('66000000-0000-0000-0000-000000000002', 'b6000000-0000-0000-0000-000000000002', 'Gym', 'private');
insert into public.sessions (id, user_id, goal_id, started_at, ended_at, duration_seconds, end_reason)
values ('76000000-0000-0000-0000-000000000002', 'b6000000-0000-0000-0000-000000000002', '66000000-0000-0000-0000-000000000002',
        (((now() at time zone 'UTC')::date - 1) + time '12:00') at time zone 'UTC',
        (((now() at time zone 'UTC')::date - 1) + time '13:00') at time zone 'UTC', 3600, 'stopped');
insert into public.session_stretches (session_id, user_id, goal_id, started_at, ended_at)
select id, user_id, goal_id, started_at, ended_at from public.sessions where id = '76000000-0000-0000-0000-000000000002';

select ok(private.streak_at_risk('b6000000-0000-0000-0000-000000000002'), 'A streak through yesterday is at risk today');
select ok(not private.streak_at_risk('c6000000-0000-0000-0000-000000000003'), 'No streak, nothing at risk');

update public.sessions set started_at = now() - interval '1 minute', ended_at = now() where id = '76000000-0000-0000-0000-000000000002';
update public.session_stretches set started_at = now() - interval '1 minute', ended_at = now()
where session_id = '76000000-0000-0000-0000-000000000002';
select ok(not private.streak_at_risk('b6000000-0000-0000-0000-000000000002'), 'Once today has time, it''s safe');

select * from finish();
rollback;
