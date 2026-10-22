# Backup and restore runbook

An untested backup is not a backup, and an RTO nobody has measured is a guess.
`scripts/backup-restore-drill.sh` dumps a database, restores it into a
throwaway copy, compares row counts, and times both halves. Run it; do not
trust this page on its own.

```bash
PG_DOCKER_IMAGE=postgres:18-alpine \
  scripts/backup-restore-drill.sh "postgresql://USER:PASS@HOST:5432/DBNAME"
```

It never writes to the source, refuses any restore target whose name does not
contain `drill`, and drops the throwaway afterwards.

---

## Measured (last run: 2026-09-23, local Postgres 18)

Dataset: 1,500 students · 5 papers · 200 questions · 1,500 sittings ·
**60,000 answers** — roughly the shape of the stated 1,500-user target.

| | |
|---|---|
| Dump | 1s (2.8 MB compressed) |
| Restore | 1s |
| **Measured RTO (data only)** | **2s** |
| Row counts after restore | MATCH |
| `test_attempts_one_active_per_paper` survived | yes |

That last row matters more than it looks. That partial unique index exists only
in raw SQL — `schema.prisma` cannot express it — so a restore that quietly lost
it would leave the database accepting two live attempts for one student. The
drill checks for it explicitly.

**These numbers are a floor, not a promise.** They come from a local container
with a 2.8 MB dump. Re-run the drill against a copy of production to get a real
number, and re-run it whenever the data grows by an order of magnitude.
Real-world RTO also includes provisioning, DNS/config, and app restart — the
drill measures only the data.

---

## Version trap

`pg_dump` refuses to dump a server newer than itself. Production is Postgres 18
(Azure Flexible Server; Neon is also 18), and Homebrew's client is often older —
this machine had 14.22, which fails.

The drill checks this up front and tells you what to run. Always dump with a
client matching the server major version, most easily via
`PG_DOCKER_IMAGE=postgres:18-alpine`.

---

## Azure: what actually protects you

Azure Database for PostgreSQL Flexible Server takes automatic backups and
supports point-in-time restore. **Confirm your own settings rather than assuming
the defaults:**

```bash
az postgres flexible-server show \
  --resource-group RESOURCE_GROUP \
  --name POSTGRES_SERVER \
  --query "{retentionDays:backup.backupRetentionDays, geoRedundant:backup.geoRedundantBackup, earliestRestore:backup.earliestRestoreDate}"
```

- `backupRetentionDays` is how far back you can go — **this is your real RPO
  ceiling**.
- `geoRedundantBackup` decides whether a regional outage is survivable. It can
  only be enabled at server creation.

Point-in-time restore creates a **new server**; it does not overwrite the
existing one. That is a good thing during an incident — the damaged server stays
available for inspection — but it means cutover is a config change:

```bash
az postgres flexible-server restore \
  --resource-group RESOURCE_GROUP \
  --name POSTGRES_SERVER-restored \
  --source-server POSTGRES_SERVER \
  --restore-time "2026-09-23T10:00:00Z"
```

Then point `DATABASE_URL` / `DIRECT_URL` at the new server and restart the API
container app.

---

## Restoring during a live exam — read this first

This is the part generic runbooks miss, and it is the decision that actually
matters here.

`GET /api/health` reports `metrics.activeAttempts` to a caller that sends the
`x-health-token` header (the `HEALTH_TOKEN` env var; without it the counts are
not returned). **Check it before doing anything.**

```bash
curl -s -H "x-health-token: $HEALTH_TOKEN" https://API_HOST/api/health | grep -o '"activeAttempts":[0-9]*'
```

- **`activeAttempts` is 0** — no one is mid-exam. Restore freely.
- **`activeAttempts` > 0** — students are sitting exams right now. A
  point-in-time restore rewinds to a moment *before* the incident, so every
  answer autosaved after that point is gone. Those students lose work they
  already did, and their server-side deadlines will have moved.

If you must restore mid-exam:

1. Note the affected `mock_test_id` and student list before cutting over.
2. After restore, attempts left `in_progress` with a `server_deadline` in the
   past will be auto-submitted by the deadline sweep, scoring whatever survived.
   Decide deliberately whether that is acceptable or whether those sittings
   should be reset and re-scheduled.
3. Tell the affected students. A silent partial restore looks like the platform
   ate their exam, because it did.

Redis is disposable — it holds attempt deadlines, which are also stored in
Postgres on `test_attempts.server_deadline`. Losing Redis does not lose exam
state, but pending auto-submit jobs are lost, so verify expired attempts get
swept after any Redis restart.

---

## Schedule

| When | What |
|---|---|
| Every deploy | staging runs the real migration job first (see `docs/STAGING.md`) |
| Monthly | run the drill against a production copy; update the numbers above |
| After any schema change touching raw SQL | run the drill — confirm indexes survive |
| Before a scheduled mock | confirm `activeAttempts` is 0 before any maintenance |

Record each drill run here with its date and measured times, so the numbers
above stay real rather than aspirational.
