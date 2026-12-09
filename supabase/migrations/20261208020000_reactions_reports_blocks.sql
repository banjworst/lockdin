-- Phase 2 step 4: cheers and reactions (PRD 4.9), plus report and block, which the app
-- stores need for anything people post (photos, reactions).
--
-- Reactions: a fixed set, on finished sessions you can see but aren't yours. One of each
-- kind per person per session; toggled on and off with toggle_reaction(). Seen by whoever
-- can see the session.
--
-- Blocks are one-way. When you block someone:
--   - you stop seeing their proof photos and their reactions;
--   - they can't react to your sessions, send you a friend request, or invite you to a group;
--   - a friend connection (or pending request) between you is removed.
--   They aren't told. Shared groups carry on: leaderboards and live status are unchanged.
--
-- Reports go to the reports table for review in the Supabase dashboard. The reporter can
-- read their own; nobody else can through the API.
--
-- Errors: LDSNF no such session you can react to · LDBLK blocked · LDSLF that's you
--         LDRAT too many attempts (rate limits: reaction 120/hour, report 20/day, block 30/hour)

-- ---------------------------------------------------------------------------
-- Rate limits: three new actions (others unchanged from *_rate_limits.sql)
-- ---------------------------------------------------------------------------

create or replace function private.rate_limit_rule(p_action text, out max_count integer, out window_length interval)
language sql
immutable
set search_path = ''
as $$
  select r.max_count, r.window_length
  from (values
    ('timer', 30, interval '1 minute'),
    ('goal_save', 60, interval '1 hour'),
    ('invite', 30, interval '1 hour'),
    ('invite_link_reset', 10, interval '1 hour'),
    ('invite_link_join', 20, interval '1 hour'),
    ('friend_request', 30, interval '1 hour'),
    ('reaction', 120, interval '1 hour'),
    ('report', 20, interval '1 day'),
    ('block', 30, interval '1 hour')
  ) as r (action, max_count, window_length)
  where r.action = p_action;
$$;

-- ---------------------------------------------------------------------------
-- Blocks
-- ---------------------------------------------------------------------------

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),

  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

create index blocks_blocked_id_idx on public.blocks (blocked_id);

comment on table public.blocks is
  'One-way blocks. Only the blocker can see theirs; the blocked person is never told.';

alter table public.blocks enable row level security;

create policy "Users can see who they blocked"
  on public.blocks for select to authenticated
  using (blocker_id = (select auth.uid()));

create policy "Users can unblock"
  on public.blocks for delete to authenticated
  using (blocker_id = (select auth.uid()));

revoke all on table public.blocks from anon, authenticated;
grant select, delete on table public.blocks to authenticated;

-- The caller has blocked `target`.
create function private.has_blocked(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.blocks where blocker_id = (select auth.uid()) and blocked_id = target);
$$;

-- Either of two people has blocked the other.
create function private.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

revoke all on function private.has_blocked(uuid), private.is_blocked_between(uuid, uuid) from public, anon;
grant execute on function private.has_blocked(uuid), private.is_blocked_between(uuid, uuid) to authenticated;

-- Blocks someone: records it and removes any friend connection or request between you.
create function public.block_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  perform private.hit_rate_limit('block');
  if p_user_id = uid then
    raise exception 'That''s you' using errcode = 'LDSLF';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'User not found' using errcode = 'LDNOU';
  end if;
  insert into public.blocks (blocker_id, blocked_id) values (uid, p_user_id) on conflict do nothing;
  delete from public.connections
  where (requester_id = uid and addressee_id = p_user_id) or (requester_id = p_user_id and addressee_id = uid);
  delete from public.group_invites
  where (inviter_id = p_user_id and invitee_id = uid) or (inviter_id = uid and invitee_id = p_user_id);
end;
$$;

revoke all on function public.block_user(uuid) from public, anon;
grant execute on function public.block_user(uuid) to authenticated;

-- No friend requests or group invites between people where either blocked the other.
create function private.refuse_if_blocked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  blocked boolean;
begin
  -- Each table's columns are read only in its own branch (a record has no other columns).
  if tg_table_name = 'connections' then
    blocked := private.is_blocked_between(new.requester_id, new.addressee_id);
  else
    blocked := private.is_blocked_between(new.inviter_id, new.invitee_id);
  end if;
  if blocked then
    raise exception 'Blocked' using errcode = 'LDBLK';
  end if;
  return new;
end;
$$;

revoke all on function private.refuse_if_blocked() from public, anon, authenticated;

create trigger connections_refuse_if_blocked
  before insert on public.connections
  for each row execute function private.refuse_if_blocked();

