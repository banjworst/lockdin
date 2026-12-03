-- Step 11: Friends goal visibility (PRD 4.3, 4.4, 5).
-- - A goal's visibility is now private, groups, or friends.
-- - friends: accepted connections see the goal and its sessions, in addition to the
--   groups it is shared to. A friend outside those groups never learns which groups
--   they are (goal_groups rows stay limited to group members).
-- - Group views (leaderboard, session history) treat friends goals like groups goals.
-- - send_connection_request(username) sends a friend request, or accepts theirs if
--   they already asked you. my_connections() lists friends and requests both ways.
--
-- Errors (see lib/friends/errors.ts):
--   LDNOU no user with that username (shared with groups)
--   LDSLF that's you    LDCON already friends    LDDUP request already sent

alter table public.goals drop constraint goals_visibility;
alter table public.goals
  add constraint goals_visibility check (visibility in ('private', 'groups', 'friends'));

comment on column public.goals.visibility is
  'private: owner only. groups: members of the groups in goal_groups. friends: those groups plus accepted connections.';

-- ---------------------------------------------------------------------------
-- Visibility. Sessions (can_see_session), stretches and goal_progress all build on
-- can_see_goal, so friends goals' sessions follow.
-- ---------------------------------------------------------------------------

create or replace function private.can_see_goal(target_goal_id uuid)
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
        or (g.group_id is not null and private.is_group_member(g.group_id))
        or (g.visibility = 'friends' and private.is_connected_with(g.user_id))
        or (
          g.visibility in ('groups', 'friends')
          and exists (
            select 1
            from public.goal_groups gg
            join public.groups grp on grp.id = gg.group_id and grp.goal_mode = 'individual'
            join public.group_members m on m.group_id = gg.group_id
            where gg.goal_id = g.id and m.user_id = (select auth.uid())
          )
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Group views: friends goals shared to a group show there like groups goals.
-- (Unchanged from 20261128120000_leaderboard_followups.sql and
-- 20261128140000_session_history.sql apart from the visibility test.)
-- ---------------------------------------------------------------------------

create or replace function public.group_leaderboard(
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
    where w.goal_mode = 'individual' and g.user_id is not null and g.visibility in ('groups', 'friends')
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

create or replace function public.group_session_history(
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
    where grp.goal_mode = 'individual' and g.user_id is not null and g.visibility in ('groups', 'friends')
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

-- ---------------------------------------------------------------------------
-- Friend requests. Accepting, declining, cancelling and unfriending use the
-- connections table directly (its policies already allow them).
-- ---------------------------------------------------------------------------

-- Sends a friend request to a username. If they already sent you one, this accepts it
-- instead. Returns the connection id.
create function public.send_connection_request(p_username text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := private.require_user();
  target_user_id uuid;
  existing public.connections%rowtype;
  connection_id uuid;
begin
  select id into target_user_id
  from public.profiles
  where username = lower(btrim(p_username));
  if target_user_id is null then
    raise exception 'No user with that username' using errcode = 'LDNOU';
  end if;
  if target_user_id = caller then
    raise exception 'You cannot add yourself' using errcode = 'LDSLF';
  end if;

  select * into existing
  from public.connections c
  where least(c.requester_id, c.addressee_id) = least(caller, target_user_id)
    and greatest(c.requester_id, c.addressee_id) = greatest(caller, target_user_id)
  for update;

  if found then
    if existing.status = 'accepted' then
      raise exception 'Already friends' using errcode = 'LDCON';
    elsif existing.requester_id = caller then
      raise exception 'Request already sent' using errcode = 'LDDUP';
    end if;
    update public.connections set status = 'accepted' where id = existing.id;
    return existing.id;
  end if;

  begin
    insert into public.connections (requester_id, addressee_id)
    values (caller, target_user_id)
    returning id into connection_id;
  exception when unique_violation then
    -- The other person sent a request at the same moment.
    raise exception 'Request already sent' using errcode = 'LDDUP';
  end;
  return connection_id;
end;
$$;

-- The caller's friends and requests, both ways. A request you sent shows only the
-- username you typed: their profile stays hidden until they accept.
create function public.my_connections()
returns table (
  connection_id uuid,
  user_id uuid,
  username text,
  display_name text,
  status text,
  direction text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    c.id,
    p.id,
    p.username,
    case when c.status = 'accepted' or c.addressee_id = (select auth.uid()) then p.display_name end,
    c.status,
    case when c.requester_id = (select auth.uid()) then 'outgoing' else 'incoming' end,
    c.created_at
  from public.connections c
  join public.profiles p
    on p.id = case when c.requester_id = (select auth.uid()) then c.addressee_id else c.requester_id end
  where (select auth.uid()) in (c.requester_id, c.addressee_id)
  order by c.created_at desc;
$$;

revoke all on function public.send_connection_request(text) from public, anon;
grant execute on function public.send_connection_request(text) to authenticated;
revoke all on function public.my_connections() from public, anon;
grant execute on function public.my_connections() to authenticated;
