-- Step 4: joining groups.
-- - Username invites: an admin invites someone; they accept or decline.
-- - Invite links: one per group, valid for 24 hours; anyone signed in with the link can join.
-- - A group always has at least one admin. When the last admin leaves or deletes their
--   account, the earliest-joined remaining member becomes admin and sees a notice.
-- - A group is deleted when its last member leaves.
--
-- Errors raised here use custom SQLSTATE codes so the app can show precise messages
-- (see lib/groups/errors.ts):
--   LDFUL group is full          LDADM would demote the only admin
--   LDNOU no user with username  LDMEM already a member
--   LDDUP already invited        LDPRM caller is not allowed
--   LDTOK invite link invalid    LDNIV invite not found
--   LDEXP invite link expired

-- ---------------------------------------------------------------------------
-- Cap error: switch to the custom code (same rule as before).
-- ---------------------------------------------------------------------------

create or replace function public.group_members_enforce_cap()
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
      using errcode = 'LDFUL';
  end if;

  -- Clock time (not transaction time) keeps join order exact for the admin handoff.
  new.joined_at := clock_timestamp();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Groups outlive their creator: deleting the creator's account hands the group to
-- the next member instead of deleting it. Any admin can delete a group.
-- ---------------------------------------------------------------------------

alter table public.groups drop constraint groups_owner_id_fkey;
alter table public.groups alter column owner_id drop not null;
alter table public.groups
  add constraint groups_owner_id_fkey
  foreign key (owner_id) references public.profiles (id) on delete set null;
comment on column public.groups.owner_id is
  'Creator. Becomes the first admin automatically. Null if their account was deleted.';

-- The owner can no longer be reassigned, but it may become null when the account is
-- deleted (the foreign key's ON DELETE SET NULL).
create or replace function public.groups_before_write()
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
    if new.owner_id is not null then
      new.owner_id := old.owner_id;
    end if;
    new.created_at := old.created_at;
  end if;

  return new;
end;
$$;

drop policy "Owners can delete their groups" on public.groups;
create policy "Admins can delete their groups"
  on public.groups for delete to authenticated
  using (private.is_group_admin(id));

-- Set when someone becomes admin automatically; cleared when they dismiss the notice.
alter table public.group_members
  add column admin_handoff_at timestamptz,
  add column admin_handoff_from_name text;
comment on column public.group_members.admin_handoff_at is
  'When this member automatically became admin because the last admin left.';
comment on column public.group_members.admin_handoff_from_name is
  'Display name of the admin who left, or null if their account was deleted.';

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.group_invites (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  invitee_id uuid not null references public.profiles (id) on delete cascade,
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),

  constraint group_invites_one_per_person unique (group_id, invitee_id)
);

create index group_invites_invitee_id_idx on public.group_invites (invitee_id);

comment on table public.group_invites is
  'Pending username invites. Accepting or declining deletes the row.';

create table public.group_invite_links (
  group_id uuid primary key references public.groups (id) on delete cascade,
  token text not null unique,
  created_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);

comment on table public.group_invite_links is
  'At most one active invite link per group. Replacing the token revokes the old link.';

alter table public.group_invites enable row level security;
alter table public.group_invite_links enable row level security;

-- ---------------------------------------------------------------------------
-- Policies. Creating invites/links and joining go through the functions below.
-- ---------------------------------------------------------------------------

create policy "Invitees and group admins can see invites"
  on public.group_invites for select to authenticated
  using (invitee_id = (select auth.uid()) or private.is_group_admin(group_id));

create policy "Invitees can decline and admins can cancel invites"
  on public.group_invites for delete to authenticated
  using (invitee_id = (select auth.uid()) or private.is_group_admin(group_id));

create policy "Admins can see their group's invite link"
  on public.group_invite_links for select to authenticated
  using (private.is_group_admin(group_id));

create policy "Admins can turn off their group's invite link"
  on public.group_invite_links for delete to authenticated
  using (private.is_group_admin(group_id));

revoke all on public.group_invites, public.group_invite_links from anon, authenticated;
grant select, delete on public.group_invites to authenticated;
grant select, delete on public.group_invite_links to authenticated;

-- ---------------------------------------------------------------------------
-- Always keep an admin; hand off automatically; delete empty groups.
-- ---------------------------------------------------------------------------

