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
- A Postgres database ([Neon](https://neon.tech) recommended — free tier works)
- Redis optional for now (`docker compose up -d redis` if you want it locally)

## Quick start (clone → Neon → run)

```bash
# 1) Install
npm install

# 2) Point API at Neon (do NOT commit real passwords)
cp .env.example apps/api/.env
# Edit apps/api/.env:
#   DATABASE_URL = Neon pooler URL (…-pooler….neon.tech)
#   DIRECT_URL   = same user/password/db, host WITHOUT "-pooler"

# 3) Schema + seed users + import all Reading papers
npm run db:setup

# 4) Run API + Web (two terminals)
npm run dev:api
npm run dev:web
```

- Web: http://localhost:3000  
- API health: http://localhost:4000/api/health  

Anyone who clones only needs a valid `DATABASE_URL` / `DIRECT_URL` in `apps/api/.env`, then `npm run db:setup`.

## Admin workspace

The authenticated `/admin` workspace includes:

- live institute overview and content-readiness metrics
- separate paginated Students and Faculty operations
- Cambridge-locked paper library with CBT preview
- four-skill mock-test drafts, audience assignment, scheduling, and server-authoritative readiness blockers

The web UI uses Tailwind CSS and shadcn-style primitives with lucide-react, React Hook Form + Zod, TanStack Table, Recharts, and dnd-kit. Mock launch remains intentionally blocked until all four skill and attempt engines are implemented.

### Demo logins (seeded)

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@activeenglish.in | Admin123! |
| Faculty | faculty@activeenglish.in | Faculty123! |
| Student | student@activeenglish.in | Student123! |

### Local Docker Postgres (optional)

If you prefer local DB instead of Neon:

```bash
docker compose --profile local-db up -d
# In apps/api/.env use localhost:5435 URLs from .env.example comments
npm run db:setup
```

## Product rules

- Online-only (no offline exam mode)
- Server-authoritative timers (Phase 3)
- See `docs/PROGRESS.md` for the full phased plan
