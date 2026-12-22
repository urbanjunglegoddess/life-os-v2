-- Narrow Supabase's default table grants on the dashboard tables.
-- Row level security already blocks these roles; this removes the unused
-- privileges as a second layer. No data changes.
revoke all on table public.notion_items, public.sync_runs from anon;
revoke all on all sequences in schema public from anon;
-- TRUNCATE ignores row level security; signed-in users never need it.
revoke truncate, references, trigger on table public.notion_items, public.sync_runs from authenticated;
