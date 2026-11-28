#!/bin/sh
# One-off: copy the Deen Squad database to a new, empty Postgres server and prove the copy is whole
# (28 Nov 2026, the move from San Francisco to Amsterdam). Run with the app in maintenance mode, so nothing
# is written while it copies. Run as a Railway service from this folder with the start command
# /usr/local/bin/move-db.sh.
#
# 1. Both servers answer; the new one is the same major version or newer, and has no tables of ours yet.
# 2. The role the row-level security uses (`authenticated`) is made on the new server (roles aren't in a dump).
# 3. pg_dump of the old database, pg_restore into the new one (stops on the first error).
# 4. Checks: every table's row count matches exactly, and the counts of tables with row-level security,
#    policies, functions, triggers and applied migrations match.
# Prints "MOVE CHECK PASSED" only if every check passed; otherwise exits non-zero and leaves the old
# database untouched (it is only ever read).
#
# Variables: OLD_DATABASE_URL, NEW_DATABASE_URL.
set -eu
export PGOPTIONS="-c client_min_messages=warning"
export PGCONNECT_TIMEOUT=30
LIMIT="${LIMIT:-1800}"
FILE="/tmp/deensquad-move.dump"
log() { echo "[move] $*"; }
trap 'code=$?; rm -f "$FILE"; [ "$code" -eq 0 ] || log "FAILED (exit $code). Nothing was changed on the old database."' EXIT

: "${OLD_DATABASE_URL:?OLD_DATABASE_URL is not set}"
: "${NEW_DATABASE_URL:?NEW_DATABASE_URL is not set}"
[ "$OLD_DATABASE_URL" != "$NEW_DATABASE_URL" ] || { log "old and new are the same database"; exit 1; }

q() { psql "$1" -v ON_ERROR_STOP=1 -Atc "$2"; }

log "checking both servers answer"
old_v="$(q "$OLD_DATABASE_URL" "show server_version_num")"
new_v="$(q "$NEW_DATABASE_URL" "show server_version_num")"
log "old server $old_v, new server $new_v"
[ $((new_v / 10000)) -ge $((old_v / 10000)) ] || { log "the new server is an older major version"; exit 1; }

ours="$(q "$NEW_DATABASE_URL" "select count(*) from pg_tables where schemaname in ('public','auth')")"
[ "$ours" -eq 0 ] || { log "the new database already has $ours tables in public/auth: refusing to copy over them"; exit 1; }

log "making the authenticated role on the new server"
psql "$NEW_DATABASE_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
end
$$;
grant authenticated to current_user;
SQL

log "dumping the old database"
timeout "$LIMIT" pg_dump --format=custom --no-owner --file="$FILE" "$OLD_DATABASE_URL"
log "dump: $(wc -c < "$FILE") bytes"

log "restoring into the new database"
timeout "$LIMIT" pg_restore --exit-on-error --no-owner --dbname="$NEW_DATABASE_URL" "$FILE"

log "comparing every table"
TABLES="$(q "$OLD_DATABASE_URL" "select format('%I.%I', schemaname, tablename) from pg_tables where schemaname in ('public','auth') order by 1")"
bad=""; total=0; n=0
for t in $TABLES; do
  a="$(q "$OLD_DATABASE_URL" "select count(*) from $t")"
  b="$(q "$NEW_DATABASE_URL" "select count(*) from $t" 2>/dev/null || echo missing)"
  n=$((n + 1))
  if [ "$a" != "$b" ]; then bad="$bad $t($a/$b)"; else total=$((total + a)); fi
done
log "tables: $n, rows: $total"
[ -z "$bad" ] || { log "row counts differ (old/new):$bad"; exit 1; }

same() {
  a="$(q "$OLD_DATABASE_URL" "$2")"; b="$(q "$NEW_DATABASE_URL" "$2")"
  log "$1: old $a, new $b"
  [ "$a" = "$b" ] || { log "$1 differ"; exit 1; }
}
same "tables with row-level security" "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public','auth') and c.relkind = 'r' and c.relrowsecurity"
same "policies" "select count(*) from pg_policies where schemaname in ('public','auth')"
same "functions" "select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public','auth')"
same "triggers" "select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public','auth') and not t.tgisinternal"
same "migrations applied" "select count(*) || ':' || coalesce(max(name), '') from public.schema_migrations"
same "grants to authenticated" "select count(*) from information_schema.role_table_grants where grantee = 'authenticated'"

log "MOVE CHECK PASSED"
