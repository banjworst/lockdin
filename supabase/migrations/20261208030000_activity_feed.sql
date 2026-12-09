-- Phase 2 step 5: activity feed (PRD 4.2 "each group has its own ... activity feed", 4.9).
--
-- activity_feed() lists finished sessions, newest first by when they ended:
--   - for a group (p_group_id): the sessions its history shows (group_session_history):
--     its common goal in common mode, or members' goals shared to it in individual mode,
--     from current members only;
--   - with no group: your own sessions plus every session you can see from people you
--     share a group with or are friends with (the same rule as session history).
-- Each row carries the session's proof photo path only if you may see the photo, and
-- people you blocked are left out. Runs as its owner with these checks spelled out, so
-- it reads sessions by person through indexes instead of filtering the whole table.

create index if not exists sessions_user_ended_idx on public.sessions (user_id, ended_at desc, id desc)
  where ended_at is not null;

create function public.activity_feed(
  p_group_id uuid default null,
  p_before_ended_at timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 20
)
returns table (
  session_id uuid,
  user_id uuid,
  display_name text,
  username text,
  goal_id uuid,
  goal_title text,
  -- Set when the goal is a group's common goal.
  group_name text,
  started_at timestamptz,
  ended_at timestamptz,
  duration_seconds integer,
  photo_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (select (select auth.uid()) as id),
  grp as (
    select g.id, g.goal_mode
    from public.groups g
    where p_group_id is not null and g.id = p_group_id and private.is_group_member(g.id)
  ),
  -- A group's feed: the goals it shows, as on its leaderboard and history.
  group_goals as (
    select g.id, null::uuid as owner_id
    from grp join public.goals g on g.group_id = grp.id
    where grp.goal_mode = 'common'
    union all
    select g.id, g.user_id
    from grp
    join public.goal_groups gg on gg.group_id = grp.id
    join public.goals g on g.id = gg.goal_id
    where grp.goal_mode = 'individual' and g.user_id is not null and g.visibility in ('groups', 'friends')
  ),
  group_sessions as (
    select s.*
    from group_goals gg
    join public.sessions s on s.goal_id = gg.id and s.ended_at is not null
    join public.group_members m on m.group_id = p_group_id and m.user_id = s.user_id
    where gg.owner_id is null or s.user_id = gg.owner_id
  ),
  -- Your feed: you, your group mates, and your friends.
  people as (
    select me.id as user_id from me where p_group_id is null
    union
    select m2.user_id
    from me
    join public.group_members m1 on m1.user_id = me.id
    join public.group_members m2 on m2.group_id = m1.group_id
    where p_group_id is null
    union
    select case when c.requester_id = me.id then c.addressee_id else c.requester_id end
    from me
    join public.connections c on c.status = 'accepted' and me.id in (c.requester_id, c.addressee_id)
    where p_group_id is null
  ),
  my_sessions as (
    select s.*
    from people
    join public.sessions s on s.user_id = people.user_id and s.ended_at is not null
    where private.can_see_session(s.user_id, s.goal_id)
  ),
  picked as (
    select * from group_sessions
    union all
    select * from my_sessions
  )
  select s.id, s.user_id, p.display_name, p.username, s.goal_id, g.title, cg.name,
         s.started_at, s.ended_at, s.duration_seconds,
         case when s.photo_path is not null and private.can_see_proof(s.user_id, s.goal_id) then s.photo_path end
  from picked s
  join public.profiles p on p.id = s.user_id
  join public.goals g on g.id = s.goal_id
  left join public.groups cg on cg.id = g.group_id
  where not private.has_blocked(s.user_id)
    and (
      p_before_ended_at is null
      or (s.ended_at, s.id) < (p_before_ended_at, coalesce(p_before_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
    )
  order by s.ended_at desc, s.id desc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

revoke all on function public.activity_feed(uuid, timestamptz, uuid, integer) from public, anon;
grant execute on function public.activity_feed(uuid, timestamptz, uuid, integer) to authenticated;
