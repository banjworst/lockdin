-- Step 12: Rate limits on the app's own server actions (PRD 5, build order 12).
--
-- A table-based limiter, no new dependency. Each limited database function counts one
-- attempt per call in public.rate_limits (user, action, fixed window) and refuses with
-- LDRAT once the count passes the action's limit. Limits live in the database functions,
-- not only in the Next.js actions, so calling the API directly can't skip them.
--
-- Limits per user (private.rate_limit_rule):
--   timer             30 per minute   start, end, resume, rest on/off
--   goal_save         60 per hour     personal goals and a group's common goal
--   invite            30 per hour     invites by username
--   invite_link_reset 10 per hour     new invite links
--   invite_link_join  20 per hour     joining with a link
--   friend_request    30 per hour     friend requests by username
--
-- Each limited function keeps its body unchanged: it moves to the private schema as
-- <name>_unlimited, and a public wrapper with the same signature counts the attempt and
-- calls it. A refused call rolls back, so its own attempt isn't counted (the count is
-- already over the limit).
--
-- Username lookups (invites, friend requests) return null for an unknown username
-- instead of raising LDNOU, so the attempt is kept and the limit also caps how fast
-- anyone can check which usernames exist.
--
-- Errors (see lib/rate-limit.ts):
--   LDRAT too many attempts; try again later

-- ---------------------------------------------------------------------------
-- Table. No policies: only the security definer functions below read or write it.
-- ---------------------------------------------------------------------------

create table public.rate_limits (
  user_id uuid not null references auth.users (id) on delete cascade,
  action text not null,
  window_start timestamptz not null,
  count integer not null default 1 check (count > 0),
  primary key (user_id, action, window_start)
);

comment on table public.rate_limits is
  'Attempts per user, action and fixed window, for rate limits. Written only by private.hit_rate_limit.';

alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Rules and the counter.
-- ---------------------------------------------------------------------------

create function private.rate_limit_rule(p_action text, out max_count integer, out window_length interval)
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
    ('friend_request', 30, interval '1 hour')
  ) as r (action, max_count, window_length)
  where r.action = p_action;
$$;

