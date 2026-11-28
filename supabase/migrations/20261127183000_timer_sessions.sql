-- Step 6: the timer.
-- - Pick a goal, press Start; the same button ends the session. Time counts toward the
--   user's account and that goal.
-- - Time comes from server timestamps only, never a client-side counter. A session's
--   duration is the sum of its running stretches, each measured from its own
--   start and end timestamps.
-- - "Still Lockd In?": after 2 hours of running without a check-in, the session pauses
--   itself at the 2-hour mark. Yes resumes it (the paused gap never counts); No ends it.
--   A pause left unanswered ends the session after the owner's local midnight, keeping
--   the time logged before the pause.
-- - Live status: Locked In (session running), Off the Clock (no session, or paused),
--   Resting (set by the user). Group mates and connections see it in real time.
-- - Sessions are written only through the functions below; logged time cannot be edited.
--
-- Errors (see lib/timer/errors.ts):
--   LDACT a session is already in progress   LDGOL you can't log time to that goal

create extension if not exists pg_cron;

create function private.check_in_interval()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '2 hours' $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  started_at timestamptz not null default now(),
  -- Exactly one is set: running since (last start or resume), paused at, or ended at.
  running_since timestamptz,
  paused_at timestamptz,
  ended_at timestamptz,
  -- Seconds from finished running stretches; final once the session ends.
  duration_seconds integer not null default 0,
  end_reason text,

  constraint sessions_one_state check (num_nonnulls(running_since, paused_at, ended_at) = 1),
  constraint sessions_end_reason check (
    (ended_at is null and end_reason is null)
    or (ended_at is not null and end_reason in ('stopped', 'expired'))
  ),
  constraint sessions_duration_nonnegative check (duration_seconds >= 0)
);

create unique index sessions_one_open_per_user on public.sessions (user_id) where ended_at is null;
create index sessions_goal_id_idx on public.sessions (goal_id);
create index sessions_user_started_idx on public.sessions (user_id, started_at);
create index sessions_running_since_idx on public.sessions (running_since) where running_since is not null;
create index sessions_paused_at_idx on public.sessions (paused_at) where paused_at is not null;

comment on table public.sessions is
  'Timed work toward a goal. Written only by start_session, resume_session, end_session, and the settle job.';
comment on column public.sessions.end_reason is
  'stopped: the user ended it. expired: a "Still Lockd In?" pause went unanswered past midnight.';

-- No row means Off the Clock.
create table public.user_statuses (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  state text not null default 'off_the_clock',
  updated_at timestamptz not null default now(),

  constraint user_statuses_state check (state in ('locked_in', 'off_the_clock', 'resting'))
);

comment on table public.user_statuses is 'Live status shown to group mates: Locked In, Off the Clock, Resting.';

-- Hours per goal from finished sessions. security_invoker: each viewer only sums the
-- sessions they are allowed to see.
create view public.goal_progress with (security_invoker = true) as
  select goal_id, sum(duration_seconds)::bigint as logged_seconds
  from public.sessions
  where ended_at is not null
  group by goal_id;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------

