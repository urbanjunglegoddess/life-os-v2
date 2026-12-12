-- Remove the stock Supabase "user management" starter objects (unused, zero rows).
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();
drop table if exists public.profiles;

-- One row per sync attempt, for every connected source (notion, clickup, ...).
create table public.sync_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null,
  status text not null default 'running' check (status in ('running', 'success', 'error')),
  item_count integer not null default 0,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index sync_runs_user_source_started_idx
  on public.sync_runs (user_id, source, started_at desc);

-- Pages and data sources (databases) mirrored from Notion.
create table public.notion_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  object text not null check (object in ('page', 'data_source')),
  title text not null default '',
  url text not null,
  icon text,
  parent_type text,
  parent_id text,
  in_trash boolean not null default false,
  created_time timestamptz not null,
  last_edited_time timestamptz not null,
  synced_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index notion_items_user_edited_idx
  on public.notion_items (user_id, last_edited_time desc);
create index notion_items_user_parent_idx
  on public.notion_items (user_id, parent_id);

alter table public.sync_runs enable row level security;
alter table public.notion_items enable row level security;

create policy "Owner manages own sync runs" on public.sync_runs
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Owner manages own Notion items" on public.notion_items
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
