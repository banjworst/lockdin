-- Performance (two lookups that used to check every row of a table through row-level security).
--
-- 1. The people whose live status you can see (group mates and accepted friends),
-- for Home's "Locked in now". Before, the app read every profile and let row-level security
-- filter them, which checks each profile in the table on every Home load. This starts from
-- your own groups and connections instead (private.status_audience, *_notifications.sql).

create function public.my_status_people()
returns table (user_id uuid, display_name text, username text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name, p.username
  from private.status_audience((select auth.uid())) a
  join public.profiles p on p.id = a.user_id
  order by p.display_name;
$$;

revoke all on function public.my_status_people() from public, anon;
grant execute on function public.my_status_people() to authenticated;

-- Performance: the common goals the caller can log time to (their groups in common mode),
-- for the timer's goal picker on every page. Before, the app read every common goal and let
-- row-level security filter them; this starts from the caller's own memberships.
create function public.my_common_goals()
returns table (goal_id uuid, title text, group_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.title, grp.name
  from public.group_members m
  join public.groups grp on grp.id = m.group_id and grp.goal_mode = 'common'
  join public.goals g on g.group_id = grp.id
  where m.user_id = (select auth.uid())
  order by g.created_at desc;
$$;

revoke all on function public.my_common_goals() from public, anon;
grant execute on function public.my_common_goals() to authenticated;