-- Blocks demoting the only admin. (Leaving is allowed; see the handoff below.)
create function public.group_members_keep_an_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'admin' and new.role <> 'admin' and not exists (
    select 1 from public.group_members
    where group_id = old.group_id and role = 'admin' and user_id <> old.user_id
  ) then
    raise exception 'Make someone else an admin first' using errcode = 'LDADM';
  end if;
  return new;
end;
$$;

create trigger group_members_keep_an_admin
  before update of role on public.group_members
  for each row execute function public.group_members_keep_an_admin();

-- After a member leaves (or their account is deleted):
-- - no members left: delete the group
-- - no admins left: promote the member who joined earliest, with a notice
create function public.group_members_after_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  departed_name text;
begin
  -- The whole group is being deleted (cascade): nothing to hand off.
  if not exists (select 1 from public.groups where id = old.group_id) then
    return null;
  end if;

  if not exists (select 1 from public.group_members where group_id = old.group_id) then
    delete from public.groups where id = old.group_id;
    return null;
  end if;

  if old.role = 'admin' and not exists (
    select 1 from public.group_members where group_id = old.group_id and role = 'admin'
  ) then
    -- Null when the account itself was deleted (the profile is already gone).
    select display_name into departed_name from public.profiles where id = old.user_id;

    update public.group_members
    set role = 'admin', admin_handoff_at = now(), admin_handoff_from_name = departed_name
    where group_id = old.group_id
      and user_id = (
        select user_id from public.group_members
        where group_id = old.group_id
        order by joined_at, user_id
        limit 1
      );
  end if;

  return null;
end;
$$;

create trigger group_members_after_leave
  after delete on public.group_members
  for each row execute function public.group_members_after_leave();

-- ---------------------------------------------------------------------------
-- Functions the app calls (exposed as RPCs to signed-in users only)
-- ---------------------------------------------------------------------------

create function private.require_group_admin(target_group_id uuid)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.is_group_admin(target_group_id) then
    raise exception 'Only group admins can do that' using errcode = 'LDPRM';
  end if;
end;
$$;

create function private.invite_link_lifetime()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '24 hours' $$;

create function private.new_invite_token()
returns text
language sql
volatile
set search_path = ''
as $$
  -- 18 random bytes as URL-safe base64: 24 characters, no padding.
  select translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
$$;

