# IELTS CBT OS

Monorepo for the IeltsEdge IELTS CBT practice platform.

## Structure

```text
apps/web          Next.js (marketing + portals)
apps/api          NestJS API (Auth, Users, Papers, Mock Tests, Admin Overview)
packages/shared   Shared types + CMS conversion + grading
```

## Prerequisites

- Node.js 20+
- Docker (local Postgres + Redis)
- Neon is optional (cloud backup / team sharing only)

## Quick start (clone → Docker Postgres → run)

```bash
# 1) Install
npm install

# 2) Start local Postgres + Redis
docker compose up -d

# 3) Point API at Docker Postgres
cp .env.example apps/api/.env   # or create apps/api/.env with:
#   DATABASE_URL="postgresql://ielts:ielts@localhost:5435/ielts_cbt"
#   DIRECT_URL="postgresql://ielts:ielts@localhost:5435/ielts_cbt"

# 4) Schema + seed users (skip if you restored a dump)
npm run db:setup

# 5) Run API + Web (two terminals)
npm run dev:api
npm run dev:web
```

- Web: http://localhost:3000  
- API health: http://localhost:4000/api/health (liveness: `/api/health/live`, readiness: `/api/health/ready`)  
- Postgres: `localhost:5435` (user/pass/db: `ielts` / `ielts` / `ielts_cbt`)

### Demo logins (seeded)

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@ieltsedge.in | Admin123! |
| Faculty | faculty@ieltsedge.in | Faculty123! |
| Student | student@ieltsedge.in | Student123! |

### Neon → local transfer (optional)

If you already have data on Neon and want it locally:

```bash
docker compose up -d
# dump (needs postgres:18 client because Neon is PG18)
docker run --rm -v "$PWD:/out" postgres:18-alpine \
  pg_dump "$NEON_DIRECT_URL" --no-owner --no-acl -Fc -f /out/neon.dump
docker run --rm --network host -v "$PWD:/out" postgres:18-alpine \
  pg_restore --no-owner --no-acl \
  --dbname='postgresql://ielts:ielts@127.0.0.1:5435/ielts_cbt' /out/neon.dump
```

## Tests

```bash
# unit (grading, band scores, CMS conversion)
npm run test:shared

# integration (attempts service against a real Postgres)
docker compose up -d
npm run test:api          # uses ielts_cbt_test, created on first run

# everything CI runs
npm run typecheck && npm test && npm run build
```

```bash
# browser smoke test: real login -> sit a Reading paper -> submit -> band
docker compose up -d postgres
npm run build -w @ielts/api
npm run test:e2e -w @ielts/web     # uses ielts_cbt_test and the installed Chrome
```

It boots the compiled API (port 4310) and `next dev` (port 3100) itself, so stop
anything already using those ports. It uses its own Next build folder (`.next-e2e`), so it can run while your own
`npm run dev` is up. It is not part of `npm test`. In CI-like
environments run `npx playwright install chromium` first and set `CI=1`.

`test:api` refuses to run unless the target database name contains `test`, so it
can never be pointed at the Neon database by accident. Override the target with
`TEST_DATABASE_URL` if you need a different throwaway database.

## Admin workspace

The authenticated `/admin` workspace includes:

- live institute overview and content-readiness metrics
- separate paginated Students and Faculty operations
- paper library with CBT preview
- four-skill mock-test drafts, audience assignment, scheduling, and server-authoritative readiness blockers

The web UI uses Tailwind CSS and shadcn-style primitives with lucide-react, React Hook Form + Zod, Recharts, and dnd-kit. Mock launch requires published Reading, Listening, and combined Writing papers.

## Product rules

- Online-only (no offline exam mode)
- Server-authoritative timers
- Sessions: httpOnly cookies + CSRF (not localStorage JWTs)
- See `docs/PROGRESS.md` for current status and `docs/DEPLOY.md` for production env