create trigger group_invites_refuse_if_blocked
  before insert on public.group_invites
  for each row execute function private.refuse_if_blocked();

-- Proof photos: as before (*_proof_photos.sql), except you don't see photos of people you blocked.
drop policy "Proof photos are visible to the owner and the session's group" on storage.objects;

create policy "Proof photos are visible to the owner and the session's group"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'proofs'
    and (
      private.avatar_owner(name) = (select auth.uid())
      or exists (
        select 1 from public.sessions s
        where s.photo_path = name
          and private.can_see_proof(s.user_id, s.goal_id)
          and not private.has_blocked(s.user_id)
      )
    )
  );

-- ---------------------------------------------------------------------------
-- Reactions
-- ---------------------------------------------------------------------------

create table public.reactions (
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now(),

  primary key (session_id, user_id, kind),
  constraint reactions_kind check (kind in ('clap', 'fire', 'strong', 'target'))
);

create index reactions_user_id_idx on public.reactions (user_id);

comment on table public.reactions is
  'Cheers on finished sessions. Visible to whoever can see the session, minus people you blocked. Written only by toggle_reaction().';

alter table public.reactions enable row level security;

create policy "Reactions are visible with the session, minus people you blocked"
  on public.reactions for select to authenticated
  using (
    not private.has_blocked(user_id)
    and exists (
      select 1 from public.sessions s
      where s.id = session_id and private.can_see_session(s.user_id, s.goal_id)
    )
  );

revoke all on table public.reactions from anon, authenticated;
grant select on table public.reactions to authenticated;

-- Adds the caller's reaction of `p_kind` to a session, or takes it back if it's there.
-- Returns true when it is now on.
create function public.toggle_reaction(p_session_id uuid, p_kind text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  owner_id uuid;
begin
  perform private.hit_rate_limit('reaction');
  select s.user_id into owner_id
  from public.sessions s
  where s.id = p_session_id
    and s.ended_at is not null
    and s.user_id <> uid
    and private.can_see_session(s.user_id, s.goal_id);
  if owner_id is null then
    raise exception 'Session not found' using errcode = 'LDSNF';
  end if;
  if private.is_blocked_between(uid, owner_id) then
    raise exception 'Blocked' using errcode = 'LDBLK';
  end if;

  delete from public.reactions where session_id = p_session_id and user_id = uid and kind = p_kind;
  if found then
    return false;
  end if;
  insert into public.reactions (session_id, user_id, kind) values (p_session_id, uid, p_kind);
  return true;
end;
$$;

revoke all on function public.toggle_reaction(uuid, text) from public, anon;
grant execute on function public.toggle_reaction(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  reported_user_id uuid references public.profiles (id) on delete set null,
  -- The session it's about (its photo or the session itself), if any.
  session_id uuid references public.sessions (id) on delete set null,
  reason text not null,
  details text,
  created_at timestamptz not null default now(),
  -- For whoever reviews reports: open until handled.
  resolved_at timestamptz,

  constraint reports_reason check (reason in ('inappropriate_photo', 'harassment', 'spam', 'other')),
  constraint reports_details_length check (details is null or char_length(details) <= 500)
);

create index reports_open_idx on public.reports (created_at) where resolved_at is null;

comment on table public.reports is
  'Reports of people or sessions, reviewed in the Supabase dashboard. Written only by report_user().';

alter table public.reports enable row level security;

create policy "Users can see their own reports"
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));

revoke all on table public.reports from anon, authenticated;
grant select on table public.reports to authenticated;

-- Reports someone, optionally about one of their sessions you can see.
create function public.report_user(
  p_user_id uuid,
  p_reason text,
  p_session_id uuid default null,
  p_details text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
begin
  perform private.hit_rate_limit('report');
  if p_user_id = uid then
    raise exception 'That''s you' using errcode = 'LDSLF';
  end if;
  if p_session_id is not null and not exists (
    select 1 from public.sessions s
    where s.id = p_session_id and s.user_id = p_user_id and private.can_see_session(s.user_id, s.goal_id)
  ) then
    raise exception 'Session not found' using errcode = 'LDSNF';
  end if;
  if not (private.shares_group_with(p_user_id) or private.is_connected_with(p_user_id) or p_session_id is not null) then
    -- You can only report people you can see.
    raise exception 'User not found' using errcode = 'LDNOU';
  end if;
  insert into public.reports (reporter_id, reported_user_id, session_id, reason, details)
  values (uid, p_user_id, p_session_id, p_reason, nullif(btrim(p_details), ''));
end;
$$;

revoke all on function public.report_user(uuid, text, uuid, text) from public, anon;
grant execute on function public.report_user(uuid, text, uuid, text) to authenticated;
