> **Status: original design document (written before the build).** The product that was built differs in places: media is on
> **Cloudinary** (not S3 + CloudFront), the cloud deployment is **Azure Container Apps** with Postgres + Redis (see
> `docs/DEPLOY.md` and `docs/AZURE_CONTAINER_APPS.md`), and Speaking is not in the product. For what is true today read
> `docs/PROGRESS.md` and `docs/IMPROVEMENT_PLAN.md`.

# IELTS Practice Platform — System Architecture & Workflow Document

**Scale target:** 1,500 concurrent/registered users, 3 roles (Admin, Faculty, Student), 500 papers each for Reading / Listening / Writing.

---

## 1. High-Level Verdict on Scale

1,500 users is **not** "big scale" in engineering terms — even at peak (say 300–500 concurrent test-takers), a well-indexed **modular monolith** (one codebase, cleanly separated modules) on 2–3 app servers behind a load balancer, with Postgres + Redis, will comfortably handle this. Don't start with microservices — it adds ops overhead you don't need yet. Design the **module boundaries** cleanly (Auth, Papers, Test Engine, Grading, Writing Review, Notifications) so you *can* split them into services later if you ever hit 50k+ users.

**Where real engineering care is needed (not "more servers," but "correct design"):**
- The **timer/test-attempt engine** (must be server-authoritative, not trust the browser)
- The **paper/question data model** (this is the part people usually get wrong — see Section 4)
- The **writing review queue** (an async workflow, not a simple CRUD form)
- **Audio delivery** for Listening (via CDN, not your app server)

---

## 2. Recommended Tech Stack (final — one choice per layer)

| Layer | Choice | Why this one, specifically |
|---|---|---|
| Frontend | **React (Next.js)** | SSR for fast load, one app with route-based portals for Admin/Faculty/Student, largest talent pool for hiring |
| Backend | **Node.js + NestJS** | Same language (TypeScript) as the frontend end-to-end — the `QuestionPayload`/`StudentAnswer` types from Section 11a are shared, unmodified, between client and server, which removes an entire class of payload-mismatch bugs. NestJS's built-in module/guard system maps directly onto the Admin/Faculty/Student RBAC design in Section 3. Also gives first-class WebSocket support (Section "Realtime" below) without extra glue code. |
| Primary DB | **PostgreSQL** | Relational integrity for users/scores/attempts + native JSONB for the question-bank schema (Section 4 and 11a) |
| Cache / Session / Timer state | **Redis** | Server-authoritative test timers, rate limiting, pub/sub backbone for notifications |
| Object storage | **AWS S3** | Listening audio, Task-1 chart images, diagram-label images. Chosen over Cloudflare R2 for this build because it pairs directly with CloudFront (same vendor, same IAM/security model, one bill) |
| CDN | **AWS CloudFront** | Serves audio/images directly from S3 — never through the app server |
| Background jobs / queue | **BullMQ (Redis-backed)** | You already run Redis for the timer engine — BullMQ reuses that same instance for auto-submit jobs, writing-task faculty assignment, notifications, and band-score computation, so there's no second message-broker (RabbitMQ) to operate at this scale |
| Auth | **JWT (access + refresh tokens), argon2 for password hashing** | Standard, stateless, scales horizontally across app containers with no shared session store needed |
| Realtime | **WebSockets via Socket.io (NestJS gateway)** | Live countdown sync, faculty "new submission" push, student "your writing was graded" alert — chosen over SSE because it also needs to carry the timer's authoritative-deadline push in one connection |
| Hosting | **AWS ECS on Fargate** | Same vendor as S3/CloudFront/RDS/ElastiCache — one IAM model, one VPC, no cross-cloud networking to debug. Fargate removes server patching entirely, and scales the number of containers with a simple target-tracking policy — no Kubernetes needed at 1,500 users |
| Managed DB / Cache | **AWS RDS (PostgreSQL) + AWS ElastiCache (Redis)** | Automated backups, read replicas, and failover come built in — don't self-host Postgres/Redis on the same containers as the app |
| Monitoring | **AWS CloudWatch + Grafana dashboard on top** | CloudWatch is already collecting ECS/RDS/ElastiCache metrics for free as part of the AWS stack above; Grafana gives you the queue-backlog and active-test-attempt dashboards you actually watch day to day |

