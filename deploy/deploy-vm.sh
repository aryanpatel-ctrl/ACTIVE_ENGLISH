#!/usr/bin/env bash

set -Eeuo pipefail

DEPLOY_DIR="${DEPLOY_DIR:-/opt/ielts}"
cd "$DEPLOY_DIR"

# deploy.env is created once on the VM and must never be committed.
if [[ -f ./deploy.env ]]; then
  set -a
  # shellcheck disable=SC1091
  source ./deploy.env
  set +a
fi

: "${IMAGE_TAG:?IMAGE_TAG is required}"
: "${ACR_NAME:?ACR_NAME is required}"
: "${REDIS_PASSWORD:?REDIS_PASSWORD must be set in deploy.env}"

export IMAGE_TAG
export ACR_LOGIN_SERVER="${ACR_LOGIN_SERVER:-$(az acr show --name "$ACR_NAME" --query loginServer --output tsv)}"

az acr login --name "$ACR_NAME"

docker compose -f docker-compose.production.yml pull

# Run migrations once, before the new API container starts serving traffic.
docker compose -f docker-compose.production.yml run --rm api npx prisma migrate deploy

# One-time data migration to sync CMS blocks with correctAnswers
# This runs only once; delete /opt/ielts/.cms-sync-done to re-run
if [[ ! -f "$DEPLOY_DIR/.cms-sync-done" ]]; then
  echo "Running CMS blocks sync migration..."
  docker compose -f docker-compose.production.yml run --rm api node prisma/data-migrations/sync-cms-blocks.mjs && \
    touch "$DEPLOY_DIR/.cms-sync-done" && \
    echo "CMS blocks sync completed"
fi

docker compose -f docker-compose.production.yml up -d --remove-orphans

for attempt in {1..12}; do
  if docker compose -f docker-compose.production.yml exec -T api node -e \
    "fetch('http://127.0.0.1:4000/api/health').then((r) => r.json()).then((d) => { if (!d.ok) process.exit(1); }).catch(() => process.exit(1))"
  then
    echo "Deployment healthy: ${IMAGE_TAG}"
    docker image prune -af --filter 'until=168h'
    exit 0
  fi

  sleep 5
done

echo "Deployment health check failed: ${IMAGE_TAG}" >&2
docker compose -f docker-compose.production.yml ps
docker compose -f docker-compose.production.yml logs --tail=100 api
exit 1
