# IELTS CBT OS — Master Progress Plan

> Living checklist for the full product. Tick items only when **done and verified**.  
> Scale target: ~1,500 users · 3 roles · 500 papers each (Reading / Listening / Writing).  
> Architecture: modular monolith (Next.js + NestJS + Postgres + Redis + S3/CloudFront + BullMQ).

**How to use**
- `[x]` = done · `[ ]` = not started · `[~]` = in progress / partial
- Work **in phase order** (Section A). Do not skip Phase 0–2 before the test engine.
- When a phase is complete, update **Overall status** at the top.

---

## Overall status

| Phase | Name | Status |
|------|------|--------|
| 0 | Foundation & marketing shell | `[x]` mostly done |
| 1 | Auth + RBAC + user management | `[x]` complete for v1 |
| 2 | Question bank + paper builder + import | `[~]` schema + API done |
| 3 | Reading/Listening test engine | `[ ]` |
| 4 | Writing review queue + notifications | `[ ]` |
| 5 | Mock tests + admin analytics | `[ ]` |
| 6 | Student progress dashboard | `[ ]` |
| 7 | Hardening, integrity, ops | `[ ]` |

**Current repo reality:** npm monorepo (`apps/web`, `apps/api`, `packages/shared`), NestJS Auth + Users with Prisma, JWT login wired to Next portals (`/admin`, `/faculty`, `/student`). Papers / test engine not started.

---

## Non‑negotiable design rules (never violate)

- [ ] **Modular monolith first** — Auth, Papers, Test Engine, Grading, Writing Review, Notifications as clean Nest modules (split later only if needed)
- [ ] **Online-only product** — no offline exam mode, no local-first answer store; autosave goes to the server
- [ ] **Server-authoritative timers** — never trust browser clock for deadline / auto-submit / grading
- [ ] **3-layer content model** — Question Bank → Paper → Mock Test (never one flat paper blob)
- [ ] **JSONB question payloads** — validated in app (Zod), not rigid SQL columns per type
- [ ] **Media via CDN** — Listening audio + Task‑1 images from S3 → CloudFront, never through app server
- [ ] **Writing is a queue** — async faculty workflow, not instant CRUD “score form”
- [ ] **Reading = 6 UI primitives only** — all 14 official IELTS types map to these six
- [ ] **Same language end-to-end** — TypeScript shared types for `QuestionPayload` / `StudentAnswer`
- [ ] **One Redis** — timers + BullMQ + cache + pub/sub (no second broker at this scale)
- [ ] **RBAC via guards** — role checks in Nest guards / Next middleware, not scattered `if`s
- [ ] **Audit log** for score/user mutations from day one of faculty/admin write paths

---

## A. Build phases (detailed checklist)

### Phase 0 — Foundation & product shell `[~]`

#### 0.1 Marketing / public site
- [x] Next.js App Router project structure (`src/app`, route groups)
- [x] Marketing home (Hero, product preview mock, Features, Platform, Testimonials, Contact)
- [x] Login page UI shell (`/login`)
- [x] Global layout, SEO basics (`metadata`, `sitemap`, `robots`, `not-found`, `error`)
- [x] CSS modules + `@/` aliases
- [ ] Replace mock login with real auth redirect (after Phase 1)
- [ ] Optional: wire unused home sections (About / Stats / Services) only if product marketing needs them

#### 0.2 Monorepo / workspace layout (before Nest)
- [x] Decide repo shape: monorepo (`apps/web`, `apps/api`, `packages/shared`) **recommended**
- [x] Shared package for types: roles + auth DTOs (QuestionPayload comes in Phase 2)
- [x] Env templates: `.env.example` for root/api + web
- [x] Docker Compose for local: Postgres + Redis