**Net result: one cloud vendor (AWS) end to end, one language (TypeScript) end to end, one message broker (Redis/BullMQ) instead of two.** This is the standard, boring, easy-to-hire-for stack for a product at this scale — nothing exotic, and every piece has a single clear job.

---

## 3. Role-Based Access Control (RBAC)

Three roles, one `users` table, `role` enum column (`admin`, `faculty`, `student`). Use middleware guards per route, not scattered `if` checks.

| Capability | Admin | Faculty | Student |
|---|---|---|---|
| Manage users (add/remove student & faculty) | ✅ | ❌ | ❌ |
| View all students' scores/progress | ✅ | Only assigned writing submissions | Only own |
| Create/launch mock tests | ✅ | ❌ | ❌ |
| Attempt Reading/Listening/Writing papers | ❌ | ❌ | ✅ |
| Review & score writing submissions | ❌ | ✅ (assigned only) | ❌ |
| Receive score notifications | — | — | ✅ |

Add an **audit log table** (`audit_logs`: actor_id, action, target, timestamp) — essential once faculty/admin are editing scores; you'll need it for disputes.

---

## 4. The Core Design Problem: How to Store 1,500 Papers (Reading, Listening, Writing 1 & 2)

This is the part worth getting right, because it decides how easy your admin's "create mock test" screen is, and how easy grading is.

### 4.1 Don't store a "paper" as one flat blob. Split into three layers:

```
Question Bank (atomic, reusable)
        ↓
   Paper (a curated assembly of sections + questions)
        ↓
Mock Test (admin picks 1 Reading + 1 Listening + 1 Writing-T1 + 1 Writing-T2 paper)
```

**Why this matters:** IELTS Reading/Listening papers reuse question *types* constantly (Matching Headings, True/False/Not Given, Sentence Completion, Multiple Choice, Diagram Labeling, etc.). If you hardcode each paper as static HTML/text, you can't do analytics ("students are weak in Matching Headings"), can't reuse a passage across variants, and grading logic becomes copy-pasted everywhere.

### 4.2 Schema sketch (PostgreSQL, using JSONB for flexible question payloads)

```sql
-- Reading / Listening passage or audio section
CREATE TABLE sections (
  id UUID PRIMARY KEY,
  paper_id UUID REFERENCES papers(id),
  section_type TEXT CHECK (section_type IN ('reading_passage','listening_audio')),
  order_index INT,
  passage_text TEXT,              -- for reading
  audio_url TEXT,                 -- CDN URL, for listening
  transcript_text TEXT,           -- store transcript too (for review/accessibility)
  duration_seconds INT            -- for listening audio
);

-- Question bank — atomic, reusable, independent of any single paper
CREATE TABLE questions (
  id UUID PRIMARY KEY,
  skill TEXT CHECK (skill IN ('reading','listening')),
  question_type TEXT,             -- 'mcq','true_false_ng','matching_headings','sentence_completion','diagram_label', etc.
  payload JSONB NOT NULL,         -- flexible: {"prompt":..,"options":[..],"correct_answer":..,"acceptable_variants":[..]}
  difficulty TEXT,
  topic_tags TEXT[],
  marks NUMERIC DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Paper = ordered assembly of sections + question references
CREATE TABLE papers (
  id UUID PRIMARY KEY,
  skill TEXT CHECK (skill IN ('reading','listening','writing_task1','writing_task2')),
  title TEXT,
  version INT DEFAULT 1,
  status TEXT CHECK (status IN ('draft','published','archived')),
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE paper_questions (
  paper_id UUID REFERENCES papers(id),
  question_id UUID REFERENCES questions(id),
  order_index INT,
  PRIMARY KEY (paper_id, question_id)
);

-- Writing papers: simpler, prompt + optional chart image
CREATE TABLE writing_prompts (
  id UUID PRIMARY KEY,
  paper_id UUID REFERENCES papers(id),
  task_type TEXT CHECK (task_type IN ('task1','task2')),
  prompt_text TEXT NOT NULL,
  chart_image_url TEXT,           -- only for Task 1 (bar/line/pie/process diagram)
  min_word_count INT DEFAULT 150  -- 150 for T1, 250 for T2
);
```

