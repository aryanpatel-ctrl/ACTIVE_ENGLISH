# Production deploy checklist

Use this before the first real institute cohort. Local Docker Postgres + Redis is not production.

For the prepared Azure Container Apps + PostgreSQL GitHub Actions deployment,
follow [`docs/AZURE_CONTAINER_APPS.md`](./AZURE_CONTAINER_APPS.md).
The VM + Docker Compose deployment remains available as a manual fallback in
[`docs/AZURE_DEPLOY.md`](./AZURE_DEPLOY.md).

## Hosting shape

- **Web:** Next.js (`apps/web`) on a HTTPS origin, e.g. `https://cbt.example.com`
- **API:** NestJS (`apps/api`) on HTTPS, either same host via reverse proxy `/api` or `https://api.example.com`
- **DB:** Postgres 16+ (RDS / Neon / Cloud SQL). Run `npm run db:deploy` against `DIRECT_URL`
- **Redis:** ElastiCache / Memorystore / hosted Redis. Used for attempt deadlines and session kick
- **Media:** Cloudinary (Listening audio + Writing Task 1 images). Never put Cloudinary secrets in the web app

Prefer **same-site** (one domain, API under `/api`) so cookies can be `SameSite=Lax`. Split origins need `COOKIE_SAMESITE=none` and HTTPS.

## Environment — API (`apps/api/.env`)

```bash
NODE_ENV=production
PORT=4000
DATABASE_URL="postgresql://…?sslmode=require"   # pooler OK for the running API
DIRECT_URL="postgresql://…"                     # non-pooler host for Prisma migrate
REDIS_URL="redis://…"

JWT_ACCESS_SECRET="long-random"
JWT_REFRESH_SECRET="long-random"                # unused for cookie signing; keep distinct
JWT_REFRESH_EXPIRES_IN="7d"

CORS_ORIGIN="https://cbt.example.com"           # comma-separated if several
WEB_APP_URL="https://cbt.example.com"           # password-reset + email links

COOKIE_SAMESITE="lax"                           # "none" if web and API are different sites
COOKIE_SECURE="true"

CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=

SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Active English <noreply@example.com>"
```

If SMTP is unset, in-app notifications still work; password-reset and score emails are logged only.

## Environment — Web (`apps/web/.env`)

```bash
NEXT_PUBLIC_API_URL="https://api.example.com"   # or same origin if proxied
```

Browser calls this origin with `credentials: include`. CORS on the API must list the web origin and `credentials: true` (already the default in `main.ts`).

## Cutover steps

1. Provision Postgres + Redis + Cloudinary + SMTP
2. Copy secrets into the API env (never commit `.env`)
3. `npm ci && npm run build -w @ielts/shared && npm run db:deploy && npm run db:seed` (seed only on empty DBs)
4. `npm test` (grading / CMS convert / mock overall)
5. Start API, then web. Confirm `GET /api/health`
6. Smoke (all three roles):
   - Login as admin, faculty, student
   - Publish or archive a paper
   - Launch a mock with R + L + W
   - Student starts each skill, submits (do not use an old attempt URL)
   - Faculty scores writing; student sees in-app notification (and email if SMTP is live)
   - Admin opens the student’s sitting and integrity report
   - Forgot-password sends a mail
7. Confirm cookies: `ielts_access` / `ielts_refresh` are HttpOnly; `ielts_csrf` is not
8. Confirm CORS does not use `*`
9. Backups: automated Postgres snapshots; Redis is disposable
10. TLS everywhere; Cloudinary signed uploads only from the API

## Ops notes

- Access JWT is 15 minutes; refresh cookie is 7 days and rotates
- Abandoned sittings expire on leave / stale heartbeat (~90s), not only on the next Start click
- Archived papers disappear from student practice until re-published
