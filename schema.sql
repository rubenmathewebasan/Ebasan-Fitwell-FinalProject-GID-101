-- fitwell · Supabase schema. Run this once in Supabase → SQL Editor → New query → Run.

-- 1) Tables ---------------------------------------------------------------
create table if not exists public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  full_name       text not null default '',
  fitness_level   text not null default 'Beginner' check (fitness_level in ('Beginner','Intermediate','Advanced')),
  daily_goal_min  int  not null default 30 check (daily_goal_min between 5 and 180),
  onboarded       boolean not null default false,
  weight_start_kg  numeric(5,1) check (weight_start_kg  is null or weight_start_kg  between 20 and 400),
  weight_now_kg    numeric(5,1) check (weight_now_kg    is null or weight_now_kg    between 20 and 400),
  weight_target_kg numeric(5,1) check (weight_target_kg is null or weight_target_kg between 20 and 400),
  created_at      timestamptz not null default now()
);

create table if not exists public.workouts (
  id            bigint generated always as identity primary key,
  title         text not null,
  category      text not null check (category in ('Yoga','HIIT','Running','Strength')),
  level         text not null check (level in ('Beginner','Intermediate','Advanced')),
  duration_min  int  not null check (duration_min > 0),
  calories      int  not null check (calories >= 0)
);

create table if not exists public.workout_logs (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references auth.users(id) on delete cascade default auth.uid(),
  workout_id    bigint references public.workouts(id) on delete set null,
  duration_sec  int not null check (duration_sec > 0),
  calories      int not null default 0,
  avg_hr        int,
  completed_at  timestamptz not null default now()
);
create index if not exists workout_logs_user_time on public.workout_logs (user_id, completed_at desc);

-- 2) Row Level Security: every user sees and changes only their own rows ----
alter table public.profiles     enable row level security;
alter table public.workouts     enable row level security;
alter table public.workout_logs enable row level security;

drop policy if exists "profiles: read own"   on public.profiles;
drop policy if exists "profiles: insert own" on public.profiles;
drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: read own"   on public.profiles for select to authenticated using (auth.uid() = id);
create policy "profiles: insert own" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "profiles: update own" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "workouts: read all" on public.workouts;
create policy "workouts: read all" on public.workouts for select to authenticated using (true);

drop policy if exists "logs: read own"   on public.workout_logs;
drop policy if exists "logs: insert own" on public.workout_logs;
drop policy if exists "logs: delete own" on public.workout_logs;
create policy "logs: read own"   on public.workout_logs for select to authenticated using (auth.uid() = user_id);
create policy "logs: insert own" on public.workout_logs for insert to authenticated with check (auth.uid() = user_id);
create policy "logs: delete own" on public.workout_logs for delete to authenticated using (auth.uid() = user_id);

-- 3) Create a profile automatically when someone signs up --------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4) Starter workouts --------------------------------------------------------
insert into public.workouts (title, category, level, duration_min, calories)
select * from (values
  ('Morning Yoga Basics',  'Yoga',     'Beginner',     20, 110),
  ('Evening Stretch Flow', 'Yoga',     'Beginner',     15,  70),
  ('Power Vinyasa',        'Yoga',     'Intermediate', 30, 190),
  ('HIIT Burn',            'HIIT',     'Intermediate', 25, 280),
  ('Quick HIIT Starter',   'HIIT',     'Beginner',     15, 150),
  ('5K Run Prep',          'Running',  'Beginner',     25, 250),
  ('Tempo Run',            'Running',  'Advanced',     40, 450),
  ('Core Strength',        'Strength', 'Intermediate', 20, 180),
  ('Full Body Strength',   'Strength', 'Advanced',     35, 360)
) as v(title, category, level, duration_min, calories)
where not exists (select 1 from public.workouts);

-- If you already ran an earlier version of this file, add the new columns with:
-- alter table public.profiles add column if not exists weight_start_kg numeric(5,1), add column if not exists weight_now_kg numeric(5,1), add column if not exists weight_target_kg numeric(5,1);
