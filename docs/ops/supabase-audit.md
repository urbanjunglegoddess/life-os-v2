# Supabase audit: life-os-v2

Audited 2026-12-22 against project `fmxnusymlpwxrfvidqdx` (PostgreSQL 17, us-west-2) for issue #24. Only structure and row counts were read. No record contents were viewed.

## Migrations

| Remote ledger version | Name | Repo file | Matches |
|---|---|---|---|
| 20261212174818 | reset_for_life_dashboard | `20261212174818_reset_for_life_dashboard.sql` | yes |
| 20261221120807 | life | was `20261221000000_life.sql`, renamed to `20261221120807_life.sql` | identical contents (md5 `b23e1462…`) |
| — | tighten_grants | `20261222130000_tighten_grants.sql` (new, this PR) | not applied yet |

The name mismatch on `life` made the **Supabase Preview** check fail on main, and the Supabase main branch shows `MIGRATIONS_FAILED`. Renaming the file fixes both. The reset migration drops starter objects and creates tables without `if not exists`, so it must **never be replayed** against a populated database. See [recovery.md](recovery.md).

## Ownership and roles

- All four public tables are owned by `postgres`.
- `public.save_life` is `SECURITY DEFINER` (owner `postgres`) with an empty `search_path`. Execute is granted to `authenticated` only (`anon`: no).
- The Supabase security advisor flags `save_life` as callable by signed-in users. **Accepted:** it is the app's only write path and it scopes every write to `auth.uid()`.

## Row level security

| Table | RLS | Policy | Roles | Rule |
|---|---|---|---|---|
| notion_items | on | Owner manages own Notion items (all) | authenticated | `auth.uid() = user_id` |
| sync_runs | on | Owner manages own sync runs (all) | authenticated | `auth.uid() = user_id` |
| life_records | on | my_records (select) | authenticated | `owner_id = auth.uid()` |
| life_changes | on | my_history (select) | authenticated | `owner_id = auth.uid()` |

## Table grants

- `life_records` and `life_changes`: `authenticated` has SELECT only; `anon` has nothing.
- `notion_items` and `sync_runs` still carry Supabase's default full grants to **both** `anon` and `authenticated`, including TRUNCATE (which ignores RLS). The API doesn't expose TRUNCATE and RLS blocks `anon`, so nothing is exposed today. `20261222130000_tighten_grants.sql` removes these permissions as a second layer of protection.

## Auth

- 1 user, email confirmed.
- **Leaked-password protection is off** (advisor warning). Tracked in #13.
- Site URL and redirect URLs for the live domain still need setting. Tracked in #11.
- Auth settings (providers, SMTP, rate limits) aren't readable from the tools used here. Check them in the dashboard under **Authentication → Sign In / Providers** and **Emails**.

## Storage

- Bucket `avatars` (private, no size or type limit, **0 objects**) is left over from the original starter. Nothing in the app uses Storage.
- **Finding:** policy *"Anyone can upload an avatar."* lets the `PUBLIC` role (including signed-out visitors holding the public key) upload into that bucket. Policy *"Avatar images are publicly accessible."* also targets `PUBLIC`.
- A migration can't change this: `storage.objects` belongs to `supabase_storage_admin`, which `postgres` can't act as. **Fix in the dashboard:** Storage → Policies → delete both avatar policies, or delete the empty `avatars` bucket.

## Data volume (row counts)

| Table | Rows |
|---|---|
| auth.users | 1 |
| notion_items | 5,104 |
| sync_runs | 2 |
| life_records | 0 |
| life_changes | 0 |
| storage.objects | 0 |

`notion_items` still holds database rows from before #8 and #10. The next Notion sync clears them.
