#!/usr/bin/env bash
#
# Backup/restore drill — proves a dump can actually be restored, and measures
# how long it takes. An untested backup is not a backup, and an RTO you have
# not measured is a guess.
#
# Usage:
#   scripts/backup-restore-drill.sh [SOURCE_URL]
#
# Environment:
#   SOURCE_URL          database to drill (default: local docker ielts_cbt_test)
#   ADMIN_URL           connection used to CREATE/DROP the restore target
#   RESTORE_DB          name of the throwaway restore target (must contain "drill")
#   PG_DOCKER_IMAGE     run pg_dump/pg_restore from this image instead of $PATH
#                       (needed when the local client is older than the server)
#
# The drill never writes to the source. It dumps, restores into a SEPARATE
# throwaway database, compares, and drops the throwaway.

set -euo pipefail

SOURCE_URL="${1:-${SOURCE_URL:-postgresql://ielts:ielts@localhost:5435/ielts_cbt_test}}"
ADMIN_URL="${ADMIN_URL:-postgresql://ielts:ielts@localhost:5435/postgres}"
RESTORE_DB="${RESTORE_DB:-ielts_drill_restore}"
PG_DOCKER_IMAGE="${PG_DOCKER_IMAGE:-}"

OUT_DIR="$(mktemp -d)"
DUMP_FILE="$OUT_DIR/drill.dump"
trap 'rm -rf "$OUT_DIR"' EXIT

if [[ "$RESTORE_DB" != *drill* ]]; then
  echo "RESTORE_DB must contain 'drill' — refusing to overwrite '$RESTORE_DB'." >&2
  exit 1
fi

# --- client plumbing -------------------------------------------------------
# A pg_dump older than the server refuses to run. That is the trap the README
# already notes for Neon (PG18), so check it up front with a clear message.
host_to_container() { sed -e 's#@localhost:#@host.docker.internal:#' -e 's#@127\.0\.0\.1:#@host.docker.internal:#'; }

if [[ -n "$PG_DOCKER_IMAGE" ]]; then
  pg_dump_cmd()    { docker run --rm -v "$OUT_DIR:/backup" "$PG_DOCKER_IMAGE" pg_dump "$@"; }
  pg_restore_cmd() { docker run --rm -v "$OUT_DIR:/backup" "$PG_DOCKER_IMAGE" pg_restore "$@"; }
  psql_cmd()       { docker run --rm -i "$PG_DOCKER_IMAGE" psql "$@"; }
  DUMP_PATH="/backup/drill.dump"
  SRC="$(printf '%s' "$SOURCE_URL" | host_to_container)"
  ADM="$(printf '%s' "$ADMIN_URL" | host_to_container)"
else
  pg_dump_cmd()    { pg_dump "$@"; }
  pg_restore_cmd() { pg_restore "$@"; }
  psql_cmd()       { psql "$@"; }
  DUMP_PATH="$DUMP_FILE"
  SRC="$SOURCE_URL"
  ADM="$ADMIN_URL"

  # awk, not head: XAMPP (and some other installs) put an unrelated 'head' on
  # PATH ahead of coreutils, which silently breaks the version check.
  client_major="$(pg_dump --version | grep -oE '[0-9]+' | awk 'NR==1{print; exit}')"
  server_major="$(psql "$SOURCE_URL" -tAc 'SHOW server_version' | cut -d. -f1)"
  if (( client_major < server_major )); then
    cat >&2 <<MSG
pg_dump is version $client_major but the server is $server_major.
An older client cannot dump a newer server. Re-run with a matching client:

  PG_DOCKER_IMAGE=postgres:${server_major}-alpine $0 "$SOURCE_URL"
MSG
    exit 1
  fi
fi

RESTORE_URL="$(printf '%s' "$ADM" | sed "s#/postgres\$#/$RESTORE_DB#")"

# --- fingerprint -----------------------------------------------------------
# Row counts per table are what we compare before and after. A restore that
# "succeeds" while silently losing rows is the failure mode worth catching.
fingerprint() {
  psql_cmd "$1" -tA -F' ' -c "
    SELECT relname, n_live_tup
    FROM pg_stat_user_tables
    ORDER BY relname;
  " 2>/dev/null | sed '/^$/d'
}

echo "=== Backup / restore drill ==="
echo "source      : ${SOURCE_URL%%\?*}"
echo "restore into: $RESTORE_DB"
echo "client      : ${PG_DOCKER_IMAGE:-local $PATH pg_dump}"
echo

psql_cmd "$SRC" -tAc 'ANALYZE' >/dev/null 2>&1 || true
before="$(fingerprint "$SRC")"
src_tables="$(printf '%s\n' "$before" | wc -l | tr -d ' ')"
echo "source has $src_tables tables"

# --- 1. dump ---------------------------------------------------------------
echo
echo "[1/4] dumping..."
t0=$(date +%s)
pg_dump_cmd "$SRC" --no-owner --no-acl -Fc -f "$DUMP_PATH"
t1=$(date +%s)
dump_secs=$(( t1 - t0 ))
dump_size="$(du -h "$DUMP_FILE" | cut -f1 | tr -d ' ')"
echo "      done in ${dump_secs}s  (${dump_size})"

# --- 2. recreate target ----------------------------------------------------
echo "[2/4] recreating $RESTORE_DB (simulating total loss)..."
psql_cmd "$ADM" -q -c "DROP DATABASE IF EXISTS \"$RESTORE_DB\" WITH (FORCE);" >/dev/null
psql_cmd "$ADM" -q -c "CREATE DATABASE \"$RESTORE_DB\";" >/dev/null

# --- 3. restore ------------------------------------------------------------
echo "[3/4] restoring..."
t2=$(date +%s)
pg_restore_cmd --no-owner --no-acl --dbname "$RESTORE_URL" "$DUMP_PATH"
t3=$(date +%s)
restore_secs=$(( t3 - t2 ))
echo "      done in ${restore_secs}s"

# --- 4. verify -------------------------------------------------------------
echo "[4/4] verifying..."
psql_cmd "$RESTORE_URL" -tAc 'ANALYZE' >/dev/null 2>&1 || true
after="$(fingerprint "$RESTORE_URL")"

if [[ "$before" == "$after" ]]; then
  verdict="MATCH"
else
  verdict="MISMATCH"
  echo
  echo "--- source ---"; printf '%s\n' "$before"
  echo "--- restored ---"; printf '%s\n' "$after"
fi

# The partial unique index is invisible in schema.prisma, so confirm the dump
# actually carried the raw-SQL objects too, not just the Prisma-modelled ones.
idx="$(psql_cmd "$RESTORE_URL" -tAc "
  SELECT count(*) FROM pg_indexes
  WHERE tablename='test_attempts'
    AND indexname='test_attempts_one_active_per_paper';" | tr -d ' ')"

echo
echo "=== Result ==="
echo "dump      : ${dump_secs}s  (${dump_size})"
echo "restore   : ${restore_secs}s"
echo "RTO (measured, data only) : $(( dump_secs + restore_secs ))s"
echo "table row counts          : $verdict"
echo "partial unique index kept : $([[ "$idx" == "1" ]] && echo yes || echo NO)"

psql_cmd "$ADM" -q -c "DROP DATABASE IF EXISTS \"$RESTORE_DB\" WITH (FORCE);" >/dev/null
echo "cleaned up $RESTORE_DB"

[[ "$verdict" == "MATCH" && "$idx" == "1" ]] || exit 1