-- Invite someone by username. Returns the invite id.
create function public.invite_to_group(p_group_id uuid, p_username text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_user_id uuid;
  invite_id uuid;
begin
  perform private.require_group_admin(p_group_id);

  select id into target_user_id
  from public.profiles
  where username = lower(btrim(p_username));
  if target_user_id is null then
    raise exception 'No user with that username' using errcode = 'LDNOU';
  end if;

  if exists (
    select 1 from public.group_members where group_id = p_group_id and user_id = target_user_id
  ) then
    raise exception 'Already a member' using errcode = 'LDMEM';
  end if;

  if (select count(*) from public.group_members where group_id = p_group_id)
     >= private.max_group_members() then
    raise exception 'Group is full (% members max)', private.max_group_members()
      using errcode = 'LDFUL';
  end if;

  insert into public.group_invites (group_id, invitee_id, inviter_id)
  values (p_group_id, target_user_id, (select auth.uid()))
  on conflict (group_id, invitee_id) do nothing
  returning id into invite_id;

  if invite_id is null then
    raise exception 'Already invited' using errcode = 'LDDUP';
  end if;
  return invite_id;
end;
$$;

-- Clears the caller's "you are now the admin" notice for a group.
create function public.dismiss_admin_handoff_notice(p_group_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.group_members
  set admin_handoff_at = null, admin_handoff_from_name = null
  where group_id = p_group_id and user_id = (select auth.uid());
$$;

-- Accept an invite addressed to the caller. Returns the group id.
create function public.accept_group_invite(p_invite_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  invited_group_id uuid;
begin
  delete from public.group_invites
  where id = p_invite_id and invitee_id = (select auth.uid())
  returning group_id into invited_group_id;

  if invited_group_id is null then
    raise exception 'Invite not found' using errcode = 'LDNIV';
  end if;

  -- The cap trigger raises LDFUL if the group filled up since the invite was sent;
  -- the exception also rolls back the delete above, so the invite is kept.
  insert into public.group_members (group_id, user_id)
  values (invited_group_id, (select auth.uid()))
  on conflict (group_id, user_id) do nothing;

  return invited_group_id;
end;
$$;

-- The caller's pending invites, with what they need to decide.
create function public.my_group_invites()
returns table (
  invite_id uuid,
  group_id uuid,
  group_name text,
  member_count integer,
  inviter_display_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id,
    g.id,
    g.name,
    (select count(*)::integer from public.group_members m where m.group_id = g.id),
    p.display_name,
    i.created_at
  from public.group_invites i
  join public.groups g on g.id = i.group_id
  join public.profiles p on p.id = i.inviter_id
  where i.invitee_id = (select auth.uid())
  order by i.created_at desc;
$$;

-- Pending invites for a group, for its admins. Shows only the username the admin
-- typed, not the invitee's profile (that stays private until they join).
create function public.group_pending_invites(p_group_id uuid)
returns table (invite_id uuid, username text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_group_admin(p_group_id);
  return query
    select i.id, p.username, i.created_at
    from public.group_invites i
    join public.profiles p on p.id = i.invitee_id
    where i.group_id = p_group_id
    order by i.created_at desc;
end;
$$;

-- Create or replace a group's invite link. Returns the new token; the old one stops working.
create function public.reset_group_invite_link(p_group_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_token text := private.new_invite_token();
begin
  perform private.require_group_admin(p_group_id);

  insert into public.group_invite_links (group_id, token, created_by, expires_at)
  values (p_group_id, new_token, (select auth.uid()), now() + private.invite_link_lifetime())
  on conflict (group_id) do update
    set token = excluded.token,
        created_by = excluded.created_by,
        created_at = now(),
        expires_at = excluded.expires_at;

  return new_token;
end;
$$;

-- What a link points to, so the person can see the group before joining.
-- Returns no rows for an invalid link; an expired link returns is_expired = true.
create function public.preview_group_invite_link(p_token text)
returns table (group_id uuid, group_name text, member_count integer, is_member boolean, is_expired boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    g.id,
    g.name,
    (select count(*)::integer from public.group_members m where m.group_id = g.id),
    exists (
      select 1 from public.group_members m
      where m.group_id = g.id and m.user_id = (select auth.uid())
    ),
    l.expires_at <= now()
  from public.group_invite_links l
  join public.groups g on g.id = l.group_id
  where l.token = p_token;
$$;

-- Join through a link. Returns the group id. Joining again is a no-op.
create function public.join_group_with_link(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  linked_group_id uuid;
  link_expires_at timestamptz;
begin
  select group_id, expires_at into linked_group_id, link_expires_at
  from public.group_invite_links where token = p_token;
  if linked_group_id is null then
    raise exception 'Invite link is invalid or was turned off' using errcode = 'LDTOK';
  end if;
  if link_expires_at <= now() then
    raise exception 'Invite link has expired' using errcode = 'LDEXP';
  end if;

  insert into public.group_members (group_id, user_id)
  values (linked_group_id, (select auth.uid()))
  on conflict (group_id, user_id) do nothing;

  -- A username invite to the same group is no longer needed.
  delete from public.group_invites
  where group_id = linked_group_id and invitee_id = (select auth.uid());

  return linked_group_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges: callable RPCs for signed-in users only; helpers and
-- triggers not callable at all.
-- ---------------------------------------------------------------------------

revoke execute on function
  public.group_members_keep_an_admin(),
  public.group_members_after_leave(),
  public.group_members_enforce_cap()
from public, anon, authenticated;

revoke all on function
  private.require_group_admin(uuid),
  private.new_invite_token(),
  private.invite_link_lifetime()
from public;
grant execute on function
  private.require_group_admin(uuid),
  private.new_invite_token(),
  private.invite_link_lifetime()
to authenticated;

revoke all on function
  public.invite_to_group(uuid, text),
  public.dismiss_admin_handoff_notice(uuid),
  public.accept_group_invite(uuid),
  public.my_group_invites(),
  public.group_pending_invites(uuid),
  public.reset_group_invite_link(uuid),
  public.preview_group_invite_link(text),
  public.join_group_with_link(text)
from public, anon;
grant execute on function
  public.invite_to_group(uuid, text),
  public.dismiss_admin_handoff_notice(uuid),
  public.accept_group_invite(uuid),
  public.my_group_invites(),
  public.group_pending_invites(uuid),
  public.reset_group_invite_link(uuid),
  public.preview_group_invite_link(text),
  public.join_group_with_link(text)
to authenticated;