#### 0.3 Infrastructure baseline (AWS — can start lean locally)
- [x] Local Postgres + Redis running (Docker; Postgres on host port **5435**)
- [x] NestJS API bootstrapped, health check route (`GET /api/health`)
- [x] Next.js talks to API via env `NEXT_PUBLIC_API_URL`
- [ ] Plan (not necessarily provision yet): RDS, ElastiCache, S3, CloudFront, ECS Fargate

---

### Phase 1 — Auth + RBAC + Admin user management `[x]`

#### 1.1 Identity & security
- [x] `users` table: id, email, password_hash (argon2), role enum (`admin` | `faculty` | `student`), status, timestamps
- [x] JWT access + refresh tokens
- [x] Refresh rotation / revoke strategy
- [x] Nest Auth module + JWT strategy
- [x] Role guards: `@Roles('admin')` etc. on protected routes
- [x] Next.js route protection for portals: `/admin`, `/faculty`, `/student` (client session gate)
- [~] Secure cookie or Authorization header convention — **Bearer access token in localStorage for now**; httpOnly cookies deferred to Phase 7
- [x] Password reset flow — **deferred to Phase 7** (not in v1 Phase 1 scope)

#### 1.2 Portals (route-based)
- [x] Admin portal shell (layout, nav)
- [x] Faculty portal shell
- [x] Student portal shell
- [x] Post-login redirect by role

#### 1.3 Admin: user management
- [x] List users API (filter by role) — `GET /api/users`
- [x] Create student / faculty API — `POST /api/users`
- [x] Admin UI for list/create users — `/admin/users`
- [x] Deactivate / activate user — `PATCH /api/users/:id/status` + UI
- [x] Bulk import students (CSV) — `POST /api/users/import/students` + UI
- [x] `audit_logs` table + write on user create / status / bulk import

#### 1.4 RBAC matrix (verify every capability)

| Capability | Admin | Faculty | Student | Done |
|---|---|---|---|---|
| Manage users | ✅ | ❌ | ❌ | [x] |
| View all scores/progress | ✅ | assigned writing only | own only | [ ] |
| Create/launch mock tests | ✅ | ❌ | ❌ | [ ] |
| Attempt papers | ❌ | ❌ | ✅ | [ ] |
| Review writing | ❌ | ✅ assigned | ❌ | [ ] |
| Receive score notifications | — | — | ✅ | [ ] |

---

### Phase 2 — Question bank + paper builder + bulk import `[~]`

#### 2.1 Schema (content layers)
- [x] `papers` (skill: reading | listening | writing_task1 | writing_task2; version; status draft/published/archived)
- [x] `sections` (reading_passage | listening_audio; order; passage_text; audio_url; transcript; duration)
- [x] `questions` (skill; question_type; payload JSONB; difficulty; topic_tags; marks)
- [x] `paper_questions` (paper_id, question_id, order_index)
- [x] `writing_prompts` (task1/task2; prompt_text; chart_image_url; min_word_count)
- [x] GIN index on `questions.payload`
- [x] Migrations — **Prisma** (locked)

#### 2.3 Six Reading primitives (build once)
- [x] `radio_select` — TFNG / YNNG / MCQ single
- [x] `checkbox_multi` — MCQ multi (`required_selections: N`)
- [x] `text_blank` — sentence/note/table/flowchart/short-answer (layout variants)
- [x] `drag_drop_bank` — summary from list / sentence endings (DnD + click-to-place)
- [x] `classification_grid` — matching info / headings / features (matching table)
- [x] `diagram_label` — image + positioned blanks
- [x] `QuestionRenderer` — switch on primitive only
- [x] Layout: IELTS20/21 CBT shell; palette expands from payload slots
- [x] Demo via `/admin/papers/[id]/preview`

#### 2.2 Shared types & validation (packages/shared)
- [x] `QuestionPayload` discriminated union by `primitive`
- [x] `StudentAnswer` types per primitive
- [x] Zod schema **per primitive** — reject invalid admin payloads
- [x] Official IELTS type name → primitive mapping table in code (`IELTS_TYPE_TO_PRIMITIVE`)
- [x] PTP → standard mapper groups matching/summary into multi-item primitives (`mapPtpPaper`)
- [x] `getAnswerSheetSlots(payload)` for palette / review numbers


