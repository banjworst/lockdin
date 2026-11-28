-- Step 8: privacy pass. Nothing about a person is visible until two users share a group
-- or have an accepted connection (PRD 5). Closes three gaps found while auditing every
-- table (see supabase/tests/privacy.test.sql):
--
-- 1. A group's creator who left could still read the group: the read policy let the
--    owner in so the creator can read back a group they just created.
-- 2. After someone left a group, the remaining members could still see that person's
--    sessions on the group's common goal.
-- 3. A pending connection request showed the requester's live status to the person
--    asked. Live status is for group mates and accepted connections only (PRD 4.4).
--    (Seeing the requester's profile stays: you need to know who is asking.)

-- ---------------------------------------------------------------------------
-- Helpers (SECURITY DEFINER so policies can read group_members and connections
-- without recursing into those tables' own row-level security)
-- ---------------------------------------------------------------------------

create function private.group_has_members(target_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.group_members where group_id = target_group_id);
$$;

-- An accepted connection in either direction (pending requests don't count).
create function private.is_connected_with(other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.connections
    where status = 'accepted'
      and (
        (requester_id = (select auth.uid()) and addressee_id = other_user_id)
        or (addressee_id = (select auth.uid()) and requester_id = other_user_id)
      )
  );
$$;

-- Your own sessions; sessions on a personal goal you can see; or sessions on a group's
-- common goal when you and the session's owner are both in that group now.
create function private.can_see_session(session_user_id uuid, session_goal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select session_user_id = (select auth.uid())
    or exists (
      select 1 from public.goals g
      where g.id = session_goal_id
        and (
          (g.user_id = session_user_id and private.can_see_goal(g.id))
          or (
            g.group_id is not null
            and private.is_group_member(g.group_id)
            and exists (
              select 1 from public.group_members m
              where m.group_id = g.group_id and m.user_id = session_user_id
            )
          )
        )
    );
$$;

revoke all on function
  private.group_has_members(uuid),
  private.is_connected_with(uuid),
  private.can_see_session(uuid, uuid)
from public, anon;
grant execute on function
  private.group_has_members(uuid),
  private.is_connected_with(uuid),
  private.can_see_session(uuid, uuid)
to authenticated;

-- ---------------------------------------------------------------------------
-- 1. Groups: members only. The creator can read a group before the trigger adds them as
--    its first member (insert ... returning), which is the only time a group has no
--    members: a group whose last member leaves is deleted.
-- ---------------------------------------------------------------------------

drop policy "Members can read their groups" on public.groups;

create policy "Members can read their groups"
  on public.groups for select to authenticated
  using (
    private.is_group_member(id)
    or (owner_id = (select auth.uid()) and not private.group_has_members(id))
  );

-- ---------------------------------------------------------------------------
-- 2. Sessions: only while you share the goal's group with the session's owner.
-- ---------------------------------------------------------------------------

drop policy "Owners and people who can see the goal can see sessions" on public.sessions;

create policy "Owners and current group mates who can see the goal can see sessions"
  on public.sessions for select to authenticated
  using (private.can_see_session(user_id, goal_id));

-- A goal's total is about the goal, not any one person, so it keeps time logged by
-- people who have since left the group. The view runs as its owner to sum every
-- session, and only returns goals the caller can see.
drop view public.goal_progress;

create view public.goal_progress as
  select goal_id, sum(duration_seconds)::bigint as logged_seconds
  from public.sessions
  where ended_at is not null and private.can_see_goal(goal_id)
  group by goal_id;

comment on view public.goal_progress is
  'Time logged per goal from finished sessions, for goals the caller can see. Runs as its owner so a common goal keeps time from members who left.';

revoke all on public.goal_progress from anon, authenticated;
grant select on public.goal_progress to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Live status: group mates and accepted connections.
-- ---------------------------------------------------------------------------

drop policy "Group mates and connections can see live status" on public.user_statuses;

create policy "Group mates and accepted connections can see live status"
  on public.user_statuses for select to authenticated
  using (
    user_id = (select auth.uid())
    or private.shares_group_with(user_id)
    or private.is_connected_with(user_id)
  );
