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
SMTP_FROM="IeltsEdge <noreply@example.com>"
```

If SMTP is unset, in-app notifications still work; password-reset and score emails are logged only.

## Email (SMTP)

The API sends mock-test notices, password-reset links and the website contact form by SMTP. Set these on the
API server (never commit them):

| Setting | Meaning |
|---|---|
| `SMTP_HOST`, `SMTP_PORT` | The provider's mail server (port 587 STARTTLS, or 465 for SSL). |
| `SMTP_USER`, `SMTP_PASS` | The login. For Gmail use an app password, not the account password. |
| `SMTP_FROM` | Sender shown on every email, for example `IeltsEdge <noreply@yourdomain>`. |
| `CONTACT_TO` | The inbox that receives contact-form messages. |

With `SMTP_HOST` unset the API only logs "mail skipped" (outside production it also logs the body, so a reset
link can be read in development). Contact-form messages are always saved first (`contact_messages` table) and
emailed second, so a mail outage loses nothing: rows with an empty `emailed_at` were saved but not delivered.
The form allows 5 messages an hour per visitor and has a hidden field that drops simple bots.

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
5. Start API, then web. Confirm `GET /api/health/ready` (database, schema and build version)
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
9. Backups: automated Postgres snapshots; Redis is disposable. Verify restore with `scripts/backup-restore-drill.sh` — see `docs/BACKUP_RESTORE.md` for measured RTO and the mid-exam procedure
10. TLS everywhere; Cloudinary signed uploads only from the API

## Azure OIDC and GitHub Environments

The deploy job declares `environment: production`, and that **changes the OIDC
subject claim** GitHub presents to Azure:

```
without an environment:  repo:<owner>/<repo>:ref:refs/heads/main
with one:                repo:<owner>/<repo>:environment:production
```

Azure matches federated credentials on the exact subject, so adding an
environment to a job breaks its login until a matching credential exists. The
failure is `AADSTS700213: No matching federated identity record found`, and it
happens at the login step, before anything is deployed.

Credentials on app `ielts-student-github-actions`:

```
github-main                       repo:.../ACTIVE_ENGLISH:ref:refs/heads/main
github-main-id-subject            same, id-based form
github-env-production             repo:.../ACTIVE_ENGLISH:environment:production
github-env-production-id-subject  same, id-based form
```

Both forms are registered because GitHub may present either. Adding a
credential for a new environment:

```bash
az ad app federated-credential create --id <APP_ID> --parameters '{
  "name": "github-env-staging",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:<owner>/<repo>:environment:staging",
  "audiences": ["api://AzureADTokenExchange"]
}'
```

**Do this before pointing a job at a new environment**, staging included.

## Environments

Production deploys through `deploy-azure-container-apps.yml`. A staging
environment can be added without touching that workflow — see `docs/STAGING.md`.
Staging jobs are skipped until its repository variables exist, and the
production approval gate is opt-in from GitHub Settings -> Environments.

## Release gate

Both deploy workflows call `ci.yml` as a reusable workflow and depend on it, so
nothing is built or shipped unless typecheck, tests and build pass:

```
ci  ->  build-api + build-web  ->  deploy      (Container Apps, on push to main)
ci  ->  build-images           ->  deploy      (VM, manual dispatch)
```

`ci.yml` itself runs on pull requests and on that call. It intentionally has no
push-to-main trigger: every main push that can reach production already runs it
through the deploy workflow, and keeping both would collide on the shared
concurrency group and cancel the deploy's own run.

The `lint` job is blocking: the web app is at zero lint problems, and each remaining
React 19 compiler-rule exception carries an `eslint-disable-next-line` naming the rule
and the reason, so a new violation fails the pull request.

## Splitting background work from requests (optional)

By default one process answers requests and also runs the auto-submit worker, the overdue-attempt
sweep and the daily clean-ups. If heavy traffic ever makes exams slow, run the same API image twice:
one app with `PROCESS_ROLE=web` (requests only, scaled as needed) and one with `PROCESS_ROLE=worker`
(background work, keep it at one or two replicas, and give it the same health probes). Every instance
still schedules auto-submit jobs; only the `worker` takes them off the queue. Nothing needs changing
while a single process is enough.

## Capacity

`docs/LOAD_TESTING.md` covers the mock-launch herd: what was measured, the
per-student rate limiting that makes a simultaneous launch possible at all, and
what is still unmeasured (login at scale, Redis under load, `max_connections`
headroom when scaling API replicas).

## Monitoring

### Error tracking (Sentry)

Set `SENTRY_DSN` in the API environment. Unset it and reporting is simply off —
the same pattern as SMTP and Cloudinary, so local and CI need no extra config.

- Only **5xx** is reported. A 4xx is the API correctly refusing something
  (deadline passed, not assigned to a mock) and would drown the signal.
- Every event carries the `request_id` that is also in the response header and
  the log line, so a student's report maps to one exact request.
- **PII is stripped before sending**: request bodies (essay autosave posts the
  whole essay), cookies and auth headers, query strings (password-reset tokens),
  and any user field except the opaque id. Enforced in
  `apps/api/src/observability/sentry.ts`, covered by `test/sentry-scrub.spec.ts`.

Optional: `SENTRY_RELEASE` (recommended — set it to the image tag so errors map
to a deploy) and `SENTRY_TRACES_SAMPLE_RATE` (defaults to `0`, i.e. errors only).

### Uptime and alerting

`GET /api/health` answers 503 with `ok: false` when Postgres is unreachable, and reports
Redis separately. `GET /api/health/live` does no I/O (use it for a container liveness probe) and
`GET /api/health/ready` checks the database (readiness). The `metrics` block is only returned
when the request sends the `x-health-token` header matching the `HEALTH_TOKEN` env var. It is throttle-exempt and excluded from request logs, so it is
safe to poll frequently.

```json
{ "ok": true, "checks": { "database": "up", "redis": "up" },
  "metrics": { "activeAttempts": 12, "pendingWritingReviews": 3 } }
```

Alert on, at minimum:

| Condition | Why it matters |
|---|---|
| `/api/health` non-200 or `ok: false` for 2 consecutive checks | API or database down |
| Sentry new-issue in production | a failure students are hitting now |
| Sentry error rate above baseline | a bad deploy |
| `checks.redis` = `down` while `activeAttempts` > 0 | auto-submit may not fire for live exams |
| p95 latency rising during a mock window | students losing exam time |

The last two matter most during a scheduled mock: `activeAttempts` tells you
whether anyone is mid-exam, which decides whether an incident can wait.

## Ops notes

- Access JWT is 15 minutes; refresh cookie is 7 days and rotates
- Abandoned sittings expire on leave / stale heartbeat (~90s), not only on the next Start click
- Archived papers disappear from student practice until re-published