#### 2.4 Listening reuse of primitives
- [ ] Audio player pane (replace passage pane)
- [ ] CDN audio URL playback, seek rules as product requires
- [ ] Reuse same 6 primitives for Listening question types
- [ ] Transcript storage (admin/review/accessibility; decide student visibility policy)

#### 2.5 Writing paper content
- [ ] Task 1 prompt + optional chart image (CDN)
- [ ] Task 2 prompt
- [ ] Word-count targets (150 / 250) stored on prompt

#### 2.6 Admin paper builder UI
- [x] **No create/edit paper in admin UI** — papers come from content import only
- [x] Content import pipeline — `content/reading/ptp-*.json` → mapper → DB (`npm run db:import-ptp`)
- [x] Preview paper as student would see it — `/admin/papers/[id]/preview`
- [x] List imported papers — `/admin/papers`

#### 2.7 Media pipeline
- [ ] S3 (or local MinIO) upload for audio + diagram/chart images
- [ ] CloudFront (or local) public CDN URLs stored in DB
- [ ] Never store binaries in Postgres

#### 2.8 Bulk content import (unblocks 500× skills)
- [x] PTP JSON source files under `content/reading/` (messy archive format)
- [x] Seed / import script → sections + questions + papers + paper_questions (`prisma/import-ptp.ts`)
- [~] Validation via Zod during map (no separate CSV report UI yet)
- [x] Import 10 Reading papers end-to-end (ptp-001…010 → published)
- [x] Product rule: **admins do not create papers in UI** — import only
- [x] `papers.source_key` for idempotent re-import

**Phase 2 exit criteria:** Admin can publish a Reading paper with mixed primitives; student UI can render it (attempt engine can wait for Phase 3).

---

### Phase 3 — Reading / Listening test engine `[ ]`

#### 3.1 Attempt model
- [ ] `test_attempts` (student, paper, mock_test nullable, started_at, duration_seconds, **server_deadline**, status)
- [ ] Statuses: `in_progress` | `submitted` | `auto_submitted` | `expired`
- [ ] One active attempt per paper per student (DB constraint)
- [ ] Redis key `attempt:{id}` → deadline + TTL aligned with deadline

#### 3.2 Start / resume / submit APIs
- [ ] Start paper → create attempt + Redis + return deadline + paper payload
- [ ] Resume in-progress attempt (restore answers)
- [ ] Manual submit → lock attempt → enqueue grade job
- [ ] Reject answers after deadline

#### 3.3 Autosave
- [ ] `answers` table (attempt_id, question_id, student_answer JSONB, is_correct, marks_awarded)
- [ ] Autosave on each answer change and/or every 15–30s (**online to server only** — no local/offline store)
- [ ] Crash-safe while online: reload restores last server-saved answers
- [ ] Clear UX if connection drops mid-attempt (block submit / warn — no offline continue)

#### 3.4 Server timer + auto-submit
- [ ] Frontend shows countdown from **server remaining time** (poll or WebSocket)
- [ ] BullMQ / Redis expiry path auto-submits expired attempts
- [ ] Worker grades whatever answers were saved
- [ ] No client-only deadline math used for grading decisions

#### 3.5 Auto-grading (Reading & Listening)
- [ ] `grading.ts` (or Nest grading service) branches on **primitive**, not 14 type names
- [ ] Match `correct_answer` + `acceptable_variants` (trim, case-insensitive, colour/color etc.)
- [ ] Sum marks → raw score
- [ ] `band_conversion` lookup tables (Reading vs Listening different)
- [ ] Persist `raw_score`, `band_score` on attempt
- [ ] Student sees result immediately after R/L submit

