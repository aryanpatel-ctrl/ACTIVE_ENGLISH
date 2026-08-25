# IELTS CBT OS

Monorepo for the Active English IELTS CBT practice platform.

## Structure

```text
apps/web          Next.js (marketing + portals)
apps/api          NestJS API (Auth, Users, Papers, Mock Tests, Admin Overview)
packages/shared   Shared types + Reading mapper / Cambridge lock
content/reading   PTP + Cambridge golden papers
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

# 4) Schema + seed users + import papers (skip if you restored a dump)
npm run db:setup

# 5) Run API + Web (two terminals)
npm run dev:api
npm run dev:web
```

- Web: http://localhost:3000  
- API health: http://localhost:4000/api/health  
- Postgres: `localhost:5435` (user/pass/db: `ielts` / `ielts` / `ielts_cbt`)

### Demo logins (seeded)

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@activeenglish.in | Admin123! |
| Faculty | faculty@activeenglish.in | Faculty123! |
| Student | student@activeenglish.in | Student123! |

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

## Admin workspace

The authenticated `/admin` workspace includes:

- live institute overview and content-readiness metrics
- separate paginated Students and Faculty operations
- Cambridge-locked paper library with CBT preview
- four-skill mock-test drafts, audience assignment, scheduling, and server-authoritative readiness blockers

The web UI uses Tailwind CSS and shadcn-style primitives with lucide-react, React Hook Form + Zod, TanStack Table, Recharts, and dnd-kit. Mock launch requires published Reading + Listening papers (Writing slots optional until Phase 4).

## Product rules

- Online-only (no offline exam mode)
- Server-authoritative timers (Phase 3)
- See `docs/PROGRESS.md` for the full phased plan
