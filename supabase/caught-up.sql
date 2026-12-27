-- Adds the On standby list (stored as caughtup) to an existing database. New setups get it from schema.sql.
-- Paste into Supabase: SQL Editor -> New query -> Run. Safe to run more than once; no shows are changed.
alter table public.shows drop constraint if exists shows_list_check;
alter table public.shows add constraint shows_list_check check (list in ('watched','caughtup','watching','want','rec'));
