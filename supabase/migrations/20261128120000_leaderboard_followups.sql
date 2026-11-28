-- Step 9: leaderboard follow-ups (PRD 4.3, 4.7; answers in docs/DECISIONS-PENDING.md).
--
-- 1. Sessions split at the Monday reset. A session stores only its total, so each running
--    stretch is now recorded with its own start and end (session_stretches). A week counts
--    the part of each stretch inside it, so time before Sunday midnight stays in the week
--    the session started in and time after goes to the new week.
-- 2. Running sessions count live. Leaderboards and weekly totals add the open running
--    stretch up to now (capped at the "Still Lockd In?" pause), and return where it
--    started and where it stops counting so the page can keep it ticking.
-- 3. Full week history: the leaderboard says how many weeks back the group goes.
--    The leaderboard now runs as its owner with an explicit membership check: as the
--    caller, row-level security ran on every stretch in the table (about half a
--    millisecond each). It only ever counts what any member may see: current members'
--    time on goals the group shows.
-- 4. A group's timezone is set at creation and can't be changed.
-- 5. A common goal's total drops a leaver's time: goal_progress runs as the caller again,
--    and row-level security already hides a former member's sessions.

-- ---------------------------------------------------------------------------
-- 1. Running stretches
-- ---------------------------------------------------------------------------

