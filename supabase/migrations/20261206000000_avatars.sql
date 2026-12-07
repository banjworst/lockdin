-- Profile pictures (PRD 4.1, 5).
-- - profiles.avatar_path: the photo's path in the private "avatars" bucket, or null for
--   initials. Always inside the owner's own folder: <user id>/<file>.
-- - The bucket is private. Pages show photos through short-lived signed links, and a
--   signed link can only be made by someone allowed to read the file.
-- - Who can see a photo: exactly who can see the profile (you, group mates, and people
--   you're connected with, as in the profiles select policy). Never strangers.
-- - Only you can add, replace or remove files in your own folder.
--
-- Account deletion: Storage blocks deleting files with SQL (protect_objects_delete), so a
-- deleted account's photo must be removed through the Storage API by whatever deletes the
-- account. See docs/DECISIONS-PENDING.md.

alter table public.profiles add column avatar_path text;

alter table public.profiles add constraint profiles_avatar_path_own_folder
  check (avatar_path is null or (avatar_path like id::text || '/%' and length(avatar_path) <= 200));

comment on column public.profiles.avatar_path is
  'Path of the profile picture in the private avatars bucket (<user id>/<file>), or null for initials.';

-- ---------------------------------------------------------------------------
-- Bucket: private, small images only.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg', 'image/png', 'image/webp']);

-- The folder an avatar file is in, as the owner's id; null for anything malformed.
create function private.avatar_owner(object_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when (storage.foldername(object_name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then (storage.foldername(object_name))[1]::uuid
  end;
$$;

revoke all on function private.avatar_owner(text) from public, anon;
grant execute on function private.avatar_owner(text) to authenticated;

create policy "Avatars are visible to whoever can see the profile"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'avatars'
    and (
      private.avatar_owner(name) = (select auth.uid())
      or private.shares_group_with(private.avatar_owner(name))
      or private.can_see_via_connection(private.avatar_owner(name))
    )
  );

create policy "Users can add avatars in their own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and private.avatar_owner(name) = (select auth.uid()));

create policy "Users can replace avatars in their own folder"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and private.avatar_owner(name) = (select auth.uid()))
  with check (bucket_id = 'avatars' and private.avatar_owner(name) = (select auth.uid()));

create policy "Users can remove avatars in their own folder"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and private.avatar_owner(name) = (select auth.uid()));
