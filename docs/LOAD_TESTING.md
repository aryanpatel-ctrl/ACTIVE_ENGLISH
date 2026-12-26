# Load testing: the mock-launch herd

The moment this platform has to survive is 10:00 on a scheduled mock, when every
assigned student arrives at once. `scripts/load-test-mock-launch.mjs` drives the
whole journey — login, start, autosave, submit — rather than hammering a single
endpoint, because the failures that matter live in the interaction.

```bash
# against a running API
node scripts/load-test-mock-launch.mjs \
  --url http://127.0.0.1:4300 --students 1500 --concurrency 200 \
  --paper <PAPER_UUID> --mock <MOCK_UUID>
```

To measure the exam endpoints without paying argon2 on every login, the script
can mint sessions directly with `--users <json> --secret <JWT_ACCESS_SECRET>`.
That is a measurement shortcut, not a claim that login scales; run it without
those flags to exercise the real login path.

---

## What it found: a mock launch could not happen

`POST /attempts/start` carries `@Throttle({ limit: 10, ttl: 60_000 })`, and the
stock `ThrottlerGuard` keys on `req.ip`. Two compounding problems:

1. **An institute is one IP.** 1,500 students in a lab share a NAT address, so
   they shared a single bucket — 10 starts per minute. Seating everyone would
   take **150 minutes for a 60-minute exam**.
2. **Behind the ingress, everyone is one IP.** `trust proxy` was not set, so
   `req.ip` was the Container Apps ingress address for *every* request. The
   bucket was not per-institute, it was **global to the platform**.

Measured before the fix — a sequential probe of 300 starts:

```
succeeded : 0
throttled : 290
first 429 at request #11
```

At full scale, 1,500 students: **0 started, 1,490 x HTTP 429.**

## The fix

`apps/api/src/common/user-throttler.guard.ts` keys authenticated traffic by
**student**, not address. It cannot read `req.user` — the throttler is an
`APP_GUARD` and `JwtAuthGuard` is applied at controller level, so authentication
has not run yet — so it verifies the access cookie's signature itself. The
verification is the point: keying on an unverified `sub` would let a caller mint
arbitrary ids and obtain an endless supply of fresh buckets.

Unauthenticated login is keyed by the **targeted email**, because the abuse
worth stopping there is many attempts against one account — precisely what an
address key cannot isolate when a campus shares an address.

`main.ts` also sets `trust proxy` to one hop, so the address fallback reflects
the caller rather than the ingress.

Behaviour after the fix, verified by hand:

```
login (correct password)                 -> 201
10 wrong passwords for one account       -> 401 x10, then 429   (still protected)
a different account, same IP             -> 201                 (NAT bug gone)
```

---

## Results: 1,500 students, concurrency 200

Local run — API, Postgres and the load generator all on one 8-core laptop.

| phase | n | ok | fail | p50 | p95 | p99 | max |
|---|---|---|---|---|---|---|---|
| `POST /attempts/start` | 1500 | **1500** | 0 | 573ms | 874ms | 891ms | 897ms |
| `PUT /attempts/:id/answers` | 1500 | **1500** | 0 | 251ms | 337ms | 1222ms | 1709ms |
| `POST /attempts/:id/submit` | 1500 | **1500** | 0 | 702ms | 762ms | 784ms | 869ms |

Whole journey for 1,500 students: **12.1s wall clock, zero errors.**

Correctness held under 200-way concurrency:

```
attempts          1500 submitted
answers           1500
duplicate live    0        <- partial unique index held
assignments       1500 completed
```

That zero matters: concurrent starts are exactly the condition
`test_attempts_one_active_per_paper` exists to guard, and it did.

**These latencies measure this laptop, not production.** Everything shares eight
cores. Treat them as a correctness result and a relative baseline; re-run against
staging for numbers you can plan capacity with.

---

## Still open

- **Login at scale is unmeasured.** argon2 is configured `m=65536, t=3, p=4` —
  64 MiB per verification, deliberately. 1,500 simultaneous logins is a real CPU
  and memory event, and the per-email key does not reduce it. Measure it on
  staging (run without `--users`/`--secret`) and consider staggering access or
  sizing the API replicas for the spike.
