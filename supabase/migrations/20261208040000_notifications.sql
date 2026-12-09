-- Phase 2 step 6: notifications (PRD 4.9 "Notification when a friend goes live, with an
-- option to join in"), plus cheers and a streak reminder. All go through private.send_push
-- (*_account_and_push.sql), which does nothing for people without notifications on.
--
-- - Friend went live: when someone becomes Locked In, their group mates and friends get
--   "Ben is Locked In". Same tag each time, so a newer one replaces the last instead of
--   stacking. At most once an hour per person going live, per recipient. Never the goal
--   (it can show on a lock screen), the same as the "Locked in now" list.
-- - Cheers: the session's owner hears about cheers, at most once per session per 10 minutes.
-- - Streak reminder: around 8 PM local time, if a streak is going and today has no time yet.
--
-- Each person controls them in notification_settings (defaults: all on, quiet 22:00-08:00
-- on their own clock) and can mute live alerts from particular people. The 2-hour check-in
-- push isn't affected: it's about your own running timer.

-- ---------------------------------------------------------------------------
-- Settings and mutes (owner only)
-- ---------------------------------------------------------------------------

create table public.notification_settings (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  friend_live boolean not null default true,
  cheers boolean not null default true,
  streak_reminder boolean not null default true,
  -- Quiet hours on the person's own clock, [start, end). Equal means no quiet hours.
  quiet_start smallint not null default 22,
  quiet_end smallint not null default 8,
  updated_at timestamptz not null default now(),

  constraint notification_settings_quiet_range check (quiet_start between 0 and 23 and quiet_end between 0 and 23)
);

comment on table public.notification_settings is
  'Which notifications a person gets, and their quiet hours. No row means the defaults.';

alter table public.notification_settings enable row level security;

create policy "Users can read their own notification settings"
  on public.notification_settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users can create their own notification settings"
  on public.notification_settings for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users can change their own notification settings"
  on public.notification_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on table public.notification_settings from anon, authenticated;
grant select, insert, update on table public.notification_settings to authenticated;

create table public.notification_mutes (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  muted_user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (user_id, muted_user_id),
  constraint notification_mutes_not_self check (user_id <> muted_user_id)
);

comment on table public.notification_mutes is
  'People whose "is Locked In" alerts a person turned off. Only the owner sees theirs.';

alter table public.notification_mutes enable row level security;

create policy "Users can read their own mutes"
  on public.notification_mutes for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users can mute people they can see"
  on public.notification_mutes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (private.shares_group_with(muted_user_id) or private.is_connected_with(muted_user_id))
  );
create policy "Users can unmute"
  on public.notification_mutes for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.notification_mutes from anon, authenticated;
grant select, insert, delete on table public.notification_mutes to authenticated;

-- What was sent, for throttling. Not reachable through the API.
create table private.push_log (
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  -- Who or what it was about: the person who went live, or the session cheered.
  about_id uuid,
  sent_at timestamptz not null default now()
);

