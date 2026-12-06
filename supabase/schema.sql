-- Rachid Robalos: run this once in the Supabase SQL editor (Dashboard → SQL Editor → New query → Run).

-- All the site's data: reservations, closed days, catch board, best catches.
create table if not exists public.rr_docs (
  coll        text        not null,              -- reservations | blockedDays | fish | bestCatches | meta
  id          text        not null,
  data        jsonb       not null,
  updated_at  timestamptz not null default now(),
  primary key (coll, id)
);

-- Locked: nobody can read or write this table from a browser.
-- Only the site's server can, with the secret "service role" key.
alter table public.rr_docs enable row level security;

-- New Supabase projects no longer open new tables to the API by themselves:
-- give access to the server's secret key only (not to visitors' browsers).
grant usage on schema public to service_role;
grant all on table public.rr_docs to service_role;
revoke all on table public.rr_docs from anon, authenticated;

-- Photos uploaded from the captain's area (public to read, like any image on the site).
insert into storage.buckets (id, name, public)
values ('uploads', 'uploads', true)
on conflict (id) do update set public = true;