- **`max_connections` is 100** on the local server. Each API replica keeps its
  own Prisma pool, so replica count times pool size must stay under whatever the
  Azure tier allows. Check before scaling out:

  ```bash
  az postgres flexible-server parameter show \
    --resource-group RESOURCE_GROUP --server-name POSTGRES_SERVER \
    --name max_connections --query value
  ```

- Redis was disabled for these runs. Auto-submit scheduling under load is
  untested.

## When to re-run

Before the first real mock, after any change to throttling, authentication or
the attempt lifecycle, and whenever expected concurrent students grows.

---

## Phase 0 baseline (2026-10-21)

"Before" numbers for `docs/IMPROVEMENT_PLAN.md`. Re-run the same way after
Phase 2 and Phase 5 and compare. Same caveat as above: one laptop runs the API,
Postgres 18 (Docker) and the load generator, so treat these as relative.

Setup: fresh throwaway database, 1,500 students assigned to one live mock, one
single-question reading paper, API run from the compiled `dist`, sessions minted
with `--users/--secret`, concurrency 200, Redis disabled.

| phase | n | ok | fail | p50 | p95 | p99 | max |
|---|---|---|---|---|---|---|---|
| `POST /attempts/start` | 1500 | 1500 | 0 | 499ms | 846ms | 872ms | 922ms |
| `PUT /attempts/:id/answers` | 1500 | 1500 | 0 | 296ms | 363ms | 438ms | 625ms |
| `POST /attempts/:id/submit` | 1500 | 1500 | 0 | 606ms | 678ms | 688ms | 758ms |

Whole journey: **11.0s wall clock, 0 errors, 1,500 attempts submitted.**

### Heartbeat (`POST /attempts/:id/heartbeat`)

The browser sends one every 20 seconds, so ~500 test-takers is only ~25 requests
per second. Measured with the 1,500 attempts above started and three heartbeats
each (4,500 requests per row), same single-laptop setup:

| load | ok | p50 | p95 | p99 | max |
|---|---|---|---|---|---|
| concurrency 25 (about the real steady rate) | 4500/4500 | 25ms | 36ms | 41ms | 51ms |
| concurrency 200 (burst) | 4500/4500 | 157ms | 216ms | 1362ms | 1399ms |

Each heartbeat costs three queries (see plan item 5.3), which is cheap at the real
rate but is what the burst row is paying for.

### Auto-submit tail (Redis + BullMQ enabled)

500 attempts started through the API, then every `server_deadline` moved to the
same instant and each BullMQ delayed job moved with it. Measured from the shared
deadline until the worker had finalized them all:

| attempts | last one finalized | median | p95 |
|---|---|---|---|
| 500 | **10.4s after the deadline** | 5.0s | 9.9s |

After Phase 1 (atomic close, 2026-10-22), same test: **9.2s** for the last of 500
(median 4.83s, p95 8.81s) with exactly one `attempt.auto_submit` audit per attempt
(500 distinct of 500). No regression; the tail is slightly shorter.

The worker runs with the default concurrency of 1 inside the API process, so
simultaneous deadlines are finalized one after another (~20ms each here). This
paper has one question; a real 40-question paper does more grading work per
attempt, so the real tail will be longer. Until it is finalized an attempt still
reads as `in_progress`. This is the number plan items 2.2 and 5.6 should improve.

### Notes for re-running

- `scripts/load-test-mock-launch.mjs` used to default to paper/mock ids that are
  not valid UUIDs, so the API rejected every start with 400. The defaults are now
  valid v4-format ids; seed the paper and mock with those ids, or pass
  `--paper`/`--mock`.
- Launch the API from a directory that has no `.env`. With
  `NODE_ENV=development` and a `.env` in the working directory, a `PORT` and
  `REDIS_URL` passed in the environment were ignored (the server tried port 4000
  and connected to the `.env` Redis). Use an isolated database and, for the
  auto-submit measurement, an isolated Redis so a developer's own API cannot
  consume the jobs.
- Never point the script at a database that holds real data: it creates and
  submits thousands of attempts.