create table public.session_stretches (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  -- Copied from the session (which never changes them) so row-level security needs no join.
  user_id uuid not null references public.profiles (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz not null,

  constraint session_stretches_order check (ended_at >= started_at)
);

create index session_stretches_session_id_idx on public.session_stretches (session_id);
-- Weeks look stretches up by goal (leaderboards) or by person (your own totals), then by
-- when they ended. Row-level security is checked only on the rows these find.
create index session_stretches_goal_ended_idx on public.session_stretches (goal_id, ended_at);
create index session_stretches_user_ended_idx on public.session_stretches (user_id, ended_at);

comment on table public.session_stretches is
  'Finished running stretches of a session (start or resume until pause or end). The open stretch lives on sessions.running_since. Written only by settle_sessions and end_session.';

alter table public.session_stretches enable row level security;

create policy "Same people who can see the session can see its stretches"
  on public.session_stretches for select to authenticated
  using (private.can_see_session(user_id, goal_id));

revoke all on public.session_stretches from anon, authenticated;
grant select on public.session_stretches to authenticated;

-- Sessions logged before this migration kept only their totals. Each gets one stretch of
-- that length ending where its last stretch ended. Exact for sessions never paused; a
-- resumed session's earlier time is placed just before its last stretch.
insert into public.session_stretches (session_id, user_id, goal_id, started_at, ended_at)
select id, user_id, goal_id, last_end - make_interval(secs => duration_seconds), last_end
from (
  select s.*, coalesce(s.ended_at, s.paused_at, s.running_since) as last_end
  from public.sessions s
) s
where duration_seconds > 0;

-- Pauses sessions that ran a full check-in interval (recording that stretch), and ends
-- pauses left past the owner's local midnight. Same rules as before.
create or replace function private.settle_sessions(target_user_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  check_in interval := private.check_in_interval();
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

-- Ends the caller's open session, running or paused, recording the last running stretch.
create or replace function public.end_session()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  perform private.settle_sessions(uid);

  insert into public.session_stretches (session_id, user_id, goal_id, started_at, ended_at)
  select id, user_id, goal_id, running_since, now()
  from public.sessions
  where user_id = uid and running_since is not null;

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

-- Whole seconds of [from, to) inside [window_start, window_end). Matches end_session,
-- which rounds each stretch down to the second.
create function private.seconds_within(
  from_at timestamptz,
  to_at timestamptz,
  window_start timestamptz,
  window_end timestamptz
)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select greatest(
    0,
    floor(extract(epoch from least(to_at, window_end) - greatest(from_at, window_start)))
  )::bigint;
$$;

-- ---------------------------------------------------------------------------
-- 2 and 3. Leaderboard and weekly totals, split by stretch and counting live time
-- ---------------------------------------------------------------------------

drop function public.group_leaderboard(uuid, integer, uuid);
drop function public.my_weekly_totals(integer);
drop index public.sessions_ended_at_idx;

-- Every member of the group with their time in the week `p_weeks_ago` weeks back,
-- optionally for one goal. total_seconds is as of now and includes a running session.
-- running_from / running_until: the running part that counts toward this board, so the
-- page can add time as it passes (null when no one's session is counting). Members with
-- no time have a null rank; ties share a rank. weeks_of_history is how many weeks back
-- the group goes (0 in its first week).
--
-- Runs as its owner (row-level security off) and returns nothing unless the caller is a
-- current member. What it reads is limited to what members can already see: the group,
-- its members' profiles, goals the group shows, and current members' time on them.
create function public.group_leaderboard(
  p_group_id uuid,
  p_weeks_ago integer default 0,
  p_goal_id uuid default null
)
returns table (
  user_id uuid,
  username text,
  display_name text,
  total_seconds bigint,
  rank integer,
  running_from timestamptz,
  running_until timestamptz,
  week_first_day date,
  week_last_day date,
  weeks_of_history integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with week as (
    select
      grp.id as group_id,
      grp.goal_mode,
      b.*,
      ((date_trunc('week', now() at time zone grp.timezone)::date
        - date_trunc('week', grp.created_at at time zone grp.timezone)::date) / 7)::integer as history
    from public.groups grp
    cross join lateral private.week_bounds(grp.timezone, now(), p_weeks_ago) b
    where grp.id = p_group_id and private.is_group_member(grp.id)
  ),
  -- Goals whose time this board counts. Every later step joins week, which is empty for
  -- anyone who isn't a current member.
  board_goals as (
    select g.id, null::uuid as owner_id
    from week w
    join public.goals g on g.group_id = p_group_id
    where w.goal_mode = 'common'
    union all
    select g.id, g.user_id
    from week w
    join public.goal_groups gg on gg.group_id = p_group_id
    join public.goals g on g.id = gg.goal_id
    where w.goal_mode = 'individual' and g.user_id is not null and g.visibility = 'groups'
  ),
  filtered_goals as (
    select * from board_goals where p_goal_id is null or id = p_goal_id
  ),
  -- On a personal goal only its owner's time counts; on a common goal, everyone's (and
  -- totals below keeps only current members).
  finished as (
    select st.user_id, sum(private.seconds_within(st.started_at, st.ended_at, w.starts_at, w.ends_at)) as seconds
    from week w
    cross join filtered_goals bg
    cross join lateral (
      select x.user_id, x.started_at, x.ended_at
      from public.session_stretches x
      where x.goal_id = bg.id
        and x.ended_at > w.starts_at
        and x.started_at < w.ends_at
        and (bg.owner_id is null or x.user_id = bg.owner_id)
    ) st
    group by st.user_id
  ),
  running as (
    select
      s.user_id,
      greatest(s.running_since, w.starts_at) as from_at,
      least(s.running_since + private.check_in_interval(), w.ends_at) as until_at
    from week w
    cross join filtered_goals bg
    cross join lateral (
      select x.user_id, x.running_since
      from public.sessions x
      where x.goal_id = bg.id
        and x.running_since is not null
        and (bg.owner_id is null or x.user_id = bg.owner_id)
    ) s
    where s.running_since < w.ends_at
      and s.running_since + private.check_in_interval() > w.starts_at
  ),
  totals as (
    select
      m.user_id,
      coalesce(f.seconds, 0)
        + coalesce(private.seconds_within(r.from_at, least(now(), r.until_at), r.from_at, r.until_at), 0) as total,
      case when r.until_at > now() then r.from_at end as running_from,
      case when r.until_at > now() then r.until_at end as running_until
    from week w
    join public.group_members m on m.group_id = p_group_id
    left join finished f on f.user_id = m.user_id
    left join running r on r.user_id = m.user_id
  )
  select
    t.user_id,
    p.username,
    p.display_name,
    t.total::bigint,
    case when t.total > 0 then (rank() over (order by t.total desc))::integer end,
    t.running_from,
    t.running_until,
    w.first_day,
    w.last_day,
    w.history
  from week w
  cross join totals t
  join public.profiles p on p.id = t.user_id
  order by t.total desc, p.display_name, p.username;
$$;

-- The caller's own time in the week `p_weeks_ago` weeks back on their own clock, per goal,
-- including a running session (running_from / running_until as above). group_name is set
-- for a group's common goal. goal_title is null for a common goal of a group the caller
-- has since left.
create function public.my_weekly_totals(p_weeks_ago integer default 0)
returns table (
  goal_id uuid,
  goal_title text,
  group_name text,
  total_seconds bigint,
  running_from timestamptz,
  running_until timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  with week as (
    select p.id as user_id, b.*
    from public.profiles p
    cross join lateral private.week_bounds(p.timezone, now(), p_weeks_ago) b
    where p.id = (select auth.uid())
  ),
  -- Filtering on auth.uid() directly (not through week) lets these use the per-person
  -- indexes, so row-level security is checked only on the caller's own rows.
  finished as (
    select st.goal_id, sum(private.seconds_within(st.started_at, st.ended_at, w.starts_at, w.ends_at)) as seconds
    from week w
    join public.session_stretches st
      on st.user_id = (select auth.uid()) and st.ended_at > w.starts_at and st.started_at < w.ends_at
    group by st.goal_id
  ),
  running as (
    select
      s.goal_id,
      greatest(s.running_since, w.starts_at) as from_at,
      least(s.running_since + private.check_in_interval(), w.ends_at) as until_at
    from week w
    join public.sessions s
      on s.user_id = (select auth.uid()) and s.ended_at is null and s.running_since is not null
    where s.running_since < w.ends_at
      and s.running_since + private.check_in_interval() > w.starts_at
  ),
  totals as materialized (
    select
      coalesce(f.goal_id, r.goal_id) as goal_id,
      coalesce(f.seconds, 0)
        + coalesce(private.seconds_within(r.from_at, least(now(), r.until_at), r.from_at, r.until_at), 0) as total,
      case when r.until_at > now() then r.from_at end as running_from,
      case when r.until_at > now() then r.until_at end as running_until
    from finished f
    full join running r on r.goal_id = f.goal_id
  )
  -- Look each goal up by id. totals is materialized so goal_id reaches the lookups as a
  -- plain column: Postgres treats a coalesce() as possibly leaky and would check
  -- row-level security on every goal before matching ids.
  select
    t.goal_id,
    (select x.title from public.goals x where x.id = t.goal_id) as goal_title,
    (select grp.name from public.goals x join public.groups grp on grp.id = x.group_id where x.id = t.goal_id),
    t.total::bigint,
    t.running_from,
    t.running_until
  from totals t
  where t.total > 0 or t.running_from is not null
  order by t.total desc, goal_title;
$$;

revoke all on function private.seconds_within(timestamptz, timestamptz, timestamptz, timestamptz) from public, anon;
grant execute on function private.seconds_within(timestamptz, timestamptz, timestamptz, timestamptz) to authenticated;
-- The leaderboard reads the check-in length; it is a constant.
grant execute on function private.check_in_interval() to authenticated;

revoke all on function
  public.group_leaderboard(uuid, integer, uuid),
  public.my_weekly_totals(integer)
from public, anon;
grant execute on function
  public.group_leaderboard(uuid, integer, uuid),
  public.my_weekly_totals(integer)
to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Group timezone is fixed at creation
-- ---------------------------------------------------------------------------

revoke update (timezone) on public.groups from authenticated;

create function public.groups_keep_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.timezone is distinct from old.timezone then
    raise exception 'A group''s timezone can''t be changed after it is created' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.groups_keep_timezone() from public, anon, authenticated;

create trigger groups_keep_timezone
  before update of timezone on public.groups
  for each row execute function public.groups_keep_timezone();

-- ---------------------------------------------------------------------------
-- 5. goal_progress runs as the caller: a common goal's total counts only sessions the
--    caller can see, which leaves out people who have left the group.
-- ---------------------------------------------------------------------------

drop view public.goal_progress;

create view public.goal_progress with (security_invoker = true) as
  select goal_id, sum(duration_seconds)::bigint as logged_seconds
  from public.sessions
  where ended_at is not null
  group by goal_id;

comment on view public.goal_progress is
  'Time logged per goal from finished sessions the caller can see. A common goal leaves out people who have left its group.';

revoke all on public.goal_progress from anon, authenticated;
grant select on public.goal_progress to authenticated;
