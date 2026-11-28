-- Step 10: session history (PRD 4.4).
-- - Each user sees all of their own sessions (a plain query on sessions; row-level
--   security already allows it).
-- - Group mates see a member's finished sessions, all time, on the goals the group shows:
--   its common goal in common mode, or members' goals shared to it in individual mode.
--   That is the same set of goals as the group's leaderboard.
-- - A session's detail page reads the session and its stretches directly; row-level
--   security decides who can open it.
--
-- group_session_history runs as its owner with an explicit membership check, like
-- group_leaderboard: as the caller, row-level security would run on every session in
-- the table. It only returns what members can already see.

-- Newest first, by start time; ties broken by id so pages never skip or repeat.
create index sessions_goal_started_idx on public.sessions (goal_id, started_at desc, id desc)
  where ended_at is not null;

-- One page (p_limit rows) of the group's finished sessions, newest first. Pass the last
-- row's started_at and id as p_before_* for the next page. Empty for non-members.
create function public.group_session_history(
  p_group_id uuid,
  p_before_started_at timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 30
)
returns table (
  session_id uuid,
  user_id uuid,
  display_name text,
  username text,
  goal_id uuid,
  goal_title text,
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer,
  end_reason text
)
language sql
stable
security definer
set search_path = ''
as $$
  with grp as (
    select g.id, g.goal_mode
    from public.groups g
    where g.id = p_group_id and private.is_group_member(g.id)
  ),
  -- Goals the group shows, as on its leaderboard. owner_id is null for the common goal.
  board_goals as (
    select g.id, g.title, null::uuid as owner_id
    from grp
    join public.goals g on g.group_id = p_group_id
    where grp.goal_mode = 'common'
    union all
    select g.id, g.title, g.user_id
    from grp
    join public.goal_groups gg on gg.group_id = p_group_id
    join public.goals g on g.id = gg.goal_id
    where grp.goal_mode = 'individual' and g.user_id is not null and g.visibility = 'groups'
  )
  select s.id, s.user_id, p.display_name, p.username, bg.id, bg.title,
         s.started_at, s.ended_at, s.duration_seconds, s.end_reason
  from board_goals bg
  join public.sessions s on s.goal_id = bg.id and s.ended_at is not null
  -- Current members only: someone who left drops out of the group's history.
  join public.group_members m on m.group_id = p_group_id and m.user_id = s.user_id
  join public.profiles p on p.id = s.user_id
  where (bg.owner_id is null or s.user_id = bg.owner_id)
    and (
      p_before_started_at is null
      or (s.started_at, s.id) < (p_before_started_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    )
  order by s.started_at desc, s.id desc
  limit least(greatest(coalesce(p_limit, 30), 1), 100);
$$;

revoke all on function public.group_session_history(uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.group_session_history(uuid, timestamptz, uuid, integer) to authenticated;
