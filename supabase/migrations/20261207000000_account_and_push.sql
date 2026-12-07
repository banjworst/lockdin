-- Settings: account deletion (PRD 4.1, 5) and web push notifications.
--
-- Account deletion: public.delete_own_account deletes the caller's auth user. Every table
-- that holds a user's data cascades from it (profiles, then goals, sessions, memberships,
-- connections, statuses, invites, rate limits, push subscriptions). Groups keep going:
-- group_members_after_leave promotes the earliest member when the last admin goes, and
-- deletes a group left with no members. Common goals belong to the group, not to whoever
-- created them, so they stay. Profile photos are files in Storage, which refuses SQL
-- deletes; the app removes them through the Storage API before calling this.
--
-- Web push (pulled forward from Phase 2 on purpose): each browser that turns notifications
-- on stores its push subscription here. private.send_push asks the send-push Edge Function
-- to deliver a message to all of a user's browsers, through pg_net (an HTTP request queued
-- in the database and sent after the transaction commits). The function's URL and a shared
-- secret live in Vault, set per environment by hand, never in the repo:
--   select vault.create_secret('<url>/functions/v1/send-push', 'push_function_url');
--   select vault.create_secret('<random secret>', 'push_send_secret');
-- Without them, send_push does nothing, so a database without push set up still works.
--
-- First trigger: the 2-hour "Still Lockd In?" pause. settle_sessions (run every minute by
-- pg_cron, and by the timer functions) pushes a check-in reminder to each user whose
-- session it just paused.
--
-- Errors:
--   LDCNF the typed username doesn't match (account deletion)

create extension if not exists pg_net;

-- ---------------------------------------------------------------------------
-- Account deletion
-- ---------------------------------------------------------------------------

create function public.delete_own_account(p_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  -- The same type-to-confirm check the app makes, so a direct API call can't skip it.
  if not exists (
    select 1 from public.profiles where id = uid and username = lower(btrim(coalesce(p_username, '')))
  ) then
    raise exception 'Type your username to confirm' using errcode = 'LDCNF';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_own_account(text) from public, anon;
grant execute on function public.delete_own_account(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Push subscriptions: one row per browser that turned notifications on
-- ---------------------------------------------------------------------------

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The push service URL for one browser. Unique: a browser belongs to whoever turned
  -- notifications on there most recently (see save_push_subscription).
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) <= 1000),
  -- The browser's public key and auth secret, which encrypt each message to it.
  p256dh text not null check (length(p256dh) between 1 and 200),
  auth text not null check (length(auth) between 1 and 100),
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

comment on table public.push_subscriptions is
  'Web push subscriptions, one per browser with notifications on. Only the owner can read or change theirs.';

alter table public.push_subscriptions enable row level security;

create policy "Users can read their own push subscriptions"
  on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can add their own push subscriptions"
  on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can update their own push subscriptions"
  on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can delete their own push subscriptions"
  on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.push_subscriptions from anon;

-- Saves this browser's subscription for the caller. If someone else had turned
-- notifications on in the same browser (a shared computer), their subscription is
-- dropped, so their notifications stop showing up for the next person.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id <> uid;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (uid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

revoke all on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Sending: hands a message to the send-push Edge Function
-- ---------------------------------------------------------------------------

-- payload: {"title", "body", "url", "tag"}, shown by public/sw.js.
create function private.send_push(target_user_id uuid, payload jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  function_url text;
  send_secret text;
begin
  if not exists (select 1 from public.push_subscriptions where user_id = target_user_id) then
    return;
  end if;
  select decrypted_secret into function_url from vault.decrypted_secrets where name = 'push_function_url';
  select decrypted_secret into send_secret from vault.decrypted_secrets where name = 'push_send_secret';
  if function_url is null or send_secret is null then
    return;
  end if;
  perform net.http_post(
    url := function_url,
    body := jsonb_build_object('user_id', target_user_id, 'payload', payload),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', send_secret)
  );
end;
$$;

revoke all on function private.send_push(uuid, jsonb) from public, anon, authenticated;

-- What the check-in reminder says. No goal title: it can show on a lock screen.
create function private.check_in_push_payload()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'title', 'Still Lockd In?',
    'body', 'Your timer paused at 2 hours. Tap to keep going or end the session.',
    'url', '/dashboard',
    'tag', 'check-in'
  );
$$;

revoke all on function private.check_in_push_payload() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- settle_sessions: unchanged from 20261128120000_leaderboard_followups.sql, except that
-- it now pushes the check-in reminder to everyone whose session it paused.
-- ---------------------------------------------------------------------------

create or replace function private.settle_sessions(target_user_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  check_in interval := private.check_in_interval();
  paused_users uuid[];
  paused_user uuid;
begin
  with paused as (
    update public.sessions s
    set paused_at = s.running_since + check_in,
        duration_seconds = s.duration_seconds + extract(epoch from check_in)::integer,
        running_since = null
    from public.sessions prior
    where prior.id = s.id
      and s.running_since is not null
      and s.running_since + check_in <= now()
      and (target_user_id is null or s.user_id = target_user_id)
    returning s.id, s.user_id, s.goal_id, prior.running_since
  ),
  stretches as (
    insert into public.session_stretches (session_id, user_id, goal_id, started_at, ended_at)
    select id, user_id, goal_id, running_since, running_since + check_in from paused
  ),
  statuses as (
    update public.user_statuses st
    set state = 'off_the_clock', updated_at = now()
    from paused
    where st.user_id = paused.user_id and st.state <> 'off_the_clock'
  )
  select array_agg(distinct user_id) into paused_users from paused;

  foreach paused_user in array coalesce(paused_users, '{}') loop
    perform private.send_push(paused_user, private.check_in_push_payload());
  end loop;

  update public.sessions s
  set ended_at = s.paused_at, paused_at = null, end_reason = 'expired'
  from public.profiles p
  where p.id = s.user_id
    and s.paused_at is not null
    and (now() at time zone p.timezone)::date > (s.paused_at at time zone p.timezone)::date
    and (target_user_id is null or s.user_id = target_user_id);
end;
$$;