#### 3.6 CBT student UI
- [ ] Split-screen Reading
- [ ] Listening with audio + questions
- [ ] Navigation between questions / sections
- [ ] Highlight / review flags (if in scope — mark deferred if not)
- [ ] Submit confirmation + results screen

#### 3.7 Realtime (Socket.io Nest gateway) — timer slice
- [ ] Join attempt room
- [ ] Authoritative remaining-time / deadline push
- [ ] Fallback polling if socket drops

**Phase 3 exit criteria:** Student completes a full Reading + Listening paper with server auto-submit and band score.

---

### Phase 4 — Writing pipeline + faculty review + notifications `[ ]`

#### 4.1 Submission model
- [ ] `writing_submissions` (attempt, student, task_type, essay_text, word_count, status, assigned_faculty_id)
- [ ] Statuses: `pending` | `in_review` | `reviewed`
- [ ] `writing_scores` (4 criteria 0–9 in 0.5 steps + band + feedback + reviewer)
- [ ] IELTS band rounding: average of 4 → nearest 0.5 (`.25` up to `.5`, `.75` up to next whole)

#### 4.2 Student writing attempt
- [ ] Editor UI (Task 1 / Task 2)
- [ ] Live word count vs min
- [ ] Soft anti-cheat: disable paste (document as soft deterrent)
- [ ] Submit → pending queue item
- [ ] Student waits for faculty (no instant band for writing)

#### 4.3 Faculty assignment
- [ ] BullMQ auto-assign: round-robin **or** least workload (`pending` + `in_review`)
- [ ] Admin manual reassign UI
- [ ] Faculty dashboard tabs: Pending / In Review / Done (own assignments only)

#### 4.4 Faculty review UI
- [ ] Open submission → auto flip to `in_review`
- [ ] Score Task Achievement / Response, Coherence, Lexical, Grammar
- [ ] Feedback text
- [ ] Save → compute band → `reviewed`
- [ ] Audit log on score save

#### 4.5 Notifications
- [ ] `notifications` table
- [ ] On writing reviewed: WebSocket push + DB row (+ optional email later)
- [ ] Student “your writing was graded — Band X.X”
- [ ] Faculty “new submission assigned” push
- [ ] Mark as read API + UI badge

**Phase 4 exit criteria:** End-to-end Writing Task 1 & 2 from student submit → faculty score → student notification.

---

### Phase 5 — Mock tests + admin analytics `[ ]`

#### 5.1 Mock test model
- [ ] `mock_tests` (title; reading / listening / W1 / W2 paper FKs; schedule; status draft/launched/closed)
- [ ] `mock_test_assignments` (mock_test, student, status, overall_band_score)
- [ ] Admin UI: pick 4 published papers → audience → launch
- [ ] Launch creates assignments for selected students or all active
- [ ] Scheduled launch via BullMQ delayed job (`scheduled_launch_at`)

#### 5.2 Attempt linkage
- [ ] Student starts each skill under mock_test_id on `test_attempts`
- [ ] Overall band only when all required skills complete (R/L immediate; W after review)

#### 5.3 Admin analytics dashboard
- [ ] Attempted count / completion %
- [ ] Average band per skill
- [ ] Pending writing review count
- [ ] Per-student drill-down (reuse students table UX from marketing preview)

**Phase 5 exit criteria:** Admin launches a mock; students appear in assignments; admin sees live completion stats.

---

### Phase 6 — Student progress dashboard `[ ]`

#### 6.1 Aggregate table
- [ ] `student_progress` denormalized fields (completed counts per skill, avg bands)
- [ ] Update via job/trigger after every graded attempt / writing review
- [ ] Never compute “X of 500” by full attempt scan on page load

#### 6.2 Student UI
- [ ] Progress bars per skill (`completed / 500` or configured target)
- [ ] Band trend chart
- [ ] Latest notifications list
- [ ] History of attempts with scores

