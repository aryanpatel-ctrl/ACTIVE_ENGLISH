#!/usr/bin/env bash
# Restore db/ielts_cbt_full.sql into local Docker Postgres.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SQL="$ROOT/db/ielts_cbt_full.sql"

if [[ ! -f "$SQL" ]]; then
  echo "Missing $SQL" >&2
  exit 1
fi

if ! docker ps --format '{{.Names}}' | grep -qx 'ielts-postgres'; then
  echo "Starting docker compose..."
  (cd "$ROOT" && docker compose up -d)
  sleep 3
fi

echo "Restoring $SQL into ielts-postgres / ielts_cbt ..."
docker exec -i ielts-postgres psql -U ielts -d ielts_cbt < "$SQL"
echo "Done. Demo logins: admin@ / faculty@ / student@ activeenglish.in (see db/README.md)."