-- Sets a user's status, skipping no-op writes so Realtime only sends real changes.
create function private.set_status(target_user_id uuid, new_state text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.user_statuses (user_id, state, updated_at)
  values (target_user_id, new_state, now())
  on conflict (user_id) do update
    set state = excluded.state, updated_at = excluded.updated_at
    where public.user_statuses.state is distinct from excluded.state;
$$;

-- A goal can take new time if it is the caller's own, or the common goal of a group
-- they are in while that group is in common mode.
create function private.can_log_to_goal(target_goal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.goals g
    where g.id = target_goal_id
      and (
        g.user_id = (select auth.uid())
        or exists (
          select 1
          from public.groups grp
          join public.group_members m on m.group_id = grp.id
          where grp.id = g.group_id and grp.goal_mode = 'common' and m.user_id = (select auth.uid())
        )
      )
  );
$$;

-- Applies the check-in rules up to now: pauses sessions that ran a full check-in
-- interval, and ends pauses left past the owner's local midnight. For one user, or
-- everyone (the once-a-minute job).
create function private.settle_sessions(target_user_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  check_in interval := private.check_in_interval();
begin
  with paused as (
    update public.sessions
    set paused_at = running_since + check_in,
        duration_seconds = duration_seconds + extract(epoch from check_in)::integer,
        running_since = null
    where running_since is not null
      and running_since + check_in <= now()
      and (target_user_id is null or user_id = target_user_id)
    returning user_id
  )
  update public.user_statuses st
  set state = 'off_the_clock', updated_at = now()
  from paused
  where st.user_id = paused.user_id and st.state <> 'off_the_clock';

  update public.sessions s
  set ended_at = s.paused_at, paused_at = null, end_reason = 'expired'
  from public.profiles p
  where p.id = s.user_id
    and s.paused_at is not null
    and (now() at time zone p.timezone)::date > (s.paused_at at time zone p.timezone)::date
    and (target_user_id is null or s.user_id = target_user_id);
end;
$$;

create function private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  return uid;
end;
$$;

-- ---------------------------------------------------------------------------
-- Functions the app calls
-- ---------------------------------------------------------------------------

-- Starts a session on a goal. Returns the session id.
create function public.start_session(p_goal_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  new_id uuid;
begin
  perform private.settle_sessions(uid);
  if not private.can_log_to_goal(p_goal_id) then
    raise exception 'You can''t log time to that goal' using errcode = 'LDGOL';
  end if;

  begin
    insert into public.sessions (user_id, goal_id, started_at, running_since)
    values (uid, p_goal_id, now(), now())
    returning id into new_id;
  exception when unique_violation then
    raise exception 'A session is already in progress' using errcode = 'LDACT';
  end;

  perform private.set_status(uid, 'locked_in');
  return new_id;
end;
$$;

-- Ends the caller's open session, running or paused. Harmless when none is open.
create function public.end_session()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  perform private.settle_sessions(uid);
  update public.sessions
  set duration_seconds = duration_seconds
        + coalesce(floor(extract(epoch from now() - running_since))::integer, 0),
      ended_at = coalesce(paused_at, now()),
      running_since = null,
      paused_at = null,
      end_reason = 'stopped'
  where user_id = uid and ended_at is null;

  update public.user_statuses set state = 'off_the_clock', updated_at = now()
  where user_id = uid and state = 'locked_in';
end;
$$;

-- "Yes, still Lockd In": resumes a paused session. False if there was none to resume.
create function public.resume_session()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  perform private.settle_sessions(uid);
  update public.sessions
  set running_since = now(), paused_at = null
  where user_id = uid and paused_at is not null;
  if not found then
    return false;
  end if;
  perform private.set_status(uid, 'locked_in');
  return true;
end;
$$;

-- Applies the check-in rules to the caller's session before the app reads it.
create function public.sync_my_timer()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.settle_sessions(private.require_user());
end;
$$;

-- Turns Resting on or off. Not allowed while a session is open.
create function public.set_resting(p_is_resting boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  perform private.settle_sessions(uid);
  if p_is_resting then
    if exists (select 1 from public.sessions where user_id = uid and ended_at is null) then
      raise exception 'End your session first' using errcode = 'LDACT';
    end if;
    perform private.set_status(uid, 'resting');
  else
    update public.user_statuses set state = 'off_the_clock', updated_at = now()
    where user_id = uid and state = 'resting';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Deleting a goal deletes its sessions; a running one must not leave its owner Locked In.
-- Update only (never insert): during account deletion the status row may already be gone.
create function public.sessions_after_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.running_since is not null then
    update public.user_statuses set state = 'off_the_clock', updated_at = now()
    where user_id = old.user_id and state = 'locked_in';
  end if;
  return null;
end;
$$;

create trigger sessions_after_delete
  after delete on public.sessions
  for each row execute function public.sessions_after_delete();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.sessions enable row level security;
alter table public.user_statuses enable row level security;

create policy "Owners and people who can see the goal can see sessions"
  on public.sessions for select to authenticated
  using (user_id = (select auth.uid()) or private.can_see_goal(goal_id));

create policy "Group mates and connections can see live status"
  on public.user_statuses for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.shares_group_with(user_id)
    or private.can_see_via_connection(user_id)
  );

revoke all on public.sessions, public.user_statuses, public.goal_progress from anon, authenticated;
grant select on public.sessions, public.user_statuses, public.goal_progress to authenticated;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------

revoke all on function
  private.check_in_interval(),
  private.set_status(uuid, text),
  private.can_log_to_goal(uuid),
  private.settle_sessions(uuid),
  private.require_user()
from public, anon, authenticated;

revoke execute on function public.sessions_after_delete() from public, anon, authenticated;

revoke all on function
  public.start_session(uuid),
  public.end_session(),
  public.resume_session(),
  public.sync_my_timer(),
  public.set_resting(boolean)
from public, anon;
grant execute on function
  public.start_session(uuid),
  public.end_session(),
  public.resume_session(),
  public.sync_my_timer(),
  public.set_resting(boolean)
to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime and the settle job
-- ---------------------------------------------------------------------------

alter publication supabase_realtime add table public.user_statuses;

select cron.schedule('lockdin-settle-sessions', '* * * * *', $$select private.settle_sessions()$$);
