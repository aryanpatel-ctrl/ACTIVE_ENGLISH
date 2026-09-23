# Staging environment

A pre-production environment that runs the real migration job against a real
database before production does. It exists mainly to catch the class of bug that
only appears on a database built from migrations alone — the missing
`ai_evaluations` migration was exactly that, invisible in production because the
table had been created by `prisma db push`.

**The pipeline already supports this.** Until the repository variables below
exist, the staging jobs are skipped and production deploys exactly as it does
today. Nothing here changes production until you choose to create it.

---

## Cost shape

Staging **reuses** the expensive resources and adds only cheap ones:

| Resource | Staging | Extra cost |
|---|---|---|
| Container Apps Environment | reuse production's | none |
| Container Registry | reuse (same repo, different tags) | none |
| PostgreSQL Flexible Server | reuse the server, add a **database** | none — same compute |
| API + Web container apps | new, `--min-replicas 0` | near zero when idle |
| Migration job | new, manual trigger | near zero |

Do **not** create a second Container Apps Environment or a second Postgres
server. Those are the parts that actually cost money, and staging does not need
its own.

Redis: point staging at a different database index on the existing instance, or
leave `REDIS_URL` unset. It only holds attempt deadlines and is disposable.

---

## 1. Staging database

On the **existing** server:

```bash
az postgres flexible-server db create \
  --resource-group RESOURCE_GROUP \
  --server-name POSTGRES_SERVER \
  --database-name ielts_staging
```

Its connection string is the production one with the database name swapped.

---

## 2. Staging container apps

Same environment as production, scaled to zero so they cost nothing idle:

```bash
az containerapp create \
  --resource-group RESOURCE_GROUP \
  --name ACA_API_NAME_STAGING \
  --environment ACA_ENVIRONMENT \
  --image mcr.microsoft.com/azuredocs/containerapps-helloworld:latest \
  --target-port 4000 \
  --ingress external \
  --cpu 0.5 \
  --memory 1Gi \
  --min-replicas 0 \
  --max-replicas 1 \
  --system-assigned

az containerapp create \
  --resource-group RESOURCE_GROUP \
  --name ACA_WEB_NAME_STAGING \
  --environment ACA_ENVIRONMENT \
  --image mcr.microsoft.com/azuredocs/containerapps-helloworld:latest \
  --target-port 3000 \
  --ingress external \
  --cpu 0.5 \
  --memory 1Gi \
  --min-replicas 0 \
  --max-replicas 1 \
  --system-assigned
```

Grant both ACR pull permission the same way production's apps have it.

Set the API app's environment variables to the production set, with these
differences:

```text
DATABASE_URL / DIRECT_URL   -> the ielts_staging database
CORS_ORIGIN                 -> the staging web FQDN
WEB_APP_URL                 -> the staging web FQDN
NODE_ENV                    -> production   (staging should behave like prod)
SENTRY_DSN                  -> same DSN is fine; events are tagged by environment
JWT_ACCESS_SECRET           -> a DIFFERENT secret from production
```

`JWT_ACCESS_SECRET` must differ, or a session minted in staging would be valid
in production.

---

## 3. Staging migration job

Create a second manual Container Apps Job, identical to the production one but
pointed at `ielts_staging`:

```text
Name: ACA_MIGRATION_JOB_STAGING
Trigger: Manual
CPU: 0.25
Memory: 0.5Gi
Replica timeout: 1800 seconds
Completion count: 1
Parallelism: 1
Command: npx prisma migrate deploy
```

---

## 4. Turn it on

Add these repository variables. **The pipeline activates staging the moment
`AZURE_ACA_API_NAME_STAGING` is non-empty** — that single variable is the switch.

```text
AZURE_ACA_API_NAME_STAGING
AZURE_ACA_WEB_NAME_STAGING
AZURE_ACA_MIGRATION_JOB_STAGING
NEXT_PUBLIC_API_URL_STAGING=https://<staging-api-fqdn>
AZURE_RESOURCE_GROUP_STAGING   # optional, defaults to AZURE_RESOURCE_GROUP
```

No new secrets: staging reuses the same Azure OIDC credentials.

To switch staging back off, clear `AZURE_ACA_API_NAME_STAGING`. Production
returns to deploying directly, with no workflow edit.

---

## 5. Approval gate (optional, independent)

The production deploy job runs in the `production` GitHub Environment. **With no
reviewers configured it does not block anything** — behaviour is identical to
today.

To require approval before production:

> Settings → Environments → **production** → Required reviewers → add yourself

That is the entire change. Nothing in the repository moves, and removing the
reviewer turns it off again.

Only add a gate if someone will actually be there to click it. An unattended
gate just delays releases without adding safety.

---

## What the pipeline does

```
push to main
  │
  ├─ ci  (typecheck, tests, build) ──────────── must pass
  │
  ├─ build-api            → ielts-api:<sha>
  ├─ build-web            → ielts-web:<sha>
  ├─ build-web-staging    → ielts-web:<sha>-staging   (only if staging is on)
  │
  ├─ deploy-staging       migrate → roll → health + smoke   (only if staging is on)
  │
  └─ deploy-production    migrate → roll → health + smoke
        blocked if staging failed; runs normally if staging is skipped
```

The API image is promoted to both environments unchanged. The **web** image is
built twice because `NEXT_PUBLIC_API_URL` is a build arg baked in at image build
time — a production web image cannot be pointed at the staging API.

If you later move that value to runtime configuration, `build-web-staging` can
be deleted and the single web image promoted like the API one.
