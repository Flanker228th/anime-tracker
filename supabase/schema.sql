-- 228th Anime Tracker database setup.
-- Paste this whole file into Supabase: SQL Editor -> New query -> Run.

create table if not exists public.shows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  list text not null default 'watched' check (list in ('watched','watching','want','rec')),
  dub text not null default 'unknown' check (dub in ('yes','partial','no','unknown')),
  status text not null default 'completed' check (status in ('completed','ongoing','announced','nonews')),
  platform text default '',
  notes text default '',
  reason text default '',
  scores jsonb not null default '{}'::jsonb,
  seasons jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists shows_user_idx on public.shows(user_id);

alter table public.shows enable row level security;

-- Each person can only see and change their own shows.
drop policy if exists "own shows select" on public.shows;
drop policy if exists "own shows insert" on public.shows;
drop policy if exists "own shows update" on public.shows;
drop policy if exists "own shows delete" on public.shows;
create policy "own shows select" on public.shows for select using (auth.uid() = user_id);
create policy "own shows insert" on public.shows for insert with check (auth.uid() = user_id);
create policy "own shows update" on public.shows for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own shows delete" on public.shows for delete using (auth.uid() = user_id);

-- Let signed-in users reach the table through the API (needed if automatic grants were turned off).
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.shows to authenticated;
revoke all on public.shows from anon;
