-- Lets the daily news job see WHICH shows people track (titles only, no names, emails or lists),
-- so it can look up news for every show on the site.
-- Paste into Supabase: SQL Editor -> New query -> Run.
create or replace function public.tracked_titles()
returns setof text
language sql
stable
security definer
set search_path = public
as $$ select distinct title from public.shows order by 1 $$;

revoke all on function public.tracked_titles() from public;
grant execute on function public.tracked_titles() to anon, authenticated;