create index push_log_lookup_idx on private.push_log (user_id, kind, about_id, sent_at desc);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- Whether `target` wants notifications of `kind` right now: the setting is on and it isn't
-- their quiet hours. kind: friend_live, cheers, streak_reminder.
create function private.wants_push(target uuid, kind text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  settings public.notification_settings;
  tz text;
  local_hour integer;
  enabled boolean;
begin
  if not exists (select 1 from public.push_subscriptions where user_id = target) then
    return false;
  end if;
  select * into settings from public.notification_settings where user_id = target;
  enabled := case kind
    when 'friend_live' then coalesce(settings.friend_live, true)
    when 'cheers' then coalesce(settings.cheers, true)
    when 'streak_reminder' then coalesce(settings.streak_reminder, true)
    else false
  end;
  if not enabled then
    return false;
  end if;
  select timezone into tz from public.profiles where id = target;
  local_hour := extract(hour from now() at time zone coalesce(tz, 'UTC'))::integer;
  return not private.is_quiet_hour(local_hour, coalesce(settings.quiet_start, 22), coalesce(settings.quiet_end, 8));
end;
$$;

-- Quiet hours run from start up to (not including) end, and may wrap past midnight.
create function private.is_quiet_hour(local_hour integer, quiet_start integer, quiet_end integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when quiet_start = quiet_end then false
    when quiet_start < quiet_end then local_hour >= quiet_start and local_hour < quiet_end
    else local_hour >= quiet_start or local_hour < quiet_end
  end;
$$;

-- True if `target` was sent `kind` about `about` within `recent`.
create function private.sent_recently(target uuid, kind text, about uuid, recent interval)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.push_log l
    where l.user_id = target and l.kind = sent_recently.kind
      and l.about_id is not distinct from about and l.sent_at > now() - recent
  );
$$;

-- Everyone who can see `person`'s live status: group mates and accepted friends.
create function private.status_audience(person uuid)
returns table (user_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select m2.user_id
  from public.group_members m1
  join public.group_members m2 on m2.group_id = m1.group_id and m2.user_id <> person
  where m1.user_id = person
  union
  select case when c.requester_id = person then c.addressee_id else c.requester_id end
  from public.connections c
  where c.status = 'accepted' and person in (c.requester_id, c.addressee_id);
$$;

revoke all on function
  private.wants_push(uuid, text),
  private.is_quiet_hour(integer, integer, integer),
  private.sent_recently(uuid, text, uuid, interval),
  private.status_audience(uuid)
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Friend went live
-- ---------------------------------------------------------------------------

create function private.notify_went_live()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  person public.profiles;
  recipient uuid;
  others integer;
begin
  if new.state <> 'locked_in' or (tg_op = 'UPDATE' and old.state = 'locked_in') then
    return null;
  end if;
  select * into person from public.profiles where id = new.user_id;

  -- A notification problem must never stop someone starting a session.
  begin
  for recipient in select a.user_id from private.status_audience(new.user_id) a loop
    continue when not private.wants_push(recipient, 'friend_live');
    continue when private.is_blocked_between(recipient, new.user_id);
    continue when exists (
      select 1 from public.notification_mutes where user_id = recipient and muted_user_id = new.user_id
    );
    -- Already working: no need to nudge them.
    continue when exists (
      select 1 from public.user_statuses where user_id = recipient and state = 'locked_in'
    );
    continue when private.sent_recently(recipient, 'friend_live', new.user_id, interval '1 hour');

    -- Others the recipient can see who are Locked In too.
    select count(*) into others
    from private.status_audience(recipient) a
    join public.user_statuses s on s.user_id = a.user_id and s.state = 'locked_in'
    where a.user_id <> new.user_id;

    perform private.send_push(recipient, jsonb_build_object(
      'title', person.display_name || ' is Locked In',
      'body', case
        when others = 0 then 'Join in: start a session of your own.'
        when others = 1 then '1 other is Locked In too. Join in: start a session of your own.'
        else others || ' others are Locked In too. Join in: start a session of your own.'
      end,
      'url', '/dashboard?join=' || person.username,
      'tag', 'friend-live'
    ));
    insert into private.push_log (user_id, kind, about_id) values (recipient, 'friend_live', new.user_id);
  end loop;
  exception when others then
    raise warning 'notify_went_live failed: %', sqlerrm;
  end;
  return null;
end;
$$;

revoke all on function private.notify_went_live() from public, anon, authenticated;

create trigger user_statuses_notify_went_live
  after insert or update of state on public.user_statuses
  for each row execute function private.notify_went_live();

-- ---------------------------------------------------------------------------
-- Cheers
-- ---------------------------------------------------------------------------

create function private.notify_cheer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid;
  cheerer text;
  people integer;
begin
  -- A notification problem must never stop a cheer.
  begin
  select s.user_id into owner_id from public.sessions s where s.id = new.session_id;
  if owner_id is null
     or not private.wants_push(owner_id, 'cheers')
     or private.sent_recently(owner_id, 'cheer', new.session_id, interval '10 minutes') then
    return null;
  end if;
  select display_name into cheerer from public.profiles where id = new.user_id;
  select count(distinct user_id) into people from public.reactions where session_id = new.session_id;

  perform private.send_push(owner_id, jsonb_build_object(
    'title', case when people > 1 then cheerer || ' and ' || (people - 1) || ' more cheered you on' else cheerer || ' cheered you on' end,
    'body', 'See the cheers on your session.',
    'url', '/sessions/' || new.session_id,
    'tag', 'cheers-' || new.session_id
  ));
  insert into private.push_log (user_id, kind, about_id) values (owner_id, 'cheer', new.session_id);
  exception when others then
    raise warning 'notify_cheer failed: %', sqlerrm;
  end;
  return null;
end;
$$;

revoke all on function private.notify_cheer() from public, anon, authenticated;

create trigger reactions_notify_cheer
  after insert on public.reactions
  for each row execute function private.notify_cheer();

-- ---------------------------------------------------------------------------
-- Streak reminder
-- ---------------------------------------------------------------------------

-- Whether `target` has a streak going that today (their calendar) hasn't extended yet, and
-- they aren't Resting today. Same rule as lib/progress/streak.ts.
create function private.streak_at_risk(target uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tz text;
  today date;
  d date;
begin
  select timezone into tz from public.profiles where id = target;
  today := (now() at time zone tz)::date;
  if private.worked_on(target, tz, today) or private.rested_on(target, tz, today) then
    return false;
  end if;
  d := today - 1;
  for i in 1..366 loop
    if private.worked_on(target, tz, d) then
      return true;
    end if;
    if not private.rested_on(target, tz, d) then
      return false;
    end if;
    d := d - 1;
  end loop;
  return false;
end;
$$;

create function private.worked_on(target uuid, tz text, day date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.session_stretches st
    join public.sessions s on s.id = st.session_id and s.ended_at is not null
    where st.user_id = target
      and st.ended_at >= (day::timestamp at time zone tz)
      and st.started_at < ((day + 1)::timestamp at time zone tz)
  );
$$;

create function private.rested_on(target uuid, tz text, day date)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.resting_periods r
    where r.user_id = target
      and coalesce(r.ended_at, now()) >= (day::timestamp at time zone tz)
      and r.started_at < ((day + 1)::timestamp at time zone tz)
  );
$$;

-- Run every 15 minutes: reminds people in their 8 PM hour, once a day.
create function private.send_streak_reminders()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target record;
begin
  for target in
    select p.id, p.timezone
    from public.profiles p
    where exists (select 1 from public.push_subscriptions ps where ps.user_id = p.id)
      and extract(hour from now() at time zone p.timezone) = 20
  loop
    -- One person's problem doesn't stop the others' reminders.
    begin
    continue when not private.wants_push(target.id, 'streak_reminder');
    continue when exists (
      select 1 from private.push_log l
      where l.user_id = target.id and l.kind = 'streak_reminder'
        and (l.sent_at at time zone target.timezone)::date = (now() at time zone target.timezone)::date
    );
    continue when not private.streak_at_risk(target.id);
    perform private.send_push(target.id, jsonb_build_object(
      'title', 'Keep your streak going',
      'body', 'No time logged today yet. Your streak ends at midnight.',
      'url', '/dashboard',
      'tag', 'streak-reminder'
    ));
    insert into private.push_log (user_id, kind) values (target.id, 'streak_reminder');
    exception when others then
      raise warning 'streak reminder for % failed: %', target.id, sqlerrm;
    end;
  end loop;
end;
$$;

revoke all on function
  private.streak_at_risk(uuid),
  private.worked_on(uuid, text, date),
  private.rested_on(uuid, text, date),
  private.send_streak_reminders()
from public, anon, authenticated;

select cron.schedule('lockdin-streak-reminders', '*/15 * * * *', $$select private.send_streak_reminders()$$);

-- Old throttle records are only needed for a day.
select cron.schedule('lockdin-prune-push-log', '17 3 * * *', $$delete from private.push_log where sent_at < now() - interval '2 days'$$);
