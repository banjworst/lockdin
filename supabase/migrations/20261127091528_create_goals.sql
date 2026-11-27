-- Step 5: goals.
-- - A goal belongs to one user, with optional target hours and deadline.
-- - Visibility: 'private' (owner only) or 'groups' (members of the groups it is shared to).
-- - One goal can be shared to many groups (goal_groups); its hours will count once (step 6).
-- - Leaving a group unshares your goals from it.
-- - Goals are saved through save_goal() so the goal and its sharing change together.
--
-- Errors (see lib/goals/errors.ts):
--   LDGNF goal not found (or not yours)   LDGRP not a member of a group you shared to

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null,
  target_hours numeric(7, 2),
  -- A calendar date in the owner's own sense of "day", not an instant; no timezone applies.
  deadline date,
  visibility text not null default 'groups',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint goals_title_length check (char_length(btrim(title)) between 1 and 80),
  constraint goals_target_hours_range check (target_hours is null or (target_hours > 0 and target_hours <= 10000)),
  constraint goals_visibility check (visibility in ('private', 'groups'))
);

create index goals_user_id_idx on public.goals (user_id);

comment on table public.goals is 'Things a user works toward. Visible per the visibility column.';
comment on column public.goals.visibility is
  'private: owner only. groups: members of the groups in goal_groups.';

create table public.goal_groups (
  goal_id uuid not null references public.goals (id) on delete cascade,
  group_id uuid not null references public.groups (id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (goal_id, group_id)
);

create index goal_groups_group_id_idx on public.goal_groups (group_id);

comment on table public.goal_groups is
  'Which groups a goal is shared to. Kept while a goal is private, but hidden.';

-- ---------------------------------------------------------------------------
-- Visibility helper (SECURITY DEFINER so goals and goal_groups policies do not
-- recurse into each other's RLS).
-- ---------------------------------------------------------------------------

create function private.can_see_goal(target_goal_id uuid)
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
        or (
          g.visibility = 'groups'
          and exists (
            select 1
            from public.goal_groups gg
            join public.group_members m on m.group_id = gg.group_id
            where gg.goal_id = g.id and m.user_id = (select auth.uid())
          )
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create function public.goals_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title := btrim(new.title);
  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger goals_before_write
  before insert or update on public.goals
  for each row execute function public.goals_before_write();

-- Leaving a group (or being removed) unshares your goals from it.
create function public.group_members_unshare_goals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.goal_groups gg
  using public.goals g
  where gg.goal_id = g.id and gg.group_id = old.group_id and g.user_id = old.user_id;
  return null;
end;
$$;

create trigger group_members_unshare_goals
  after delete on public.group_members
  for each row execute function public.group_members_unshare_goals();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.goals enable row level security;
alter table public.goal_groups enable row level security;

create policy "Owners and allowed group members can read goals"
  on public.goals for select to authenticated
  using (private.can_see_goal(id));

create policy "Owners can delete their goals"
  on public.goals for delete to authenticated
  using (user_id = (select auth.uid()));

-- Inserts and updates go through save_goal(), which also manages sharing.

create policy "People who can see a goal can see where it is shared"
  on public.goal_groups for select to authenticated
  using (
    private.can_see_goal(goal_id)
    and (
      exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid()))
      or private.is_group_member(group_id)
    )
  );

revoke all on public.goals, public.goal_groups from anon, authenticated;
grant select, delete on public.goals to authenticated;
grant select on public.goal_groups to authenticated;

-- ---------------------------------------------------------------------------
-- save_goal: create (no p_goal_id) or update a goal and set exactly which groups
-- it is shared to. Returns the goal id. Runs as one transaction. Optional arguments
-- come last with null defaults, so callers can omit them.
-- ---------------------------------------------------------------------------

create function public.save_goal(
  p_title text,
  p_visibility text,
  p_group_ids uuid[],
  p_target_hours numeric default null,
  p_deadline date default null,
  p_goal_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  saved_id uuid;
  group_ids uuid[] := coalesce(p_group_ids, '{}');
begin
  if caller is null then
    raise exception 'Not signed in' using errcode = 'LDGNF';
  end if;

  -- You can only share to groups you belong to.
  if exists (
    select 1 from unnest(group_ids) as wanted(group_id)
    where not exists (
      select 1 from public.group_members m where m.group_id = wanted.group_id and m.user_id = caller
    )
  ) then
    raise exception 'You can only share to groups you are in' using errcode = 'LDGRP';
  end if;

  if p_goal_id is null then
    insert into public.goals (user_id, title, target_hours, deadline, visibility)
    values (caller, p_title, p_target_hours, p_deadline, p_visibility)
    returning id into saved_id;
  else
    update public.goals
    set title = p_title, target_hours = p_target_hours, deadline = p_deadline, visibility = p_visibility
    where id = p_goal_id and user_id = caller
    returning id into saved_id;
    if saved_id is null then
      raise exception 'Goal not found' using errcode = 'LDGNF';
    end if;
  end if;

  delete from public.goal_groups where goal_id = saved_id and group_id <> all (group_ids);
  insert into public.goal_groups (goal_id, group_id)
  select saved_id, wanted.group_id from unnest(group_ids) as wanted(group_id)
  on conflict do nothing;

  return saved_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------

revoke execute on function
  public.goals_before_write(),
  public.group_members_unshare_goals()
from public, anon, authenticated;

revoke all on function private.can_see_goal(uuid) from public;
grant execute on function private.can_see_goal(uuid) to authenticated;

revoke all on function public.save_goal(text, text, uuid[], numeric, date, uuid) from public, anon;
grant execute on function public.save_goal(text, text, uuid[], numeric, date, uuid) to authenticated;
