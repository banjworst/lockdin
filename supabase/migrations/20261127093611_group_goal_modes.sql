-- Group goal modes, chosen by the group's admins:
-- - individual: members share their own goals to the group; everyone in it sees them.
-- - common: the group has one common goal that every member's time counts toward.
--   Members' personal goals shared to the group are hidden (not deleted) while the
--   group is in common mode, and reappear if it switches back.
--
-- A goal now belongs either to a user (personal) or to a group (common).
--
-- Errors (see lib/goals/errors.ts):
--   LDPRM only group admins can set the common goal (shared with groups)

-- ---------------------------------------------------------------------------
-- Groups: goal mode
-- ---------------------------------------------------------------------------

alter table public.groups
  add column goal_mode text not null default 'individual',
  add constraint groups_goal_mode check (goal_mode in ('individual', 'common'));

comment on column public.groups.goal_mode is
  'individual: members share their own goals. common: one group goal everyone works toward.';

grant insert (goal_mode) on public.groups to authenticated;
grant update (goal_mode) on public.groups to authenticated;

-- ---------------------------------------------------------------------------
-- Goals: owned by a user or by a group
-- ---------------------------------------------------------------------------

alter table public.goals
  alter column user_id drop not null,
  alter column user_id drop default,
  add column group_id uuid references public.groups (id) on delete cascade,
  add constraint goals_one_owner check ((user_id is null) <> (group_id is null));

-- At most one common goal per group.
create unique index goals_one_common_goal_per_group on public.goals (group_id) where group_id is not null;

comment on column public.goals.group_id is
  'Set for a group''s common goal (then user_id is null). Members'' time counts toward it.';

create or replace function public.goals_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title := btrim(new.title);
  if tg_op = 'INSERT' then
    new.created_at := now();
    -- Common goals are seen by the whole group; visibility does not apply.
    if new.group_id is not null then
      new.visibility := 'groups';
    end if;
  else
    new.user_id := old.user_id;
    new.group_id := old.group_id;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Visibility: common goals to their group; personal goals to individual-mode
-- groups they are shared to.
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
        or (
          g.visibility = 'groups'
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

-- Sharing rows: the owner always sees their picks; members see them only while the
-- group is in individual mode.
drop policy "People who can see a goal can see where it is shared" on public.goal_groups;

create policy "Owners and members of individual-mode groups can see sharing"
  on public.goal_groups for select to authenticated
  using (
    exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid()))
    or (
      private.can_see_goal(goal_id)
      and private.is_group_member(group_id)
      and exists (select 1 from public.groups grp where grp.id = group_id and grp.goal_mode = 'individual')
    )
  );

-- Admins can delete their group's common goal; owners their personal goals.
drop policy "Owners can delete their goals" on public.goals;

create policy "Owners and group admins can delete goals"
  on public.goals for delete to authenticated
  using (
    user_id = (select auth.uid())
    or (group_id is not null and private.is_group_admin(group_id))
  );

-- ---------------------------------------------------------------------------
-- save_group_goal: set (create or replace the details of) a group's common goal.
-- Admins only. Returns the goal id.
-- ---------------------------------------------------------------------------

create function public.save_group_goal(
  p_group_id uuid,
  p_title text,
  p_target_hours numeric default null,
  p_deadline date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved_id uuid;
begin
  perform private.require_group_admin(p_group_id);

  insert into public.goals (group_id, title, target_hours, deadline, visibility)
  values (p_group_id, p_title, p_target_hours, p_deadline, 'groups')
  on conflict (group_id) where group_id is not null do update
    set title = excluded.title, target_hours = excluded.target_hours, deadline = excluded.deadline
  returning id into saved_id;

  return saved_id;
end;
$$;

revoke all on function public.save_group_goal(uuid, text, numeric, date) from public, anon;
grant execute on function public.save_group_goal(uuid, text, numeric, date) to authenticated;
