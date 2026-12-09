-- Phase 2 step 3: proof-of-work photos (PRD 4.6, 5).
-- - sessions.photo_path: an optional photo attached to a finished session, in the private
--   "proofs" bucket at <user id>/<session id>-<timestamp>.jpg.
-- - Who can see it: the owner, and the group the session was logged to: members of a
--   group its goal is shared to (individual mode), or of the group whose common goal it is,
--   while both people are in that group. Never friends through a Friends goal, never public.
-- - Only the owner attaches, replaces or removes a photo, and only on a finished session.
--
-- Deletion: Storage blocks deleting files with SQL, so deleting a goal or an account must
-- remove its proof files through the Storage API (the app does this; see the actions).

alter table public.sessions add column photo_path text;

alter table public.sessions add constraint sessions_photo_path_own
  check (
    photo_path is null
    or (photo_path like user_id::text || '/' || id::text || '-%' and length(photo_path) <= 200)
  );

comment on column public.sessions.photo_path is
  'Proof-of-work photo in the private proofs bucket (<user id>/<session id>-<ts>.jpg), or null.';

-- ---------------------------------------------------------------------------
-- Bucket
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proofs', 'proofs', false, 3145728, array['image/jpeg']);

-- Whether the caller may see the proof photo of a session by `session_user_id` on `session_goal_id`.
create function private.can_see_proof(session_user_id uuid, session_goal_id uuid)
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
          -- A group's common goal: you and the owner are both in that group.
          (
            g.group_id is not null
            and private.is_group_member(g.group_id)
            and exists (
              select 1 from public.group_members m
              where m.group_id = g.group_id and m.user_id = session_user_id
            )
          )
          -- A personal goal shared to a group in individual mode that you are both in.
          or (
            g.user_id = session_user_id
            and g.visibility in ('groups', 'friends')
            and exists (
              select 1
              from public.goal_groups gg
              join public.groups grp on grp.id = gg.group_id and grp.goal_mode = 'individual'
              join public.group_members me on me.group_id = gg.group_id and me.user_id = (select auth.uid())
              join public.group_members owner on owner.group_id = gg.group_id and owner.user_id = session_user_id
              where gg.goal_id = g.id
            )
          )
        )
    );
$$;

revoke all on function private.can_see_proof(uuid, uuid) from public, anon;
grant execute on function private.can_see_proof(uuid, uuid) to authenticated;

create policy "Proof photos are visible to the owner and the session's group"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'proofs'
    and (
      private.avatar_owner(name) = (select auth.uid())
      or exists (
        select 1 from public.sessions s
        where s.photo_path = name and private.can_see_proof(s.user_id, s.goal_id)
      )
    )
  );

create policy "Users can add proof photos in their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'proofs' and private.avatar_owner(name) = (select auth.uid()));

create policy "Users can remove proof photos in their own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'proofs' and private.avatar_owner(name) = (select auth.uid()));

create index sessions_photo_path_idx on public.sessions (photo_path) where photo_path is not null;

-- ---------------------------------------------------------------------------
-- Attach, replace or remove a photo
-- ---------------------------------------------------------------------------

-- Sets (or with no path, clears) the photo on one of the caller's finished sessions, and
-- returns the path it replaced so the app can delete that file. LDSNF: no such finished
-- session of yours. LDPTH: the path isn't one of this session's files.
create function public.set_session_photo(p_session_id uuid, p_path text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_user();
  previous text;
begin
  select photo_path into previous
  from public.sessions
  where id = p_session_id and user_id = uid and ended_at is not null
  for update;
  if not found then
    raise exception 'Session not found' using errcode = 'LDSNF';
  end if;
  if p_path is not null and p_path !~ ('^' || uid::text || '/' || p_session_id::text || '-[0-9]{10,16}\.jpg$') then
    raise exception 'Not a photo of this session' using errcode = 'LDPTH';
  end if;
  update public.sessions set photo_path = p_path where id = p_session_id;
  return previous;
end;
$$;

revoke all on function public.set_session_photo(uuid, text) from public, anon;
grant execute on function public.set_session_photo(uuid, text) to authenticated;