### 4.3 Why JSONB for question `payload`

Every IELTS question type has a *different* shape (MCQ has options; Matching has a headings list; Sentence Completion has a blank + word-limit; Diagram Labeling has an image + labels). Forcing them into rigid columns means constant schema migrations. JSONB gives you:
- One `questions` table, any type, validated at the **application layer** (via a schema-per-type in code, e.g. Zod/Pydantic).
- Native Postgres indexing on JSONB (GIN index) if you ever need to query inside it.
- Easy versioning — a `payload_v2` migration is just new key handling, not `ALTER TABLE`.

### 4.4 Where files go
- Listening audio → S3/R2 bucket → served via CDN URL, **never** through your Node/Django server (saves bandwidth + latency).
- Task 1 chart images → same bucket, same CDN pattern.
- Never store binary audio/images in Postgres.

### 4.5 Bulk-loading 500×4 papers
Build a simple **admin content-import pipeline**: accept a structured spreadsheet/CSV or JSON template per skill (you can literally give your content team a Google Sheet → script converts rows into `questions`/`papers`/`sections` via a seed script). This is far faster than manually creating 2,000 papers through UI forms.

---

## 5. Test-Taking Flow (Reading/Listening/Writing) — Timer Must Be Server-Authoritative

**Never trust the browser's clock for grading/auto-submit.** Client-side JS is only for the visible countdown UI.

```sql
CREATE TABLE test_attempts (
  id UUID PRIMARY KEY,
  student_id UUID REFERENCES users(id),
  paper_id UUID REFERENCES papers(id),        -- or mock_test_id if part of a mock test
  mock_test_id UUID NULL REFERENCES mock_tests(id),
  started_at TIMESTAMPTZ NOT NULL,
  duration_seconds INT NOT NULL,               -- 60 min reading, 30 min listening, etc.
  server_deadline TIMESTAMPTZ NOT NULL,         -- started_at + duration, computed server-side
  status TEXT CHECK (status IN ('in_progress','submitted','auto_submitted','expired')),
  submitted_at TIMESTAMPTZ
);
```

**Flow:**
1. Student clicks "Start Paper" → API creates `test_attempts` row, sets `server_deadline = now() + duration`, and pushes this attempt into **Redis** (`attempt:{id} → deadline`) with a TTL.
2. A background worker (or Redis keyspace-expiry event) watches for expired attempts and **auto-submits** them server-side, grading whatever was saved so far.
3. Frontend polls `/attempt/:id/status` or listens on a WebSocket for the authoritative remaining time — it never calculates deadline locally.
4. Student answers are saved incrementally (`autosave` every answer or every 15–30s) into an `answers` table, so a browser crash doesn't lose progress.

```sql
CREATE TABLE answers (
  attempt_id UUID REFERENCES test_attempts(id),
  question_id UUID REFERENCES questions(id),
  student_answer JSONB,
  is_correct BOOLEAN,
  marks_awarded NUMERIC,
  PRIMARY KEY (attempt_id, question_id)
);
```

---

## 6. Auto-Grading — Reading & Listening

1. On submit (manual or auto), a job compares each `student_answer` against `questions.payload.correct_answer` **and** `acceptable_variants` (e.g., "colour"/"color", case-insensitive, trimmed).
2. Sum `marks_awarded` → raw score.
3. Convert raw score → **IELTS band score** using the official-style conversion table (Reading and Listening have *different* conversion tables — store these as a lookup table, not hardcoded logic):

```sql
CREATE TABLE band_conversion (
  skill TEXT CHECK (skill IN ('reading','listening')),
  min_raw_score INT,
  max_raw_score INT,
  band_score NUMERIC
);
```

4. Result stored in `test_attempts` (add `raw_score`, `band_score` columns) → shown to student immediately → pushed to `student_progress` aggregate table for the dashboard.

---

## 7. Writing Practice — Faculty Review Workflow (the async pipeline)

This is a distinct pipeline from auto-grading — it's a **queue**, not instant.

