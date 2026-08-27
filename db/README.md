# Database setup for a fresh laptop

Use **`ielts_cbt_full.sql`** — full schema + demo data (users, papers, questions, mocks).

Refresh tokens are **not** included (empty table). Demo password hashes are included so logins work; change them in production.

| File | What it is |
|------|------------|
| `ielts_cbt_full.sql` | **Use this.** Drop-in restore (~650 KB). |
| `ielts_cbt_schema_only.sql` | Tables only (no rows). Prefer the full dump. |
| `restore.sh` | One-command restore of the full dump into Docker Postgres. |

Contents of the current dump: 11 users, 19 papers (Cambridge 20/21 + PTP Reading, demo Listening, Writing), 326 questions, 4 mock tests.

## Friend laptop — quick start

### 1. Clone & install

```bash
git clone https://github.com/aryanpatel-ctrl/ACTIVE_ENGLISH.git
cd ACTIVE_ENGLISH
npm install
```

### 2. Start Docker (Postgres + Redis)

```bash
docker compose up -d
```

Wait until healthy (`docker ps` shows `ielts-postgres` / `ielts-redis`).

### 3. Load the SQL dump

Easiest — the helper script starts Docker if needed and restores for you:

```bash
./db/restore.sh
```

Or do it manually:

```bash
# From the repo root:
docker exec -i ielts-postgres psql -U ielts -d ielts_cbt < db/ielts_cbt_full.sql
```

Or with host `psql` if installed:

```bash
psql "postgresql://ielts:ielts@127.0.0.1:5435/ielts_cbt" -f db/ielts_cbt_full.sql
```

### 4. API `.env`

Copy this into `apps/api/.env`:

```env
DATABASE_URL="postgresql://ielts:ielts@127.0.0.1:5435/ielts_cbt"
DIRECT_URL="postgresql://ielts:ielts@127.0.0.1:5435/ielts_cbt"
REDIS_URL="redis://127.0.0.1:6379"
JWT_ACCESS_SECRET="dev-access-secret-change-me-in-production"
JWT_REFRESH_SECRET="dev-refresh-secret-change-me-in-production"
JWT_ACCESS_EXPIRES_IN="15m"
JWT_REFRESH_EXPIRES_IN="7d"
PORT=4000
CORS_ORIGIN="http://localhost:3000"
```

### 5. Prisma client + start apps

```bash
npm run prisma:generate -w @ielts/api
npm run start:dev -w @ielts/api
# other terminal:
npm run dev:web
```

Open http://localhost:3000

### Demo logins

| Role | Email | Password |
|------|--------|----------|
| Admin | `admin@activeenglish.in` | `Admin123!` |
| Faculty | `faculty@activeenglish.in` | `Faculty123!` |
| Student | `student@activeenglish.in` | `Student123!` |

### Listening audio (optional)

MP3s are not in git. If you have Cambridge source files under `/audio`, run:

```bash
python3 scripts/generate-listening-demos.py
```

Otherwise Listening papers load but audio players may show “No audio”.

---

## Alternative (no dump): Prisma migrate + seed

```bash
docker compose up -d
# set apps/api/.env as above
npm run prisma:deploy -w @ielts/api
npm run db:seed
npm run db:import-ptp
npm run db:import-listening
npm run db:import-writing
```

The dump is faster and matches this machine’s demo state.