**Phase 6 exit criteria:** Student dashboard matches aggregate table; updates within seconds of grading.

---

### Phase 7 — Hardening, integrity, ops `[ ]`

#### 7.1 Anti-cheating / integrity
- [ ] Server timer (already Phase 3 — re-verify)
- [ ] Tab blur / `visibilitychange` logged on attempt metadata (admin-visible, not auto-penalize)
- [ ] Rate-limit “start test” API
- [ ] One active attempt constraint enforced under load
- [ ] Soft paste-disable on writing (re-verify)

#### 7.2 Audit & compliance
- [ ] Audit log coverage: user mgmt, score edits, reassignments, paper publish
- [ ] Dispute-ready: who changed what score when

#### 7.3 Background workers (separate process)
- [ ] Auto-submit expired attempts
- [ ] Auto-grade R/L
- [ ] Faculty auto-assign
- [ ] Notifications
- [ ] Band / progress aggregate updates
- [ ] Workers **not** in same process as HTTP server in production

#### 7.4 Caching
- [ ] Published paper lists
- [ ] Band conversion tables
- [ ] Faculty workload counts

#### 7.5 Production AWS
- [ ] ECS Fargate app containers (2+) behind ALB
- [ ] Separate worker service(s)
- [ ] RDS Postgres (+ backup policy; read replica when needed)
- [ ] ElastiCache Redis
- [ ] S3 + CloudFront
- [ ] CloudWatch metrics + Grafana dashboards (queue backlog, active attempts, p95 latency, pool saturation)

#### 7.6 Observability checklist
- [ ] DB connection pool alerts
- [ ] BullMQ backlog length
- [ ] p95 API latency
- [ ] Active test-attempt gauge
- [ ] Error tracking (optional Sentry — mark if adopted)

---

## B. Data model inventory (tick when migrated + used in code)

- [x] `users`
- [x] `audit_logs`
- [x] `refresh_tokens` (supporting auth)
- [x] `sections`
- [x] `questions`
- [x] `papers`
- [x] `paper_questions`
- [x] `writing_prompts`
- [ ] `test_attempts`
- [ ] `answers`
- [ ] `band_conversion`
- [ ] `writing_submissions`
- [ ] `writing_scores`
- [ ] `notifications`
- [ ] `mock_tests`
- [ ] `mock_test_assignments`
- [ ] `student_progress`

---

## C. Module boundaries (NestJS) — tick when module exists + owned APIs

- [x] **Auth** — login, refresh, logout, me, guards, roles
- [x] **Users** — admin list/create/deactivate/bulk-import (+ audit)
- [x] **Papers** — bank CRUD, sections, attach questions, writing prompt, publish rules
- [ ] **Media** — signed upload → S3 URLs
- [ ] **TestEngine** — start, autosave, submit, timer, Redis
- [ ] **Grading** — primitive graders + band conversion
- [ ] **WritingReview** — queue, assign, score, rubric
- [ ] **MockTests** — assemble, launch, assignments
- [ ] **Progress** — aggregates + student dashboard APIs
- [ ] **Notifications** — persist + Socket.io fan-out
- [ ] **Audit** — append-only log service

---

## D. Frontend surfaces inventory

### Public
- [x] Marketing `/`
- [x] Login `/login` (wired to API)

### Admin portal
- [x] Dashboard overview shell
- [x] Users (students / faculty)
- [ ] Question bank
- [ ] Paper builder + preview
- [ ] Content import
- [ ] Mock test create / launch
- [ ] Analytics (attempts, bands, pending reviews)
- [ ] Audit log viewer (optional UI)

### Faculty portal
- [x] Shell home
- [ ] Review queue (Pending / In Review / Done)
- [ ] Submission detail + rubric scorer
- [ ] Notifications

