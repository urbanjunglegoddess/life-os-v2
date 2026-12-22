# Backup and recovery runbook

Goal: after a failed upgrade, bring back accounts, records and connections together, with nothing lost and nothing widened.

## Rehearsal (run any time, no secrets needed)

```bash
pnpm rehearse:recovery
```

`scripts/rehearse-recovery.sh` starts a throwaway local PostgreSQL. It never contacts Supabase and runs with every app token unset. It:

1. Builds a production-like database from `supabase/migrations/` and records the ledger.
2. Seeds two synthetic accounts: Notion items, sync runs, and life records written through `save_life`.
3. Backs up with `pg_dump`. App schema and data go into one dump; `auth.users` and the migration ledger are dumped as data only.
4. Encrypts the backup with AES-256 (`gpg --symmetric`), deletes the plaintext, and checks that no plaintext markers remain.
5. Restores into an isolated staging database **without running any migration file**.
6. Reconciles staging against production: row counts, a checksum of every row, the migration ledger, RLS flags, policies, grants and function security.
7. Checks that the second account can't see the first account's rows, the signed-out role is refused, and saves still work, all with no productivity app connected.
8. Simulates a failed upgrade (deletes rows, drops a column), rolls back by restoring the backup, and reconciles again.

CI runs it on every pull request.

### Evidence (2026-12-22, PostgreSQL 16.15)

```
staging matches production: counts, row checksums, ledger, RLS, policies, grants, functions
other account sees nothing; saves and completed state work; signed-out role is refused
simulated failed upgrade: rows deleted and a column dropped
rolled back to the backup: everything matches the pre-upgrade state
ledger already lists the reset migration, so a later migration push skips it instead of replaying it
Recovery rehearsal passed
```

**What the rehearsal caught:** a new Supabase project's default privileges grant everything to `anon` and `authenticated` on each restored table, and `pg_dump` only adds grants. A plain restore therefore leaves permissions wider than production. The restore below resets privileges and then replays exactly the backed-up ones.

## Real backup (before every upgrade)

You need the project's database connection string (Dashboard → Connect → *Session pooler*) and **`pg_dump` 17 or newer**, because production runs PostgreSQL 17. Keep the connection string out of the repo, chat and shell history.

```bash
export DB_URL='postgresql://…'   # session pooler URL, typed into the terminal
mkdir -p backup
pg_dump "$DB_URL" -Fc -n public -f backup/app.dump
pg_dump "$DB_URL" --data-only -t auth.users -t auth.identities -f backup/auth-data.sql
pg_dump "$DB_URL" -t supabase_migrations.schema_migrations -f backup/ledger.sql
tar -cf - backup | age -p -o life-os-$(date +%F).tar.age   # or gpg --symmetric --cipher-algo AES256
rm -rf backup
```

Store the `.age` file and its passphrase in two different places.

Supabase's own daily backups (Pro plan and up) are a second line of defence. They restore the whole project in place, so they can't be used for an isolated rehearsal.

## Restore into isolated staging

1. Create a **separate** Supabase project for staging. Never restore over production to test.
2. Decrypt the backup: `age -d life-os-….tar.age | tar -xf -`
3. Load Auth and the migration ledger first, then the app:

   ```bash
   psql "$STAGING_URL" -v ON_ERROR_STOP=1 -f backup/auth-data.sql
   psql "$STAGING_URL" -v ON_ERROR_STOP=1 -c "create schema if not exists supabase_migrations" -f backup/ledger.sql
   pg_restore -l backup/app.dump | grep -v ' SCHEMA - public ' > list
   pg_restore --exit-on-error -L list -d "$STAGING_URL" backup/app.dump
   ```

4. Reset privileges, then replay the backed-up ones:

   ```bash
   psql "$STAGING_URL" -c "revoke all on all tables in schema public from anon, authenticated;
     revoke all on all sequences in schema public from anon, authenticated;
     revoke all on all functions in schema public from public, anon, authenticated;"
   grep ' ACL ' list > acl
   pg_restore --exit-on-error -L acl -d "$STAGING_URL" backup/app.dump
   ```

5. Reconcile: run this in the SQL editor of **both** projects. Every number must match.

   ```sql
   select 'users', count(*) from auth.users
   union all select 'identities', count(*) from auth.identities
   union all select 'notion_items', count(*) from public.notion_items
   union all select 'sync_runs', count(*) from public.sync_runs
   union all select 'life_records', count(*) from public.life_records
   union all select 'life_changes', count(*) from public.life_changes
   union all select 'migrations', count(*) from supabase_migrations.schema_migrations
   union all select 'rls tables', count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and relrowsecurity
   union all select 'policies', count(*) from pg_policies where schemaname = 'public';
   ```
6. Point a preview deployment at staging, sign in as a real user and check records, the weekly view and the journal unlock.

## Roll back a failed upgrade

1. Roll back the app first: in Vercel, promote the previous production deployment.
2. If the data is damaged, restore the pre-upgrade backup into a **new** project (steps above), verify it, then switch the app's Supabase URL and key to it.
3. **Never replay `20261212174818_reset_for_life_dashboard`.** It drops tables. The restored ledger already lists it, so `supabase db push` skips it. If a ledger entry is ever missing, mark it applied instead of running it:

   ```bash
   supabase migration repair --status applied 20261212174818
   ```

4. Don't run `supabase db reset` against any project that holds real data.
