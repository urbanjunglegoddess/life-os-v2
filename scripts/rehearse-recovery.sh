#!/usr/bin/env bash
# Recovery rehearsal: build a production-like database from the migrations,
# back it up, encrypt the backup, restore it into an isolated staging database
# without running any migration, reconcile it, then rehearse a rollback after a
# failed upgrade. Uses a throwaway local PostgreSQL cluster and synthetic users
# only: it never connects to Supabase and needs no Notion or other app tokens.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$PWD
unset NOTION_TOKEN OWNER_EMAIL CLICKUP_TOKEN AIRTABLE_TOKEN || true

PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}
[ -x "$PGBIN/initdb" ] || { echo "PostgreSQL server binaries not found; set PGBIN" >&2; exit 1; }
command -v gpg >/dev/null || { echo "gpg is required" >&2; exit 1; }

WORK=$(mktemp -d)
chmod 755 "$WORK"
PORT=${PORT:-54329}
RUN=()
# PostgreSQL refuses to run as root; use the postgres OS user when needed.
if [ "$(id -u)" = 0 ]; then RUN=(runuser -u postgres --); chown postgres "$WORK"; fi
export PGHOST=$WORK PGPORT=$PORT PGUSER=postgres
cleanup() { "${RUN[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

step() { printf '\n== %s\n' "$*"; }
q() { "${RUN[@]}" "$PGBIN/psql" -X -q -v ON_ERROR_STOP=1 -At -d "$1" -c "$2"; }
qf() { "${RUN[@]}" "$PGBIN/psql" -X -q -v ON_ERROR_STOP=1 -d "$1" -f "$2" >/dev/null; }

step "Start an isolated PostgreSQL $("$PGBIN/postgres" --version | awk '{print $3}') cluster"
"${RUN[@]}" "$PGBIN/initdb" -D "$WORK/data" -U postgres -A trust >/dev/null
"${RUN[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -l "$WORK/log" -w \
  -o "-k $WORK -p $PORT -c listen_addresses=''" start >/dev/null
q postgres "create role anon nologin; create role authenticated nologin;"

# What a new Supabase project already provides: Auth schema, auth.uid(),
# the migration ledger and default grants to the API roles.
cat > "$WORK/platform.sql" <<'SQL'
create schema auth;
create table auth.users(id uuid primary key, email text unique);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
create schema supabase_migrations;
create table supabase_migrations.schema_migrations(version text primary key, name text);
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
SQL
chmod 644 "$WORK/platform.sql"

step "Build production from the migrations, in ledger order"
q postgres "create database prod"
qf prod "$WORK/platform.sql"
for f in supabase/migrations/*.sql; do
  base=$(basename "$f" .sql); v=${base%%_*}; n=${base#*_}
  cp "$f" "$WORK/m.sql"; chmod 644 "$WORK/m.sql"
  qf prod "$WORK/m.sql"
  q prod "insert into supabase_migrations.schema_migrations values ('$v','$n')"
  echo "applied $v $n"
done

step "Seed two synthetic accounts"
A=$(cat /proc/sys/kernel/random/uuid); B=$(cat /proc/sys/kernel/random/uuid)
q prod "insert into auth.users values ('$A','a@example.test'),('$B','b@example.test')"
q prod "insert into public.sync_runs(user_id,source,status,item_count) values ('$A','notion','success',3),('$B','notion','error',0)"
q prod "insert into public.notion_items(user_id,id,object,title,url,created_time,last_edited_time) select '$A','page-'||g,'page','Page '||g,'https://notion.example/'||g,now(),now() from generate_series(1,3) g"
q prod "insert into public.notion_items(user_id,id,object,title,url,created_time,last_edited_time) values ('$B','db-1','data_source','Database','https://notion.example/db',now(),now())"
as_user() { # $1 db, $2 user id, $3 sql
  q "$1" "begin; set local role authenticated; set local request.jwt.claim.sub='$2'; $3; commit;"; }
rec() { printf '{"id":"%s","kind":"%s","title":"%s","hub":"%s","status":"%s","data":{},"version":%s}' "$@"; }
R1=$(cat /proc/sys/kernel/random/uuid); R2=$(cat /proc/sys/kernel/random/uuid); R3=$(cat /proc/sys/kernel/random/uuid)
as_user prod "$A" "select public.save_life(gen_random_uuid(), '[$(rec "$R1" Action 'Pay rent' Control open 0),$(rec "$R2" Note 'Ideas' Memory open 0)]')" >/dev/null
as_user prod "$A" "select public.save_life(gen_random_uuid(), '[$(rec "$R1" Action 'Pay rent' Control done 1)]')" >/dev/null
as_user prod "$B" "select public.save_life(gen_random_uuid(), '[$(rec "$R3" Goal 'Run 5k' Lifestyle open 0)]')" >/dev/null

# Row counts plus an order-independent checksum of every row, per table.
cat > "$WORK/reconcile.sql" <<'SQL'
select t, n, h from (
  select 'auth.users' t, count(*) n, md5(coalesce(string_agg(x::text, '|' order by x::text), '')) h from auth.users x
  union all select 'notion_items', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.notion_items x
  union all select 'sync_runs', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.sync_runs x
  union all select 'life_records', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.life_records x
  union all select 'life_changes', count(*), md5(coalesce(string_agg(x::text, '|' order by x::text), '')) from public.life_changes x
  union all select 'migration ledger', count(*), string_agg(version, ',' order by version) from supabase_migrations.schema_migrations
  union all select 'rls tables', count(*), string_agg(relname, ',' order by relname) from pg_class where relnamespace='public'::regnamespace and relkind='r' and relrowsecurity
  union all select 'policies', count(*), md5(string_agg(polrelid::regclass::text||polname||polcmd::text||coalesce(pg_get_expr(polqual,polrelid),''), '|' order by polrelid::regclass::text, polname)) from pg_policy where polrelid::regclass::text not like 'auth.%'
  union all select 'grants', count(*), md5(string_agg(table_name||grantee||privilege_type, '|' order by table_name, grantee, privilege_type)) from information_schema.role_table_grants where table_schema='public' and grantee in ('anon','authenticated')
  union all select 'functions', count(*), string_agg(proname||':'||case when prosecdef then 'definer' else 'invoker' end, ',' order by proname) from pg_proc where pronamespace='public'::regnamespace
) s order by t
SQL
chmod 644 "$WORK/reconcile.sql"
reconcile() { "${RUN[@]}" "$PGBIN/psql" -X -q -v ON_ERROR_STOP=1 -At -F ' | ' -d "$1" -f "$WORK/reconcile.sql"; }
reconcile prod > "$WORK/before.txt"
cat "$WORK/before.txt"

step "Back up and encrypt"
mkdir "$WORK/backup"; chmod 777 "$WORK/backup"
"${RUN[@]}" "$PGBIN/pg_dump" -d prod -Fc -n public -f "$WORK/backup/app.dump"
"${RUN[@]}" "$PGBIN/pg_dump" -d prod --data-only -t auth.users -t supabase_migrations.schema_migrations -f "$WORK/backup/platform-data.sql"
head -c 32 /dev/urandom | base64 > "$WORK/key"; chmod 600 "$WORK/key"
tar -C "$WORK/backup" -cf - . | gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$WORK/key" \
  --symmetric --cipher-algo AES256 -o "$WORK/backup.tar.gpg"
rm -rf "$WORK/backup"
if grep -qa -e PGDMP -e 'a@example.test' "$WORK/backup.tar.gpg"; then echo "FAIL: backup is not encrypted" >&2; exit 1; fi
echo "encrypted backup: $(wc -c < "$WORK/backup.tar.gpg") bytes, AES-256, no plaintext markers"

restore() { # $1 target database. Runs no migration files.
  q postgres "create database $1"
  qf "$1" "$WORK/platform.sql"
  rm -rf "$WORK/restore"; mkdir "$WORK/restore"
  gpg --batch --quiet --pinentry-mode loopback --passphrase-file "$WORK/key" -d "$WORK/backup.tar.gpg" | tar -C "$WORK/restore" -xf -
  chmod -R a+rX "$WORK/restore"
  qf "$1" "$WORK/restore/platform-data.sql"
  # The target already has a public schema (as every Supabase project does).
  "${RUN[@]}" "$PGBIN/pg_restore" -l "$WORK/restore/app.dump" | grep -v ' SCHEMA - public ' > "$WORK/restore/list"
  "${RUN[@]}" "$PGBIN/pg_restore" --exit-on-error -L "$WORK/restore/list" -d "$1" "$WORK/restore/app.dump"
  # Supabase's default privileges grant everything to the API roles on each
  # restored table, and the dump only adds grants. Reset, then replay exactly
  # the privileges that were backed up.
  q "$1" "revoke all on all tables in schema public from anon, authenticated;
          revoke all on all sequences in schema public from anon, authenticated;
          revoke all on all functions in schema public from public, anon, authenticated;"
  grep -E ' ACL ' "$WORK/restore/list" > "$WORK/restore/acl" || true
  "${RUN[@]}" "$PGBIN/pg_restore" --exit-on-error -L "$WORK/restore/acl" -d "$1" "$WORK/restore/app.dump"
  rm -rf "$WORK/restore"
}

step "Restore into isolated staging (no migrations replayed)"
restore staging
reconcile staging > "$WORK/staging.txt"
diff -u "$WORK/before.txt" "$WORK/staging.txt" && echo "staging matches production: counts, row checksums, ledger, RLS, policies, grants, functions"

step "Check isolation and the core workflow on staging, with no productivity apps connected"
[ "$(as_user staging "$B" "select count(*) from public.life_records where owner_id='$A'")" = 0 ]
[ "$(as_user staging "$B" "select count(*) from public.notion_items where user_id='$A'")" = 0 ]
[ "$(as_user staging "$A" "select count(*) from public.life_records")" = 2 ]
R4=$(cat /proc/sys/kernel/random/uuid)
as_user staging "$A" "select public.save_life(gen_random_uuid(), '[$(rec "$R4" Action 'After restore' Productivity open 0)]')" >/dev/null
[ "$(as_user staging "$A" "select status from public.life_records where id='$R1'")" = done ]
if q staging "begin; set local role anon; select count(*) from public.notion_items; commit;" >/dev/null 2>&1; then
  echo "FAIL: anon can read notion_items" >&2; exit 1; fi
echo "other account sees nothing; saves and completed state work; signed-out role is refused"

step "Rehearse a failed upgrade and roll back"
q prod "delete from public.life_records where status='open'"
q prod "alter table public.life_records drop column data"
echo "simulated failed upgrade: rows deleted and a column dropped"
q postgres "alter database prod rename to prod_failed"
restore prod
reconcile prod > "$WORK/after.txt"
diff -u "$WORK/before.txt" "$WORK/after.txt" && echo "rolled back to the backup: everything matches the pre-upgrade state"
grep -q '^migration ledger | 3 | 20261212174818,20261221120807,20261222130000$' "$WORK/after.txt"
echo "ledger already lists the reset migration, so a later migration push skips it instead of replaying it"

printf '\nRecovery rehearsal passed\n'