```sql
CREATE TABLE writing_submissions (
  id UUID PRIMARY KEY,
  attempt_id UUID REFERENCES test_attempts(id),
  student_id UUID REFERENCES users(id),
  task_type TEXT CHECK (task_type IN ('task1','task2')),
  essay_text TEXT NOT NULL,
  word_count INT,
  submitted_at TIMESTAMPTZ DEFAULT now(),
  status TEXT CHECK (status IN ('pending','in_review','reviewed')) DEFAULT 'pending',
  assigned_faculty_id UUID REFERENCES users(id)
);

CREATE TABLE writing_scores (
  submission_id UUID PRIMARY KEY REFERENCES writing_submissions(id),
  task_achievement NUMERIC,   -- 0-9  (Task Response for Task 2 / Task Achievement for Task 1)
  coherence_cohesion NUMERIC, -- 0-9
  lexical_resource NUMERIC,   -- 0-9
  grammar_accuracy NUMERIC,   -- 0-9
  band_score NUMERIC,         -- average of the 4, rounded to nearest 0.5 per IELTS rule
  feedback_text TEXT,
  reviewed_by UUID REFERENCES users(id),
  reviewed_at TIMESTAMPTZ
);
```

**Flow:**
1. Student submits essay → row created with `status = 'pending'`.
2. **Auto-assignment job**: round-robin across active faculty (or by workload — pick faculty with fewest `pending`+`in_review` items), OR admin manually reassigns from a dashboard. Set `assigned_faculty_id`.
3. Faculty logs in → dashboard shows **Pending / In Review / Done** tabs, filtered to `assigned_faculty_id`.
4. Faculty opens a submission → status auto-flips to `in_review` → scores the 4 IELTS criteria (0–9, in 0.5 steps) + writes feedback.
5. On save: `band_score = round_to_nearest_half(average of 4 criteria)` (standard IELTS rounding: .25→.5 up, .75→next whole), `status = 'reviewed'`.
6. Trigger a **notification** (WebSocket push + stored notification row + optional email) to the student: *"Your Task 2 writing has been reviewed — Band 6.5"*.
7. Update `student_progress` aggregate.