-- Counts one attempt at p_action for the caller and raises LDRAT past the limit.
-- Signed-out callers aren't counted; the limited functions reject them anyway.
create function private.hit_rate_limit(p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_max integer;
  v_window interval;
  v_window_start timestamptz;
  v_count integer;
begin
  if v_user_id is null then
    return;
  end if;

  select r.max_count, r.window_length into v_max, v_window from private.rate_limit_rule(p_action) as r;
  if v_max is null then
    raise exception 'Unknown rate limit action: %', p_action;
  end if;

  v_window_start := date_bin(v_window, now(), timestamptz '2000-01-01 00:00:00+00');

  -- Earlier windows no longer matter; this keeps at most one row per user and action.
  delete from public.rate_limits
  where user_id = v_user_id and action = p_action and window_start < v_window_start;

  insert into public.rate_limits as r (user_id, action, window_start, count)
  values (v_user_id, p_action, v_window_start, 1)
  on conflict (user_id, action, window_start) do update set count = r.count + 1
  returning r.count into v_count;

  if v_count > v_max then
    raise exception 'Too many attempts (%)', p_action
      using errcode = 'LDRAT',
            detail = format('retry_after_seconds=%s',
              ceil(extract(epoch from (v_window_start + v_window - now())))::integer);
  end if;
end;
$$;

revoke all on function private.rate_limit_rule(text) from public, anon, authenticated;
revoke all on function private.hit_rate_limit(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Move each limited function to private, unchanged.
-- ---------------------------------------------------------------------------

alter function public.start_session(uuid) rename to start_session_unlimited;
alter function public.start_session_unlimited(uuid) set schema private;
alter function public.end_session() rename to end_session_unlimited;
alter function public.end_session_unlimited() set schema private;
alter function public.resume_session() rename to resume_session_unlimited;
alter function public.resume_session_unlimited() set schema private;
alter function public.set_resting(boolean) rename to set_resting_unlimited;
alter function public.set_resting_unlimited(boolean) set schema private;
alter function public.save_goal(text, text, uuid[], numeric, date, uuid) rename to save_goal_unlimited;
alter function public.save_goal_unlimited(text, text, uuid[], numeric, date, uuid) set schema private;
alter function public.save_group_goal(uuid, text, numeric, date) rename to save_group_goal_unlimited;
alter function public.save_group_goal_unlimited(uuid, text, numeric, date) set schema private;
alter function public.invite_to_group(uuid, text) rename to invite_to_group_unlimited;
alter function public.invite_to_group_unlimited(uuid, text) set schema private;
alter function public.reset_group_invite_link(uuid) rename to reset_group_invite_link_unlimited;
alter function public.reset_group_invite_link_unlimited(uuid) set schema private;
alter function public.join_group_with_link(text) rename to join_group_with_link_unlimited;
alter function public.join_group_with_link_unlimited(text) set schema private;
alter function public.send_connection_request(text) rename to send_connection_request_unlimited;
alter function public.send_connection_request_unlimited(text) set schema private;

revoke all on function private.start_session_unlimited(uuid) from public, anon, authenticated;
revoke all on function private.end_session_unlimited() from public, anon, authenticated;
revoke all on function private.resume_session_unlimited() from public, anon, authenticated;
revoke all on function private.set_resting_unlimited(boolean) from public, anon, authenticated;
revoke all on function private.save_goal_unlimited(text, text, uuid[], numeric, date, uuid) from public, anon, authenticated;
revoke all on function private.save_group_goal_unlimited(uuid, text, numeric, date) from public, anon, authenticated;
revoke all on function private.invite_to_group_unlimited(uuid, text) from public, anon, authenticated;
revoke all on function private.reset_group_invite_link_unlimited(uuid) from public, anon, authenticated;
revoke all on function private.join_group_with_link_unlimited(text) from public, anon, authenticated;
revoke all on function private.send_connection_request_unlimited(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Public wrappers: same signatures, counted first.
-- ---------------------------------------------------------------------------

create function public.start_session(p_goal_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.hit_rate_limit('timer');
  return private.start_session_unlimited(p_goal_id);
end;
$$;

create function public.end_session()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.hit_rate_limit('timer');
  perform private.end_session_unlimited();
end;
$$;

create function public.resume_session()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.hit_rate_limit('timer');
  return private.resume_session_unlimited();
end;
$$;

create function public.set_resting(p_is_resting boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.hit_rate_limit('timer');
  perform private.set_resting_unlimited(p_is_resting);
end;
$$;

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
begin
  perform private.hit_rate_limit('goal_save');
  return private.save_goal_unlimited(p_title, p_visibility, p_group_ids, p_target_hours, p_deadline, p_goal_id);
end;
$$;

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
begin
  perform private.hit_rate_limit('goal_save');
  return private.save_group_goal_unlimited(p_group_id, p_title, p_target_hours, p_deadline);
end;
$$;

-- Returns null when no one has that username (was LDNOU), so the attempt still counts.
create function public.invite_to_group(p_group_id uuid, p_username text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.hit_rate_limit('invite');
  begin
    return private.invite_to_group_unlimited(p_group_id, p_username);
  exception when sqlstate 'LDNOU' then
    return null;
  end;
end;
$$;

create function public.reset_group_invite_link(p_group_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.hit_rate_limit('invite_link_reset');
  return private.reset_group_invite_link_unlimited(p_group_id);
end;
$$;

create function public.join_group_with_link(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.hit_rate_limit('invite_link_join');
  return private.join_group_with_link_unlimited(p_token);
end;
$$;

-- Returns null when no one has that username (was LDNOU), so the attempt still counts.
create function public.send_connection_request(p_username text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.hit_rate_limit('friend_request');
  begin
    return private.send_connection_request_unlimited(p_username);
  exception when sqlstate 'LDNOU' then
    return null;
  end;
end;
$$;

comment on function public.invite_to_group(uuid, text) is
  'Invites a user by username. Returns the invite id, or null when no one has that username.';
comment on function public.send_connection_request(text) is
  'Sends a friend request by username, or accepts theirs. Returns the connection id, or null when no one has that username.';

revoke all on function public.start_session(uuid) from public, anon;
revoke all on function public.end_session() from public, anon;
revoke all on function public.resume_session() from public, anon;
revoke all on function public.set_resting(boolean) from public, anon;
revoke all on function public.save_goal(text, text, uuid[], numeric, date, uuid) from public, anon;
revoke all on function public.save_group_goal(uuid, text, numeric, date) from public, anon;
revoke all on function public.invite_to_group(uuid, text) from public, anon;
revoke all on function public.reset_group_invite_link(uuid) from public, anon;
revoke all on function public.join_group_with_link(text) from public, anon;
revoke all on function public.send_connection_request(text) from public, anon;

grant execute on function public.start_session(uuid) to authenticated;
grant execute on function public.end_session() to authenticated;
grant execute on function public.resume_session() to authenticated;
grant execute on function public.set_resting(boolean) to authenticated;
grant execute on function public.save_goal(text, text, uuid[], numeric, date, uuid) to authenticated;
grant execute on function public.save_group_goal(uuid, text, numeric, date) to authenticated;
grant execute on function public.invite_to_group(uuid, text) to authenticated;
grant execute on function public.reset_group_invite_link(uuid) to authenticated;
grant execute on function public.join_group_with_link(text) to authenticated;
grant execute on function public.send_connection_request(text) to authenticated;

notify pgrst, 'reload schema';
