-- Step 7: weekly totals and the group leaderboard.
-- - Weeks run Monday 00:00 to the next Monday 00:00. Group leaderboards use the group's
--   timezone; a user's own weekly totals use theirs. Times stay in UTC; only the week's
--   edges are worked out on a local clock.
-- - A session counts toward the week its end falls in (it is logged when it ends).
--   Only finished sessions count; a running session joins the week when it ends.
-- - A group's leaderboard counts only time on the goals that group shows: its common
--   goal in common mode, or members' goals shared to it in individual mode. Private
--   goals, and goals shared only to other groups, never count.
-- - Both functions run as the caller (security invoker), so row-level security on
--   sessions, goals, and profiles still decides what can be read.
-- - Totals are computed on read; there is no weekly_summaries table yet.

-- The start and end (UTC) of the Monday-to-Sunday week containing `at` on the given
-- timezone's clock, moved back `weeks_ago` weeks, plus the local dates of its Monday and
-- Sunday. Week edges are computed on the local wall clock, so DST weeks are 167 or 169 hours.
create function private.week_bounds(tz text, at timestamptz, weeks_ago integer default 0)
returns table (starts_at timestamptz, ends_at timestamptz, first_day date, last_day date)
language sql
stable
set search_path = ''
as $$
  select
    local_start at time zone tz,
    (local_start + interval '1 week') at time zone tz,
    local_start::date,
    (local_start + interval '6 days')::date
  from (
    select date_trunc('week', at at time zone tz) - make_interval(weeks => greatest(weeks_ago, 0)) as local_start
  ) as week;
$$;

-- Finding a week's sessions by when they ended.
create index sessions_ended_at_idx on public.sessions (ended_at) where ended_at is not null;

-- ---------------------------------------------------------------------------
-- group_leaderboard: every member of the group with their time this week (or
-- `p_weeks_ago` weeks back), optionally for one goal. Members with no time are
-- included with a null rank. Ties share a rank. Empty for non-members.
-- ---------------------------------------------------------------------------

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
  week_first_day date,
  week_last_day date
)
language sql
stable
security invoker
set search_path = ''
as $$
  with week as (
    select grp.id as group_id, grp.goal_mode, b.*
    from public.groups grp
    cross join lateral private.week_bounds(grp.timezone, now(), p_weeks_ago) b
    where grp.id = p_group_id
  ),
  counted as (
    select s.user_id, sum(s.duration_seconds)::bigint as total
    from week w
    join public.sessions s on s.ended_at >= w.starts_at and s.ended_at < w.ends_at
    join public.goals g on g.id = s.goal_id
    where (p_goal_id is null or s.goal_id = p_goal_id)
      and (
        (w.goal_mode = 'common' and g.group_id = w.group_id)
        or (
          w.goal_mode = 'individual'
          and g.user_id = s.user_id
          and g.visibility = 'groups'
          and exists (select 1 from public.goal_groups gg where gg.goal_id = g.id and gg.group_id = w.group_id)
        )
      )
    group by s.user_id
  ),
  ranked as (
    select
      m.user_id,
      p.username,
      p.display_name,
      coalesce(c.total, 0) as total_seconds,
      rank() over (order by coalesce(c.total, 0) desc)::integer as position,
      w.first_day,
      w.last_day
    from week w
    join public.group_members m on m.group_id = w.group_id
    join public.profiles p on p.id = m.user_id
    left join counted c on c.user_id = m.user_id
  )
  select
    user_id,
    username,
    display_name,
    total_seconds,
    case when total_seconds > 0 then position end,
    first_day,
    last_day
  from ranked
  order by total_seconds desc, display_name, username;
$$;

-- ---------------------------------------------------------------------------
-- my_weekly_totals: the caller's own time this week (or `p_weeks_ago` weeks back) on
-- their own clock, per goal. group_name is set for a group's common goal. goal_title is
-- null for a common goal of a group the caller has since left.
-- ---------------------------------------------------------------------------

create function public.my_weekly_totals(p_weeks_ago integer default 0)
returns table (goal_id uuid, goal_title text, group_name text, total_seconds bigint)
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
  )
  select s.goal_id, g.title, grp.name, sum(s.duration_seconds)::bigint
  from week w
  join public.sessions s
    on s.user_id = w.user_id and s.ended_at >= w.starts_at and s.ended_at < w.ends_at
  left join public.goals g on g.id = s.goal_id
  left join public.groups grp on grp.id = g.group_id
  group by s.goal_id, g.title, grp.name
  order by sum(s.duration_seconds) desc, g.title;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------

revoke all on function private.week_bounds(text, timestamptz, integer) from public, anon;
grant execute on function private.week_bounds(text, timestamptz, integer) to authenticated;

revoke all on function
  public.group_leaderboard(uuid, integer, uuid),
  public.my_weekly_totals(integer)
from public, anon;
grant execute on function
  public.group_leaderboard(uuid, integer, uuid),
  public.my_weekly_totals(integer)
to authenticated;