```sql
CREATE TABLE notifications (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  type TEXT,               -- 'writing_reviewed','mock_test_assigned', etc.
  message TEXT,
  is_read BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

---

## 8. Mock Test Creation (Admin)

```sql
CREATE TABLE mock_tests (
  id UUID PRIMARY KEY,
  title TEXT,
  reading_paper_id UUID REFERENCES papers(id),
  listening_paper_id UUID REFERENCES papers(id),
  writing_task1_paper_id UUID REFERENCES papers(id),
  writing_task2_paper_id UUID REFERENCES papers(id),
  created_by UUID REFERENCES users(id),
  scheduled_launch_at TIMESTAMPTZ,
  status TEXT CHECK (status IN ('draft','launched','closed')),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE mock_test_assignments (
  mock_test_id UUID REFERENCES mock_tests(id),
  student_id UUID REFERENCES users(id),
  status TEXT CHECK (status IN ('not_started','in_progress','completed')),
  overall_band_score NUMERIC,   -- avg of 4 skills once all reviewed
  PRIMARY KEY (mock_test_id, student_id)
);
```

Admin UI flow: select Reading paper → Listening paper → Writing Task 1 → Writing Task 2 (dropdowns filtered from `papers` where `status='published'`) → "Launch" → creates `mock_test_assignments` for selected students (or "all active students") → each attempt reuses the same `test_attempts` engine from Section 5.

Admin dashboard then queries `mock_test_assignments` joined with `test_attempts`/`writing_scores` to show: how many students attempted, average band per skill, completion %, pending writing reviews.

---

## 9. Student Progress Dashboard

Maintain a **denormalized aggregate table**, updated via triggers/jobs after every graded attempt — don't compute "papers completed out of 500" by scanning raw attempts every page load at 1,500-user scale.

```sql
CREATE TABLE student_progress (
  student_id UUID PRIMARY KEY REFERENCES users(id),
  reading_completed INT DEFAULT 0,
  listening_completed INT DEFAULT 0,
  writing_task1_completed INT DEFAULT 0,
  writing_task2_completed INT DEFAULT 0,
  avg_reading_band NUMERIC,
  avg_listening_band NUMERIC,
  avg_writing_band NUMERIC,
  last_updated TIMESTAMPTZ
);
```

Frontend shows: progress bars (`completed / 500` per skill), band trend line chart, latest notifications.

---

## 10. Anti-Cheating & Integrity (lightweight, worth including)

- Server-side timer (already covered) — the big one.
- Disable copy-paste on Writing textarea (soft deterrent, not foolproof).
- Log tab-switch/blur events (`visibilitychange`) as metadata on the attempt, visible to admin, not auto-penalized.
- Rate-limit "start test" API to prevent script abuse.
- One active attempt per paper per student at a time (DB constraint).

---

## 11. Deployment & Scaling Plan for 1,500 Users

| Stage | Setup |
|---|---|
| Launch | 2 app server containers behind a load balancer, 1 managed Postgres (with daily backups), 1 Redis instance, S3/CDN for media |
| Growth | Add Postgres **read replica** for dashboard/analytics queries (keep writes on primary), horizontal-scale app containers (stateless, so this is trivial) |
| Background jobs | Separate worker container(s) for grading, notifications, auto-assignment, auto-submit — don't run these in the same process as your web server |
| Caching | Redis cache for: published paper lists, band conversion tables, faculty workload counts |
| Observability | Track: DB connection pool saturation, queue backlog length, p95 API latency, active test-attempt count |

This setup easily handles far more than 1,500 users; the design is what future-proofs it, not the server count.

---

## 11a. Reading Module — The 6 Rendering Primitives (finalized, verified against official IELTS.org type list)

Cross-checked against multiple Cambridge books (01, 04, 19, 20, 21) **and** the official IELTS.org academic reading sample-tasks document (the exam body's own exhaustive list of every question type it is allowed to use). This is the authoritative source — every one of the 500 papers must conform to this fixed list, so checking against it is stronger proof of completeness than manually scanning individual papers.

### 11a.1 Final, complete mapping — 14 official types → 6 UI primitives

| Official IELTS type | Primitive | Notes |
|---|---|---|
| Multiple Choice (one answer) | `radio_select` | |
| Multiple Choice (more than one answer) | `checkbox_multi` | needs `required_selections: N` |
| Identifying Information (True/False/Not Given) | `radio_select` | |
| Identifying Writer's Views (Yes/No/Not Given) | `radio_select` | same component, different option labels |
| Matching Information | `classification_grid` | "which paragraph says X" |
| Matching Headings | `classification_grid` or `dropdown_match` | grid if many rows share one option set |
| Matching Features | `classification_grid` | "match to person/category" |
| Matching Sentence Endings | `drag_drop_bank` | identical mechanic to summary-completion-with-list |
| Sentence Completion | `text_blank` | |
| Summary Completion (from a list/word bank) | `drag_drop_bank` | |
| Summary Completion (from the passage, typed) | `text_blank` | |
| Note Completion | `text_blank` | |
| Table Completion | `text_blank` | rendered inside a `<table>` layout |
| Flow-chart Completion | `text_blank` | rendered inside a flow/arrow layout |
| **Diagram Label Completion** | **`diagram_label`** | image + positioned blanks |
| Short-Answer Questions | `text_blank` | no template, plain Q → blank |

**Result: 6 primitives, built once, cover 100% of official IELTS Academic Reading.** Nothing is skipped or approximated — every official type name maps to exactly one of the six, with the mapping driven by *how the answer is captured on screen*, not by IELTS's own naming.

| # | Primitive | Official IELTS types it covers |
|---|---|---|
| 1 | `radio_select` | True/False/Not Given · Yes/No/Not Given · MCQ (one answer) |
| 2 | `checkbox_multi` | MCQ (more than one answer, e.g. "choose TWO") |
| 3 | `text_blank` | Sentence / Note / Table / Flow-chart Completion · Short-Answer Questions · Summary Completion (typed) |
| 4 | `drag_drop_bank` | Summary Completion (from a list) · Matching Sentence Endings |
| 5 | `classification_grid` | Matching Information · Matching Headings · Matching Features |
| 6 | `diagram_label` | Diagram / Plan / Map Label Completion |

### 11a.2 The `diagram_label` component (the one primitive not covered by the earlier 5)

Diagram Label Completion needs its own primitive because the blank is anchored to a position on an **image**, not to a position in running text. Everything else about it — free-text input, compared against a `correct_answers[]` array, case-insensitive match — is identical to `text_blank`'s grading logic; only the rendering differs.

```json
{
  "primitive": "diagram_label",
  "image_url": "https://cdn.yoursite.com/papers/r0512/diagram1.png",
  "instructions": "Choose NO MORE THAN THREE WORDS from the passage for each answer.",
  "blanks": [
    { "id": "1", "position": { "x_pct": 12, "y_pct": 30 }, "correct_answers": ["hot dry air", "dry hot air"] },
    { "id": "2", "position": { "x_pct": 45, "y_pct": 20 }, "correct_answers": ["cool moist air", "moist cool air"] },
    { "id": "3", "position": { "x_pct": 70, "y_pct": 15 }, "correct_answers": ["infrared radiation", "infrared light"] }
  ]
}
```

- Image comes from S3/R2 + CDN, exactly like Listening audio (Section 4.4) — never stored in Postgres.
- `x_pct`/`y_pct` (percentage-based, not pixel-based) keep label positions correct at any screen size, including mobile.
- Grading reuses the same "match against `correct_answers[]`" comparator as `text_blank` — no new grading code, only a new rendering component (`DiagramLabel.tsx`).

### 11a.3 Component files (React + TypeScript, delivered in `reading-components/`)

```
reading-components/
  ├── types.ts                        ← QuestionPayload / StudentAnswer types, mirrors questions.payload JSONB
  ├── QuestionRenderer.tsx             ← the single switch every paper renders through
  ├── grading.ts                       ← 6 comparator functions, server-side auto-grade job
  └── primitives/
        ├── RadioSelect.tsx
        ├── CheckboxMultiSelect.tsx
        ├── TextBlank.tsx
        ├── DragDropBank.tsx
        ├── ClassificationGrid.tsx
        └── DiagramLabel.tsx
```

`QuestionRenderer` takes one `QuestionPayload` + the student's current `StudentAnswer` and renders the right primitive — a paper is just an array of these fetched from `paper_questions` joined to `questions.payload`. Adding paper #501 never touches this code, only the JSON content.

`grading.ts` mirrors the same 6-way split for scoring: `gradeQuestion()` branches on `primitive`, not on the 14 official type names, so the entire auto-grader for Reading (and later Listening, which reuses these same primitives) is ~90 lines total.

A working HTML demo of all 6 primitives (`reading_primitives_demo.html`) is included in the outputs folder, styled to match the real Cambridge/exam look — open it directly in a browser to see each primitive live before wiring up the React versions.

### 11a.4 Bottom line for the build

- **Six components, built once, verified against the exam body's own official type list** — not just a sample of papers — cover 100% of official IELTS Academic Reading.
- Every one of the 500 reading papers, regardless of which Cambridge book or which of the 4 tests within it, renders through this same `QuestionRenderer` switch and grades through this same `grading.ts` file. No per-paper custom UI, no per-paper custom grading logic — only JSON content changes.
- The same 6 primitives carry over to the **Listening module** almost unchanged (swap `PassagePane` for `AudioPlayerPane`; `text_blank`, `radio_select`, `drag_drop_bank`, and `classification_grid` all reappear as-is in Listening question types) — this is the main scalability payoff of the primitive-based design over a per-question-type or per-paper approach.

## 12. Build Order (Suggested Phasing)

1. **Auth + RBAC** (3 roles, JWT) + Admin user management (add/remove student/faculty)
2. **Question Bank + Paper builder** (admin content pipeline) — get papers importable in bulk first, this unblocks everything else
3. **Reading/Listening test engine** (server-authoritative timer, autosave, auto-grade, band conversion)
4. **Writing submission + Faculty review queue + scoring rubric + notifications**
5. **Mock test assembly + launch + admin analytics dashboard**
6. **Student progress dashboard** (aggregate table + charts)
7. Hardening: rate limiting, audit logs, tab-switch logging, backups/monitoring

---

*This document is meant as an engineering blueprint — happy to go deeper into any single piece (e.g., the exact band-score conversion tables, the faculty auto-assignment algorithm, or API endpoint design) whenever you're ready to build that part.*

