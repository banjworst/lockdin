-- Profiles: one row per auth user, holding their public identity and settings.
-- Visibility to other users (shared group or accepted connection) is added in the
-- step 3 migration. Until then, a user can only see and edit their own row.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text not null,
  timezone text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint profiles_username_key unique (username),
  -- Lowercase letters, digits, underscore; 3-20 chars. Mirrors lib/validation/profile.ts.
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$'),
  constraint profiles_display_name_length check (
    char_length(btrim(display_name)) between 1 and 50
  )
);

comment on table public.profiles is 'Public identity and settings for each auth user.';
comment on column public.profiles.timezone is 'IANA timezone name, used only to convert UTC times for display.';

-- Validates the timezone and keeps timestamps server-controlled.
-- A trigger (not a check constraint) because the timezone list lives in a catalog view.
create function public.profiles_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from pg_catalog.pg_timezone_names where name = new.timezone
  ) then
    raise exception 'Unknown timezone: %', new.timezone using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    new.created_at := now();
  else
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();

  return new;
end;
$$;

create trigger profiles_before_write
  before insert or update on public.profiles
  for each row execute function public.profiles_before_write();

-- Row-level security: enabled before any feature reads the table.
alter table public.profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "Users can create their own profile"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- No delete policy: profiles are removed by the cascade when the auth user is deleted.

-- Explicit grants: signed-out visitors get nothing; signed-in users get only what
-- the policies above further restrict.
revoke all on public.profiles from anon;
revoke all on public.profiles from authenticated;
grant select, insert, update on public.profiles to authenticated;
