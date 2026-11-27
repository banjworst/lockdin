-- Groups, group membership, and connections (friend requests), plus the privacy rule
-- from PRD section 5: nothing about a user is visible until two users share a group
-- or have a connection.
--
-- Not in this migration (step 4): inviting/adding members, invite links, and
-- guarding against removing a group's last admin.

-- ---------------------------------------------------------------------------
-- Private helpers. The private schema is not exposed through the Data API.
-- Helpers that read group_members/connections are SECURITY DEFINER so policies can
-- call them without recursing into those tables' own RLS.
-- ---------------------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.max_group_members()
returns integer
language sql
immutable
set search_path = ''
as $$ select 25 $$;

create function private.assert_valid_timezone(tz text)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then
    raise exception 'Unknown timezone: %', tz using errcode = '22023';
  end if;
end;
$$;

-- Reuse the shared timezone check for profiles (same behavior as before).
create or replace function public.profiles_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.assert_valid_timezone(new.timezone);

  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  -- Defaults to the caller, so clients never send it.
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Weekly leaderboards reset on this clock (Monday 00:00), per PRD 4.7.
  timezone text not null,
  created_at timestamptz not null default now(),

  constraint groups_name_length check (char_length(btrim(name)) between 1 and 60),
  constraint groups_description_length check (char_length(description) <= 500)
);

comment on table public.groups is 'Accountability groups. Visible only to their members.';
comment on column public.groups.owner_id is 'Creator. Becomes the first admin automatically.';

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member',
  joined_at timestamptz not null default now(),

  primary key (group_id, user_id),
  constraint group_members_role check (role in ('admin', 'member'))
);

create index group_members_user_id_idx on public.group_members (user_id);

comment on table public.group_members is 'Who belongs to which group, capped at private.max_group_members().';

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,

  constraint connections_status check (status in ('pending', 'accepted')),
  constraint connections_not_self check (requester_id <> addressee_id)
);

-- One connection per pair of users, whichever direction it was sent.
create unique index connections_pair_key
  on public.connections (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index connections_requester_id_idx on public.connections (requester_id);
create index connections_addressee_id_idx on public.connections (addressee_id);

comment on table public.connections is 'Friend requests. Declining or unfriending deletes the row.';

-- ---------------------------------------------------------------------------
-- Visibility helpers used by RLS policies
-- ---------------------------------------------------------------------------

create function private.is_group_member(target_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members
    where group_id = target_group_id and user_id = (select auth.uid())
  );
$$;

create function private.is_group_admin(target_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.group_members
    where group_id = target_group_id and user_id = (select auth.uid()) and role = 'admin'
  );
$$;

create function private.shares_group_with(other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.group_members mine
    join public.group_members theirs on theirs.group_id = mine.group_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = other_user_id
  );
$$;

-- True for an accepted connection in either direction, or a pending request that
-- other_user_id sent to the current user (so they can see who is asking). Sending a
-- request never reveals the recipient's profile before they accept.
create function private.can_see_via_connection(other_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.connections
    where (
        status = 'accepted'
        and (
          (requester_id = (select auth.uid()) and addressee_id = other_user_id)
          or (addressee_id = (select auth.uid()) and requester_id = other_user_id)
        )
      )
      or (
        status = 'pending'
        and addressee_id = (select auth.uid())
        and requester_id = other_user_id
      )
  );
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create function public.groups_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  perform private.assert_valid_timezone(new.timezone);
  new.name := btrim(new.name);
  new.description := btrim(new.description);

  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.owner_id := old.owner_id;
    new.created_at := old.created_at;
  end if;

  return new;
end;
$$;

create trigger groups_before_write
  before insert or update on public.groups
  for each row execute function public.groups_before_write();

-- The creator becomes the group's first admin. SECURITY DEFINER because clients
-- have no insert access to group_members.
create function public.groups_add_owner_as_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.group_members (group_id, user_id, role)
  values (new.id, new.owner_id, 'admin');
  return new;
end;
$$;

create trigger groups_add_owner_as_admin
  after insert on public.groups
  for each row execute function public.groups_add_owner_as_admin();

-- Enforces the member cap. Locking the group row serializes concurrent joins so two
-- people cannot both take the last spot. SECURITY DEFINER so the count sees every
-- member: under the caller's RLS, someone not yet in the group would count zero.
create function public.group_members_enforce_cap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  member_count integer;
begin
  perform 1 from public.groups where id = new.group_id for update;

  select count(*) into member_count from public.group_members where group_id = new.group_id;
  if member_count >= private.max_group_members() then
    raise exception 'Group is full (% members max)', private.max_group_members()
      using errcode = '23514';
  end if;

  new.joined_at := now();
  return new;
end;
$$;

create trigger group_members_enforce_cap
  before insert on public.group_members
  for each row execute function public.group_members_enforce_cap();

create function public.connections_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.created_at := now();
    new.responded_at := null;
  elsif new.status = 'accepted' and old.status = 'pending' then
    new.responded_at := now();
  end if;
  return new;
end;
$$;

create trigger connections_before_write
  before insert or update on public.connections
  for each row execute function public.connections_before_write();

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.connections enable row level security;

-- groups
create policy "Members can read their groups"
  on public.groups for select to authenticated
  -- owner_id lets the creator read the row back in the same insert, before the
  -- after-insert trigger has added them as a member.
  using (owner_id = (select auth.uid()) or private.is_group_member(id));

create policy "Users can create groups they own"
  on public.groups for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy "Admins can update their groups"
  on public.groups for update to authenticated
  using (private.is_group_admin(id))
  with check (private.is_group_admin(id));

create policy "Owners can delete their groups"
  on public.groups for delete to authenticated
  using (owner_id = (select auth.uid()));

-- group_members (no insert policy: members are added by trigger now, invites in step 4)
create policy "Members can see who is in their groups"
  on public.group_members for select to authenticated
  using (private.is_group_member(group_id));

create policy "Admins can change member roles"
  on public.group_members for update to authenticated
  using (private.is_group_admin(group_id))
  with check (private.is_group_admin(group_id));

create policy "Members can leave and admins can remove members"
  on public.group_members for delete to authenticated
  using (user_id = (select auth.uid()) or private.is_group_admin(group_id));

-- connections
create policy "Users can see their own connections"
  on public.connections for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

create policy "Users can send connection requests"
  on public.connections for insert to authenticated
  with check (requester_id = (select auth.uid()));

create policy "Recipients can accept connection requests"
  on public.connections for update to authenticated
  using (addressee_id = (select auth.uid()) and status = 'pending')
  with check (addressee_id = (select auth.uid()) and status = 'accepted');

create policy "Either user can remove a connection"
  on public.connections for delete to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

-- profiles: widen from "own row only" to the PRD privacy rule.
drop policy "Users can read their own profile" on public.profiles;

create policy "Users can read profiles of group mates and connections"
  on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or private.shares_group_with(id)
    or private.can_see_via_connection(id)
  );

-- ---------------------------------------------------------------------------
-- Grants. Column lists keep server-controlled fields (ids, owner, timestamps,
-- status transitions) out of clients' hands; policies then restrict rows.
-- ---------------------------------------------------------------------------

revoke all on public.groups, public.group_members, public.connections from anon, authenticated;

grant select, delete on public.groups to authenticated;
grant insert (name, description, timezone) on public.groups to authenticated;
grant update (name, description, timezone) on public.groups to authenticated;

grant select, delete on public.group_members to authenticated;
grant update (role) on public.group_members to authenticated;

grant select, delete on public.connections to authenticated;
grant insert (addressee_id) on public.connections to authenticated;
grant update (status) on public.connections to authenticated;