### Student portal
- [x] Shell home
- [ ] Home / assigned mocks
- [ ] Take Reading (CBT)
- [ ] Take Listening (CBT)
- [ ] Take Writing
- [ ] Results
- [ ] Progress dashboard
- [ ] Notifications

### Shared UI packages
- [ ] Reading/Listening `QuestionRenderer` + 6 primitives
- [ ] Audio player
- [ ] Diagram label
- [ ] Timer display (server-driven)
- [ ] Auth forms

---

## E. Reading primitives coverage matrix (must stay 100%)

| Primitive | Official types covered | Component | Grader | Done |
|-----------|------------------------|-----------|--------|------|
| `radio_select` | MCQ one · TFNG · YNNG | [x] | [ ] | [x] |
| `checkbox_multi` | MCQ multi | [x] | [ ] | [x] |
| `text_blank` | Sentence/Note/Table/Flow/Short typed | [x] | [ ] | [x] |
| `drag_drop_bank` | Summary from list · Matching endings | [x] | [ ] | [x] |
| `classification_grid` | Matching info/headings/features | [x] | [ ] | [x] |
| `diagram_label` | Diagram/plan/map labels | [x] | [ ] | [x] |

- [ ] Listening confirmed reusing same primitives (only pane swaps to audio)

---

## F. Critical flows (E2E acceptance — tick only after manual test)

1. [ ] Admin creates faculty + student → both can log in with correct portal
2. [ ] Admin imports/publishes Reading paper with ≥3 different primitives
3. [ ] Student starts Reading → autosave → refresh → answers restored
4. [ ] Timer expires → server auto-submits → band shown
5. [ ] Student completes Listening with CDN audio → graded
6. [ ] Student submits Writing → faculty auto-assigned → scores → student notified
7. [ ] Admin launches mock (4 papers) → students assigned → completion stats update
8. [ ] Student progress counters increment without full-table scan latency
9. [ ] Faculty cannot see another faculty’s unassigned submissions
10. [ ] Student cannot start second concurrent attempt on same paper
11. [ ] Admin score/user change appears in audit log
12. [ ] Tab-switch events visible to admin on attempt (if Phase 7 done)

---

## G. Explicitly out of scope for v1 (do not build unless decided)

Mark intentional deferrals so they are not “forgotten features”:

- [ ] Microservices split
- [ ] Kubernetes
- [ ] RabbitMQ / second broker
- [ ] AI auto-scoring of writing (faculty is source of truth in v1)
- [ ] Speaking module
- [ ] Mobile native apps
- [ ] Multi-tenant SaaS for many institutes (can design hooks later)
- [x] **Offline / offline-first / offline exam mode** — **explicitly out of scope forever for this product**. Online-only. Attempts require a live connection. Autosave is online-to-server only.

> **Product decision (locked):** No offline capability of any kind. Server-authoritative timer + online autosave only. Marketing and product copy must not promise offline-safe attempts.

---

## H. Immediate next steps (start here)

1. [x] Confirm monorepo layout (`apps/web`, `apps/api`, `packages/shared`)
2. [x] Confirm ORM + migration tool — **Prisma**
3. [x] Offline policy locked — **none**; online-only
4. [x] Scaffold NestJS + Postgres + Redis locally
5. [x] Phase 1 Auth + three portal shells + admin user management
6. [~] Phase 2 — schema + API + radio/text/diagram CBT + 10 PTP papers imported
7. [ ] Next: `checkbox_multi` / `drag_drop_bank` / graders; tighten diagram coordinates

---

## Document control

| Field | Value |
|-------|--------|
| Source blueprint | IELTS Practice Platform — System Architecture & Workflow Document |
| Tracker file | `docs/PROGRESS.md` |
| Update rule | Tick only when implemented **and** verified; note date in git commit |
| Owner | Product engineering |

---

*Ready to execute. When you say go, we start at **H. Immediate next steps** (monorepo + Nest + Auth), not by jumping into the test UI.*
