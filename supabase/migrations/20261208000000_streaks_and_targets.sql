-- Phase 2 step 2: streaks and weekly targets (PRD 4.9; decisions P1-P3 in docs/DECISIONS-PENDING.md).
--
-- 1. weekly_targets: one weekly hour target per person, across all goals. Its own table,
--    owner-only, because group mates can read profile rows and a target is personal.
-- 2. resting_periods: when someone was Resting. user_statuses only holds the current state;
--    a streak needs to know which past days were Resting (they pause a streak, not break it).
--    Recorded by a trigger on user_statuses, so every way of changing status is covered.
-- 3. my_streak_days(): the caller's days with logged time and their Resting days, on their
--    own calendar. The streak itself is counted in lib/progress/streak.ts.

-- ---------------------------------------------------------------------------
-- 1. Weekly target
-- ---------------------------------------------------------------------------

create table public.weekly_targets (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  target_hours numeric(5, 2) not null,
  updated_at timestamptz not null default now(),

  constraint weekly_targets_range check (target_hours > 0 and target_hours <= 168)
);

comment on table public.weekly_targets is
  'A person''s weekly hour target across all goals. Only the owner can see or change it.';

alter table public.weekly_targets enable row level security;

create policy "Users can read their own weekly target"
  on public.weekly_targets for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can set their own weekly target"
  on public.weekly_targets for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can change their own weekly target"
  on public.weekly_targets for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can remove their own weekly target"
  on public.weekly_targets for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.weekly_targets from anon, authenticated;
grant select, insert, update, delete on table public.weekly_targets to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Resting periods
-- ---------------------------------------------------------------------------

create table public.resting_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  -- Null while still Resting.
  ended_at timestamptz,

  constraint resting_periods_order check (ended_at is null or ended_at >= started_at)
);

-- At most one open period per person.
create unique index resting_periods_one_open_idx on public.resting_periods (user_id) where ended_at is null;
create index resting_periods_user_started_idx on public.resting_periods (user_id, started_at);

comment on table public.resting_periods is
  'When each person was Resting. Written only by the user_statuses trigger; only the owner can read theirs.';

alter table public.resting_periods enable row level security;

create policy "Users can read their own resting periods"
  on public.resting_periods for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.resting_periods from anon, authenticated;
grant select on table public.resting_periods to authenticated;

-- Opens a period when someone starts Resting and closes it when they stop.
create function private.record_resting_period()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  was_resting boolean := tg_op = 'UPDATE' and old.state = 'resting';
  is_resting boolean := new.state = 'resting';
begin
  if is_resting and not was_resting then
    insert into public.resting_periods (user_id, started_at)
    values (new.user_id, new.updated_at)
    on conflict do nothing;
  elsif was_resting and not is_resting then
    update public.resting_periods
    set ended_at = greatest(started_at, new.updated_at)
    where user_id = new.user_id and ended_at is null;
  end if;
  return null;
end;
$$;

revoke all on function private.record_resting_period() from public, anon, authenticated;

create trigger user_statuses_record_resting
  after insert or update of state on public.user_statuses
  for each row execute function private.record_resting_period();

-- Anyone Resting right now gets an open period from when their status last changed.
insert into public.resting_periods (user_id, started_at)
select user_id, updated_at from public.user_statuses where state = 'resting';

-- ---------------------------------------------------------------------------
-- 3. Streak days
-- ---------------------------------------------------------------------------

-- The caller's calendar days (in their own timezone) with time from a finished session
-- ('active'), and days any part of which they were Resting ('resting'). A day can be both.
-- Runs as the caller: row-level security already limits both tables to their own rows here.
create function public.my_streak_days()
returns table (day date, kind text)
language sql
stable
security invoker
set search_path = ''
as $$
  with me as (
    select p.id, p.timezone from public.profiles p where p.id = (select auth.uid())
  )
  select distinct d::date, 'active'
  from me
  join public.session_stretches st on st.user_id = me.id
  join public.sessions s on s.id = st.session_id and s.ended_at is not null
  cross join lateral generate_series(
    (st.started_at at time zone me.timezone)::date,
    (st.ended_at at time zone me.timezone)::date,
    interval '1 day'
  ) d
  union
  select distinct d::date, 'resting'
  from me
  join public.resting_periods r on r.user_id = me.id
  cross join lateral generate_series(
    (r.started_at at time zone me.timezone)::date,
    (coalesce(r.ended_at, now()) at time zone me.timezone)::date,
    interval '1 day'
  ) d
  order by 1;
$$;

revoke all on function public.my_streak_days() from public, anon;
grant execute on function public.my_streak_days() to authenticated;
