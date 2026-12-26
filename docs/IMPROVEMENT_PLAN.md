# IeltsEdge — Code Improvement Plan

Source: a full read-only audit of `apps/api`, `apps/web`, `packages/shared`, `scripts/`, `deploy/` and CI.
Scope: **code only** — correctness, security-in-code, performance, structure.
Findings come from reading the code; nothing was run. Items marked **(verified)** were re-checked directly in the code, the rest come from the audits and must be re-confirmed by a failing test **before** being fixed.

## Progress tracker (updated 2026-10-24)

**81 of 95 items done (about 85%), and 12 more partly done.** Phase 6 is mostly done (branch `perf/phase-5-leftovers`). Weighted by risk (Phases 0-2 hold
the most dangerous findings, and all of those are done) it is higher. "Done" means implemented and tested **on branches**: nothing is merged or deployed, and CI has not
run on any of it yet.

| Phase | Items | Done | State |
|---|---|---|---|
| 0 Safety net | 8 | 8 | Done. Browser test not yet in CI. |
| 1 Exam integrity | 10 | 10 | Done. 1.4 closed by decision (retake after leaving stays allowed). |
| 2 Exam reliability | 17 | 17 | Done. 2.3 (dropped connection) built 2026-10-24 on `feat/offline-exam`. |
| 3 Scoring correctness | 7 | 7 | Done. Listening keys 84/84, Reading repairs, the exam-vs-stored grading fix, IELTS answer-matching rules (3.1), Writing band (Task 1 out of 3, Task 2 out of 6) (3.6), mock overall labelled as an estimate (3.7). Open: 6 arguable answers need the printed publisher key. Branches `fix/phase-3-scoring`, `feat/grading-qa-check`, `fix/answer-matching`, `fix/writing-band-weighting`, `fix/mock-overall-label`. |
| 4 Admin / CMS / API hardening | 19 | 15 | 15 done (4.18 contact form now done), 4 mostly done (4.8, 4.10, 4.15, 4.16: a durable queue, the IP-throttle choice and Cloudinary clean-up are left). Branches `feat/phase-4-hardening`, `feat/contact-form`. |
| 5 Performance | 23 | 17 | 17 done; 6 partly done (5.8, 5.12, 5.13, 5.18, 5.19, 5.22). Exam journey for 1,500 students 77.7 s -> 35.8 s; submit p50 -65%; auto-submit tail 10.8 s -> 2.7 s. Branches `perf/phase-5`, `perf/phase-5-leftovers`. See the Phase 5 status table. |
| 6 Structure and cleanup | 11 | 7 | 6.1, 6.2, 6.6, 6.7, 6.9, 6.10, 6.11 done; 6.3, 6.4, 6.5, 6.8 partly. See the Phase 6 status table. Branch `perf/phase-5-leftovers`. |

Legend: done, deferred, not started.

**Phase 0:** 0.1 done, 0.2 done, 0.3 done, 0.4 done, 0.5 done, 0.6 done, 0.7 done (CI wiring pending), 0.8 done.
**Phase 1:** 1.1 done, 1.2 done, 1.3 done, 1.4 closed by decision, 1.5 done, 1.6 done, 1.7 done, 1.8 done, 1.9 done, 1.10 done.

### What has been verified, and how

| Check | Status |
|---|---|
| Unit and integration tests (shared 152, API 309, web 311, no expected failures left) | Passing |
| Typecheck, lint, build, `qa:grading` | Passing |
| New tests fail on the previous code with the exact symptom | Shown for 1.1, 1.5-1.8, 1.9, 1.10 |
| Race conditions reproduced against a real Postgres (not mocks) | Done |
| Browser tests (Playwright): Reading, Writing, refresh rule; local | Passing, stable over repeated runs |
| CMS scrubber vs all real passages (957) and listening parts (336), **local DB** | 0 differ, 0 newly failing |
| Grading vs the plain grader on 24 real papers / 438 real questions, **local DB** | All match (diagram labels not in the sample). **Circular for answer keys**: it answered with the stored key, so it could not see the missing Listening keys above. |
| Load: 1,500 students, 0 errors, exactly one submit audit each | Done (laptop numbers, relative only) |
| Auto-submit tail with Redis, 500 attempts | 9.2s (was 10.4s), one audit each |
| Manual click-through by the owner | **Partial.** Barron's Reading Test 1 opened and rendered; the refresh behaviour was seen. Not yet confirmed by hand: answering, saving, submit, review, Listening, Writing + faculty review, mock, admin screens. |
| CI on GitHub | **Not run** (no pull requests opened yet) |
| Real-data check against the Azure / production content | **Not done** (only the local database was checked) |
| Behaviour with Azure database latency | **Not measured** (grading now holds a connection for the whole close transaction) |
| Deployed anywhere | **No** |

### CRITICAL: Listening has no answer keys at all (found 2026-10-22, local database; corrected the same day)

**None of the published Listening papers has real answer keys.** A first measurement found only the typed blanks
(1,966 of 3,372 marks, stored with the placeholder key `_`). Looking at the authored CMS blocks showed it is worse:

| Listening question type | Authored answers | What is stored and scored |
|---|---|---|
| Typed blanks / notes / tables (1,966) | every value is an empty string | key `_`: a correct word scores zero |
| Multiple choice (606) | 0 of 606 have an answer | key silently set to **A**: choosing A earns the mark, the right answer usually does not |
| Matching statements (511) | 0 of 511 have an answer | key silently set to the first option |
| Reading, for comparison | 4,278 of 4,278 choice questions have answers; 0 of 12,744 marks lack a key | correct |

So roughly 92% of all Listening questions (3,108 of 3,360 across 84 papers) are scored against a made-up key, and
Listening bands are not meaningful. Reading is unaffected. Unknown: whether production is the same. Check first.

Why earlier checks missed it: the "real papers match the plain grader" check answered each question with its stored
key, so it agreed with itself; and the converter's silent fallback to the first option made choice questions look
valid. A real-data check must assert that every key is a real, authored answer. Item 3.4 below does that
(`findMissingAnswerKeys`), validated on the real content: 957 of 957 Reading passages complete, 0 of 336
Listening parts complete.

### Known behaviour kept on purpose
- Refreshing, closing or backgrounding the exam page ends the sitting ("This sitting has ended"); the student clicks
  "Start a new sitting". Owner decision 2026-10-22: this is the intended rule.

### Known problems confirmed but not yet fixed
- A stale attempt (no heartbeat for 3 minutes) is expired without being graded when the page is opened afresh or a new sitting starts; a student whose connection merely dropped is not affected (2.3, done).
- **Reading papers whose questions did not match their passage (found 2026-10-22, all repaired, LOCAL database).**
  The exam builds each part's questions live from the passage blocks and matches them to the stored questions by
  question number; a live question with no stored match gets a temporary id and its answers cannot be saved or
  scored. 11 of 403 published Reading/Listening papers were affected (no attempts exist on any of them). The
  owner's source files (`~/Desktop/ptp_readings/txt`) supplied the missing content and an answer key to check
  against. **All 403 papers are now consistent between the live view and the stored questions, and the seven PTP
  papers plus Official Guide 6 and 7 and Practice Tests Plus 2 Test 3 equal their source key on all 40 answers.**
  - PTP54: the fire-triangle blank was numbered last (9) instead of first (5); fixed, plus a stray
    "[Diagram / Illustration]" placeholder removed.
  - PTP68 (Q7-10), PTP72 (Q24-27), PTP75 (Q6-9): a diagram question group was never authored; the diagram image was
    attached to a neighbouring block instead. Rebuilt from the diagram images and the source keys; each is now 40 marks.
  - PTP69: a table numbered down its columns was relabelled in reading order (see "blank order" below).
  - PTP60 and Vol 2 Test 1: "choose TWO letters" worth one mark (both letters needed) could not be authored; see
    "marks on choose-several questions" below.
  - PTP289: the source key itself has a typo (heading "viii" in a list of i-vii); Paragraph D is "vii". Corrected.
  - Official Guide 6 and 7, Plus 2 Test 3: a word-list summary block had lost its list and showed nothing live;
    rebuilt as the typed note-completion the source and key describe. Official Guide 6 passage 2 was missing the
    marker for its seventh paragraph (heading question 20); added. "Choose TWO" blocks in Official Guide 6 and 7 and
    Plus 2 Test 3 carried placeholder answers (`A, B`) instead of the real ones (`C,E`; `B,E` and `A,E`; `C,D`).
  - Code changes: (1) a "choose several" question may carry `marks` ("choose TWO", worth one mark) and then needs
    every correct letter for that mark (before, one correct letter already earned it); (2) blanks authored out of
    reading order keep their authored order when renumbered, and a question starts at its lowest blank number.
    Both are covered by tests that fail on the old code. Affected data: PTP60 Q28-30, Vol 2 Test 1 Q23-24; the four
    out-of-order blocks are PTP69, Vol 2 Test 4, Vol 3 Test 6, Vol 5 Test 1.
  - **Found along the way, not yet done:** (a) a "choose several" block with placeholder answers (`A, B`) is not
    detected as missing a key, so more papers may carry wrong keys; the next step is to compare every Reading paper
    with its source file. (b) Vol 5 Test 1 totals 37 marks, not 40. (c) Prevention: turn the live-vs-stored
    comparison into a real test over the seed data and run it on publish and in CI. (d) Re-publishing from the CMS
    creates a NEW paper, so repairs were done in place instead; the CMS builder also has no control for `marks` or
    `anyOrderGroups` yet.
- **Reading answer keys compared with the owner's source files (2026-10-22, LOCAL database).** Each of the 319
  Reading papers was matched to its file in `~/Desktop/ptp_readings/txt` (318 matched) and every answer checked by
  question number. **Half of all "choose several" questions (96 of 163, in 74 papers) carried a placeholder key
  (`A, B`, `A, B, C` ...) instead of the real letters, so a student who answered them correctly was marked wrong.**
  The earlier "Reading keys are complete" check missed this because the placeholder is a valid-looking answer.
  90 of those questions in 68 papers were corrected from the source keys (real letters, and the lowercase option
  labels `c`/`d` made uppercase); each fix was applied in place (question ids unchanged, authored block and stored
  question updated together) and re-checked. Papers matching their source exactly: 210 of 318 before, **268 of 318
  after**; every one of the 403 papers is still consistent between the live view and the stored questions.
  Still open (needs a human look; the scripts are in the scratchpad, not committed):
  - Six "choose several" questions whose source letters do not fit the options the question has: Barron's Reading
    Test 2 Q38-40, PTP73 Q22-26, PTP247 Q27-33, Vol 4 Test 6 Q35-40 (options beyond I are missing from the block),
    PTP136 Q13 and PTP168 Q21 (three letters for one number).
  - Cambridge 3 Test 4 (ptp25): answers from Q18 to Q40 are shifted by one (a question is extra or missing).
  - PTP43: matching lists with merged option text and different letters (Q1-13, Q24-32).
  - PTP127 Q5, PTP234 Q40, Cambridge 1 Test 3 Q39-40 and Test 4 Q40, Vol 5 Test 1 (37 marks) and Test 4 Q39-40,
    PTP134 Q40: single answers or whole questions that differ or are missing.
  - About 80 typed-text answers differ in wording from the source (alternative spellings, extra or missing
    alternatives, a few source typos such as "flse"); not reviewed one by one.
  - The same comparison has not been run for Listening, which has no source files of this kind.
- **Display fixes found by the owner while testing (2026-10-22, local database).** (1) Every diagram question showed its
  picture twice or three times: 71 of 84 diagram blocks and 80 stored questions listed the same Cloudinary file under
  two upload versions and the screen drew one copy per entry. (2) Word-list summaries showed a third line
  "Write the correct letter, A-G, in boxes on your answer sheet." even for a list A-L, repeating what the instruction
  already said: the converter appended a hard-coded default to 220 stored summaries. Fixed in the converter (one picture
  per file, the newest upload; the extra line only when the instruction does not already say it, and then naming the
  real list) with tests that fail on the old code, and the existing data was cleaned (68 questions, 220 summaries, 93
  block entries). A full regeneration of the stored questions was deliberately not done: it would rewrite about 6,800
  rows for unrelated wording drift.
  A follow-up scan that converts every Reading and Listening paper into what the exam screen builds (403 papers, 1,293
  parts, 7,212 questions) found and fixed three more of the same kind: the sentence "Write the correct letter ..." was
  written twice in 31 authored instructions (the copy matching the real list was kept); a literal
  "[Diagram / Illustration]" placeholder was visible in 9 blocks (removed; PTP58 and PTP63 also had no picture at all,
  and the two diagrams already in Cloudinary were attached). **Repaired from the owner's screenshots and source files:** Cambridge 1 Test 1 Q26-28 (instruction said A-E over a list
  A-F), Cambridge 1 Test 3 Q35-38 (option H missing, instruction said A-E), Cambridge 6 Test 1 Q23-26 (options J and K
  missing), PTP127 Q37-40 (option A missing, instruction said A-I), PTP48 Q28-35 (the people list was mangled with
  "Option A/B" placeholders; rebuilt as initials AP, BB, PJ, PL, RH, SB, TB) and PTP288 Q24-26 (a typed note
  completion that had been built as a matching grid). Each equals its source key. PTP288 and Cambridge 1 Test 1 have
  attempts, so questions were updated in place (ids kept). Cambridge 1 Test 3 had no Q39-40 at all (38 marks);
  the two one-word completion sentences (answers "efficiency" and "profitable") were added from the source, so it is
  a 40-mark paper. PTP127 Q5 was left alone: the source key says "B", which cannot answer a True/False/Not Given
  statement and looks like the worked example for Q6-9 numbered by mistake, so ours (Not Given) is unverified.
  PTP288's passage 2 had no paragraph letters at all (a single block of text under a question that asks "which
  paragraph contains..."); the eight paragraphs were lettered A-H in source order (D, C, G, A, H, E, A for Q14-20).
  A scan for the same defect elsewhere found six other candidates, all false alarms (the source has no letters in the
  same places).
  **Still open:** (a) 36 papers (42 questions) whose instruction names a
  different letter range from the list shown (for example the list ends at I but the instruction says A-J; mostly
  option lists a letter short, plus some instructions that are simply wrong); (b) 8 papers with junk entries in a
  matching or summary list (PTP136, PTP234, PTP243, PTP63, Cambridge 3 Test 4, PTP288, PTP296, PTP300: table column
  words or TRUE/FALSE/NOT GIVEN flattened into the options). Both need the original test to repair, which the owner's
  source files can provide. The scan is not a substitute for looking at the screens: it checks pictures, instruction
  text, placeholders and option lists, not layout.
- **Independent blind-solve pilot (2026-10-22).** To test the 268 papers whose key equals the source key, six papers (one
  per family) were exported as student-view text with no answers, and an independent reader solved each cold. Result:
  211 of 234 answers agreed (90.2%). Of the 23 differences: 5 were wording only, 8 were picture-dependent questions a
  text reader cannot see (diagram labels), 1 was a real content defect (Cambridge 14 Test 4 Q5 read "how (5). They
  attacked prey"; fixed), and 9 were genuine disagreements about the answer. Each of the 9 was read against the
  passage: the key is clearly right in 3 (Cambridge 14 Test 4 Q27 FALSE, Vol 1 Test 6 Q17 NOT GIVEN, PTP45 Q29 D) and
  the other 6 are arguable either way (Trainer 1 Test 3 Q8, Q19, Q30; PTP45 Q1, Q37; Vol 1 Test 6 Q38), mostly
  True/False/Not Given and "choose three" calls that cannot be settled without the publisher's key. **No wrong key
  was found.** Cost was about 42,000 tokens per paper, so all 268 would be roughly 11 million tokens for an expected
  yield of a few content defects and no confirmed key errors; not recommended as a blanket run. The export tooling is
  in the scratchpad (not committed).
- **CRITICAL: Reading answers that the exam screen sends were graded as wrong or zero (found and fixed 2026-10-22, LOCAL
  database; production almost certainly has the same).** The exam builds each question live from the authored blocks, but
  the grader marks the answer against the separately stored question. Where the two disagree about the KIND of answer, a
  correct answer scores nothing. A new end-to-end check builds the perfect answer exactly as the exam would send it and
  grades it against the stored question, for every question in every paper (7,213 questions). It found **30
  questions in 26 papers (161 marks) where a perfect answer scored 0**: 24 matching-headings questions in Cambridge books
  2-18 (the screen sends drag-and-drop answers, the stored question was a classification grid: a student placing all
  eight headings correctly got 0 of 8), 16 Yes/No/Not Given questions in Cambridge 15 Test 2, 15 Test 3 and 19 Test 2 (the
  screen showed YES/NO, storage expected TRUE/FALSE: a correct YES scored 0), and four questions authored as typed
  blanks that are really multiple choice or "choose FIVE" (Cambridge 2 Test 4 Q26, 3 Test 2 Q28, 8 Test 3 Q14-18, 9 Test 3
  Q18-22). All fixed; the check now reports 0 of 7,213. The same three Cambridge papers also showed junk text after
  some statements ("... ATRUE BFALSE"), now removed. Related alignment fixes in the same pass: 17 placeholder answers in
  11 Cambridge papers' authored blocks (for example "YES" where the true answer is "NOT GIVEN"; grading was unaffected
  because the stored key was right, but a CMS re-publish would have copied the wrong key), duplicate option entries,
  and stored option lists that lagged their blocks. Block keys, option labels and stored questions now agree everywhere.
  **Prevention (do this next): turn the end-to-end check into a QA script/test that runs on every publish and in CI,
  and run it on production before anything else.**
- **Option lists repaired from the source files (2026-10-22, local).** 29 papers had placeholder or missing options on
  matching, summary and choose-several questions (placeholders "Paragraph D-G", "Label A-H", "Option A", junk like "NB",
  missing J/H options, ranges in the instruction that did not match the list). The real lists were read from the source
  files and applied, with the instruction's letter range corrected; a check refused any change that would alter an
  answer key. Open now: 18 questions with placeholder-style options and 16 range mismatches in 13 papers, mostly PTP
  papers whose source stores the list as a table or image (PTP53, PTP54, PTP63, PTP241, PTP250, PTP283, PTP296, PTP300 and
  a few more) and need a manual rebuild.
- Seven authored content parts had an answer that is not one of their options. The five Listening ones (Cambridge 21
  Test 2, 19 Test 3, 13 Test 1, 12 Test 3, 12 Test 2) were replaced by validated keys during the Listening import.
  Reading: PTP289 and Practice Tests Plus 2 Test 3 remain (see above).

### Content closure checklist (started 2026-10-22; update this as each step finishes)

| # | Item | Status |
|---|---|---|
| 1 | 13 Reading papers with a garbled or placeholder option list (18 questions with placeholder options, 16 range mismatches) | **Done 2026-10-22.** 21 more papers repaired in place (PTP53, 54, 63, Vol 5 T6, 234, 241, 250, 283, 296, 300, 173, 41, 43, 243, 272, Cambridge 4 T2, 9 T2, 3 T1, Vol 5 T5, 12, 2), each checked against all 40 source answers. Placeholder options 18 → 0. Range mismatches 16 → 1, which is a false alarm (PTP176 is correct). Exam-vs-stored check: 0 of 7,213 questions lose marks; 403/403 papers consistent. Found and fixed: PTP234 Q40 had the wrong key (A → C). Judgement calls: PTP243 Q9 key is garbled in the source, set to A from the passage; PTP300 Q32 has two accepted answers in the source (C/A), grading takes C only (belongs with item 3). Still incomplete in the source: PTP250 term list and PTP272 ending texts (A–I) are missing, so those show letters only |
| 2 | Listening: single-source keys (books 2-9, 20-21) and unchecked question wording | **Mostly done 2026-10-22.** Books 8-9 and 20-21 were already two-source (earlier note was wrong). Books 2-7 (24 tests) were compared with a second site (pcd.com.pk, crawling allowed): 20 tests agree on all answers. Only difference found: Book 7 Test 4 Q2 passport number `JO6337` (letter O) vs `J06337` (zero); both are now accepted. Book 2 Test 2 Q8 `16C` (ours, matches the first site) vs `160` (second site); kept `16C`. **Not second-checked:** Book 2 Test 1 letter answers, Book 2 Test 3, Book 3 Test 1 (the second site's page is wrong or partial for these), Book 3 Test 2 Q37. Book 4 Test 3 has 42 scored questions (as in the source). **Wording items still need the audio or the printed book:** 16-1 part 3 option C ("fast movement" vs source "last movement"), 14-4 part 3 ("how few books" vs "how new books"), 15-3 part 1 (extra "good communication skills" line), 15-4 part 4 ("life") |
| 3 | 6 arguable answers (True/False/Not Given and "choose three" calls) | Not started; needs the publisher's key, so only the owner's book can settle them |
| 4 | About 117 typed answers across 49 Reading papers that differ from the source (mostly wording) | **Done 2026-10-22.** Re-measured with the real grader instead of a text comparison: of 318 papers, 49 had differences (113 answers). Fixed, with a backup before each step and only by adding accepted answers (nothing was removed): 31 typed answers in 21 papers now also accept the source's spelling, plural or phrasing (e.g. `labour intensive`, `2%`, `Jupiter and Saturn`, `oral`, `gut`). **Two real defects found and fixed:** Cambridge 1 Test 4 had only 39 marks (sentence 39, `arboreal marsupials`, was missing, so the final question was numbered 39 instead of 40; rebuilt, no attempts existed); and 7 papers (PTP 179, 180, 181, 182, 216, 218, 219) have "choose the correct answer or answers" questions whose source key is two letters, but only the first letter was stored, so a correct pair scored 0 or half. They are now two-letter questions worth one mark. After this: every typed source answer is accepted by the grader except PTP25 (the source key is shifted by one after Q16, ours is right) and one typo in the source (PTP6 Q8 `rolles`). Reading papers matching the source key exactly: 269 → 284 of 318; the other 34 are source-file noise (typos like `tue`, TRUE vs YES wording, blank or missing source answers, roman numerals written as digits) or belong to item 3. Perfect-answer check still 0 lost of 7,213; 403/403 consistent. Notes: Cambridge 1 Test 2 has 41 scored questions and Cambridge 4 Listening Test 3 has 42, as in the printed tests |
| 5 | Permanent safety net: commit the end-to-end grading check as a QA script and run it in CI | **Done 2026-10-22** (branch `feat/grading-qa-check`). Two parts: (a) `npm run qa:exam-grading` (`scripts/qa-exam-vs-stored.mjs`), read-only, runs on any database: builds every published Reading/Listening question the way the exam screen does, answers it perfectly, grades it against the stored question and exits 1 if any loses marks. Local result: 403 papers, 7,213 questions, 0 lose marks. Run it after every content import or repair, and on production before and after the content import. (b) A unit test in the shared package (`grading.exam-vs-stored.test.ts`) that does the same for synthetic content of every block type, which does run in CI (checked: it fails when the stored answer differs from the authored one). **Limit:** CI starts with an empty database, so the real-content script cannot run there; only the unit test protects the code. Running the script in CI would need a content snapshot in the repo, which was not done |

### Decisions
- **Decided 2026-10-22:** leaving or refreshing ends the sitting and the student starts a new one (also for mocks).
  So 2.11 needs no change and 1.4 is closed.
- **Open:** 2.3 — should a network-drop expiry (no heartbeat for 3 minutes) be graded on its saved answers, or end the
  sitting like a refresh? On hold until answered.
- **Phase 3 scoring rules:** confirm with the content owner (Task 2 double weight, multi-select partial credit,
  word-limit enforcement, hyphen and decimal handling).
- **Deferred secrets work:** Cloudinary key, JWT secret strength, demo credentials, the committed data dump and the
  open Azure database. Do at least the Cloudinary key before the repository is shared more widely.

### Next actions
1. Owner finishes the manual checks above and opens pull requests for `chore/phase-0-safety-net` and
   `fix/phase-1-exam-integrity` so CI runs; then wire the browser tests into CI.
2. Run the real-data checks against a copy of the production content.
3. Phase 2 is under way on `fix/phase-2-exam-reliability`; answer the 2.3 question when it comes up.

## Deferred (explicitly out of scope for now)

- Cloudinary key rotation / removing the hardcoded fallback in `scripts/upload-ptp-diagrams-to-cloudinary.mjs`
- JWT secret strength enforcement, seeded demo credentials, the committed `db/ielts_cbt_full.sql` dump
- Azure network exposure (`--public-access 0.0.0.0`), repo visibility / history purge

Revisit these as a separate "secrets & ops" phase.

## Working rules (apply to every phase)

These are what keep existing features from breaking.

1. **Test first.** For every bug: write a failing test that reproduces it, then fix, then watch it pass. No test, no fix.
2. **One concern per PR/commit.** Small, reviewable, revertable. Never mix a refactor with a behaviour fix.
3. **Behaviour-preserving refactors only in Phases 5–6**, protected by snapshot/characterization tests written *before* the move.
4. **Before every merge:** `npm run typecheck && npm test && npm run build` (and `npm run qa:grading` for anything touching `packages/shared`).
5. **Migrations are additive.** New indexes/columns only; no drops or renames in this plan. Use `CREATE INDEX CONCURRENTLY` for large tables.
6. **Risky behaviour changes go behind an env flag** (default = old behaviour) until verified on staging, then flip the default.
7. **Manual smoke checklist** after each phase (see end of file).
8. Next.js in this repo has breaking changes — read `node_modules/next/dist/docs/` before touching routing, caching, `proxy.js` or headers.

---

## Phase 0 — Safety net (tests & tooling, no behaviour change)

Goal: make the later phases safe. Nothing user-visible changes.

| # | Task | Where |
|---|------|-------|
| 0.1 | Characterization tests for grading: current outputs for every question type, so later fixes show exactly what changed | `packages/shared/src/grading.test.ts`, `answer-match` (new), `ptp-mapper` (new) |
| 0.2 | Tests for `stripAnswerKeys` and the full student attempt payload (assert no answer keys, incl. CMS `blocks`, transcript) — **these will fail today; mark `it.fails`/skip until Phase 1** | `apps/api/test/attempts.service.spec.ts` |
| 0.3 | RBAC matrix test: every controller × every role → expected 200/403. Auto-discover routes so a new controller without `@Roles` fails CI | `apps/api/test/e2e` |
| 0.4 | Tests for `CsrfGuard`, `RolesGuard`, `validateEnv` | `apps/api/test` |
| 0.5 | Race/concurrency tests: double submit, submit vs auto-submit, autosave vs finalize, concurrent claim/score | `apps/api/test` (real Postgres) |
| 0.6 | Web: fake-timer tests for `CbtShell` timer + auto-submit, offline/reconnect, autosave retry; tests for `auth-client` refresh | `apps/web/test` |
| 0.7 | Add a Playwright (or similar) smoke E2E: login → start Reading → answer → submit → result. Run in CI | new |
| 0.8 | Baseline performance numbers: run `scripts/load-test-mock-launch.mjs`, record p50/p95 for start / autosave / heartbeat / submit and the auto-submit tail at N simultaneous deadlines | `docs/LOAD_TESTING.md` |

Exit criteria: CI green; new tests that expose known bugs are tracked (skipped with a link to the phase that fixes them).

### Phase 0 status — done (2026-10-21)

Delivered on branch `chore/phase-0-safety-net`. Known bugs are pinned with `it.fails` tests that
name the plan item that fixes them ("[KNOWN BUG -> plan X.Y]"); fixing one turns its test red, and
the fix commit then changes `it.fails` to `it`. 16 such tests exist today (10 API, 6 web).

| Item | Where |
|---|---|
| 0.1 | `packages/shared/src/{answer-match,grading.characterization,ptp-mapper}.test.ts` |
| 0.2 | `apps/api/test/attempts.integrity-and-races.spec.ts` |
| 0.3 | `apps/api/test/rbac-matrix.spec.ts` (static) and `apps/api/test/e2e/rbac-http.spec.ts` (real HTTP) |
| 0.4 | `apps/api/test/guards-and-config.spec.ts` |
| 0.5 | `attempts.integrity-and-races.spec.ts`, `faculty.races.spec.ts` (helper: `delayed-prisma.ts`) |
| 0.6 | `apps/web/test/{exam-deadline,auth-client.refresh,AttemptPage.autosave}.spec.jsx` |
| 0.7 | `apps/web/e2e/` + `apps/web/playwright.config.mjs` (`npm run test:e2e -w @ielts/web`) |
| 0.8 | `docs/LOAD_TESTING.md` ("Phase 0 baseline") |

Not done: the browser test is not wired into CI yet. Open a pull request first so CI runs, then add
a job (`npx playwright install chromium`, `CI=1`).

---

## Phase 1 — Exam integrity (highest priority correctness/security)

Goal: students cannot see answers or cheat the attempt rules; no cross-user data access.

| # | Issue | Fix | Verify |
|---|-------|-----|--------|
| 1.1 | **(verified)** `loadAttempt` includes `cmsPassage`/`cmsListeningPart` (`attempts.service.ts:1086`) and sends full `blocks` to the student; `stripAnswerKeys` only strips snake_case keys; `CbtShell.jsx:115` consumes those blocks | Build a sanitized student view of blocks server-side (strip `correctAnswer(s)`, `answer(s)`, `acceptableVariants`, `explanation`, etc. — use an allowlist, not a denylist). Hide `cmsListeningPart.transcript` while `in_progress` | Test 0.2 passes; exam still renders every question type |
| 1.2 | **(verified)** AI-eval controller has no `@Roles`; `RolesGuard` allows when no roles are set | `@Roles(faculty, admin)` on the controller; ownership check in service; make `RolesGuard` **deny by default** when a controller lacks `@Roles` (after auditing all controllers) | RBAC matrix test (0.3) |
| 1.3 | **(verified)** `includeKeys = status !== in_progress` also exposes keys for `expired` | Show keys only for `submitted`/`auto_submitted`, and only when the mock/practice rules allow review | Test: leave → GET returns no keys |
| 1.4 | `expired` attempts don't count toward mock no-retake; `start` doesn't block papers reserved for an unreleased mock | Count `expired` toward the retake rule; block starting papers attached to a not-yet-available mock | Test on `assertMockAccess` |
| 1.5 | `finalizeAttempt` not atomic → double grading / duplicate AI calls / duplicate notifications | Claim the attempt with `updateMany({ where:{id,status:in_progress}, data:{status:submitting} })`; proceed only if `count===1`. Wrap grading writes in one transaction | Race tests (0.5) |
| 1.6 | Autosave can write after finalize | Re-check status inside the autosave transaction (or reject when status ≠ in_progress at write time) | Race test |
| 1.7 | Writing submissions can be lost after the attempt is marked submitted | Create `WritingSubmission` rows in the same transaction as the status change (or outbox row + retry job) | Test: failure injection leaves attempt retryable |
| 1.8 | `syncMockAssignmentScore` read-modify-write race | Single `UPDATE` with computed values, or row lock (`SELECT … FOR UPDATE`) | Concurrent-submit test |
| 1.9 | Faculty: any faculty can read any pending essay; claim/score not atomic | Restrict `assertCanView`; claim via conditional `updateMany`; score inside the transaction with the "already reviewed" check | Faculty spec |
| 1.10 | AI provider JSON is `JSON.parse`d unvalidated; bands could be out of range | Zod-validate and clamp to 0–9 in 0.5 steps; reject otherwise. Fix provider label (`gemini` vs `openai`) | Unit test with malformed output |

Exit criteria: all Phase-0 "known-failing" tests now pass; manual check that Reading/Listening/Writing exams still render and submit.

### Phase 1 status — done except 1.4 (2026-10-22)

Branch `fix/phase-1-exam-integrity`, one commit per fix. Each fix flipped its `it.fails` test to a
normal test, and the new tests were checked to FAIL on the previous code.

| Item | Result |
|---|---|
| 1.1 | Done. `scrubCmsBlocksForStudent` (shared) hides CMS answers mid-sitting. It is block-type aware: the exam rebuilds questions from the blocks and the payload schema needs answers to be valid options, so values are replaced by a fixed dummy, not removed. Tests prove the converter and `CbtShell` produce identical output for every block type. |
| 1.2 | Done. AI-eval routes are faculty/admin only; `RolesGuard` now fails closed. |
| 1.3 | Done. Keys/transcript only for `submitted` and `auto_submitted`. |
| 1.4 | **Closed by decision (2026-10-22): no change.** Leaving or refreshing ends a sitting and the student may start a new one, including on a mock. The answer-key exploit that motivated blocking it is already gone (1.3). The test now asserts that a new sitting can be started. |
| 1.5 | Done. `finalizeAttempt` claims the attempt with a conditional update; grading, mock score, writing submissions and the audit row commit in one transaction. |
| 1.6 | Done. Both autosave paths take the attempt row lock and refuse after the close; essay saves merge under the lock (this also fixed a real lost-Task-1 race). |
| 1.7 | Done. Writing submissions are created in the closing transaction; reviewer notifications and AI evaluation run after commit. |
| 1.8 | Done. The mock assignment row is locked before its bands are read and written (a lost overall band was reproduced and fixed). |
| 1.9 | Done for atomic claim and score. Visibility rules were **left as they are on purpose**: pending work is a shared pool other reviewers may view and pick up. Weighting Task 2 double stays in Phase 3 (3.6). |
| 1.10 | Done. AI replies are validated and clamped before storing; failures are recorded as `failed`; each provider reports its own name (Gemini results were stored as "openai"). |

Verification after the fixes (2026-10-22): the scrubber was run over all 957 real passages and 336 real
listening parts in the local database (0 differ, 0 newly failing) — this caught a bug the synthetic tests
missed; 24 real published papers / 438 real questions were sat through the new close path and match the plain
grader exactly; the auto-submit tail was re-measured with Redis (9.2s, one audit per attempt); and a browser
test now covers the writing exam end to end. Not yet done: the same real-data check against the Azure/production
content, CI, and a manual click-through of the admin and faculty screens.

Measured cost (1,500-student load test, same setup as the Phase 0 baseline): 0 errors, all 1,500 attempts
submitted with exactly one submit audit each. Submit p50 606ms -> 731ms (p95 678ms -> 809ms) because
grading now runs inside one held transaction; plan item 5.5 (bulk answer update) should win that back.

---

## Phase 2 — Exam reliability (don't lose students' work)

Goal: a flaky network, a slow server, or a Redis blip never destroys a sitting.

### API

| # | Issue | Fix |
|---|-------|-----|
| 2.1 | Redis down ⇒ `start`/`submit`/`leave` hang forever (`maxRetriesPerRequest:null`, awaited calls) | Wrap Redis/BullMQ calls in try/catch with a short timeout; failures are logged and never block the request. Postgres stays the authority |
| 2.2 | Auto-submit exists only as delayed BullMQ jobs; no reconciliation; job has no retries | Add retries + backoff to the job. Add a **sweeper** (cron / interval) that finds `in_progress` attempts with `server_deadline < now` (uses the existing `(server_deadline,status)` index) and finalizes them. Works even when Redis is off |
| 2.3 | Attempts expire 3 min after the last heartbeat and are never graded | **Done 2026-10-24, owner decision: a dropped connection must not end the exam.** The browser keeps the whole sitting on the device (answers and essays are written to local storage before they are sent) and sends it when the connection is good; with a good connection it saves straight away as before. The student sees a "Connection lost" bar and carries on. If they submit, or the timer ends, while offline, the exam locks and the submit waits ("keep this page open") until the connection returns. The progress poll no longer expires a quiet attempt. If the connection returns after the deadline, the server accepts what was captured before the deadline, once (`POST /attempts/:id/late-sync`), regrades, and marks the attempt (`late_synced_at`, audit `attempt.late_sync`). Tested in a real browser (`apps/web/e2e/student-offline.spec.mjs`, network switched off and on) and in unit and database tests. |
| 2.4 | No grace window — last autosave after deadline is rejected | Accept autosave for a small grace (e.g. 5–10 s) past the deadline |
| 2.5 | Unparseable question payload silently shrinks `maxScore` | Fail loudly / log + exclude from publish; never rescale silently |
| 2.6 | Autosave and heartbeat share the 120/min throttle with everything else | Separate, higher bucket for exam endpoints (`heartbeat`, `answers`, `remaining`); keep submit unthrottled-ish |

### Web

| # | Issue | Fix |
|---|-------|-----|
| 2.7 | Concurrent refresh with single-use refresh tokens ⇒ spurious logout mid-exam (`auth-client.js:121-180`) | Single-flight refresh promise shared by all callers; don't `clearAuth`/logout on a transient refresh failure |
| 2.8 | Writing never locks/auto-submits at deadline | Add the same deadline effect as `CbtShell`: lock textarea, flush, submit |
| 2.9 | Essay autosave overwrites newer text on failure; single pending slot clobbers Task 1 when switching | Per-task pending map; on failure merge only if no newer edit; retry timer with backoff for answers and essays |
| 2.10 | Auto-submit effect re-fires; grace-path marks submitted even on failure | Guard with a `submittingRef`; stabilise callbacks with `useCallback`; set `submitted` only on success; handle rejection |
| 2.11 | `pagehide`/`beforeunload` sends `/leave` and abandons the sitting | **RESOLVED by owner decision (2026-10-22): keep the rule.** Refreshing or leaving ends the sitting and the student starts a new sitting. No change to the behaviour. Optional, only if the owner wants it: a "Leave this page? Your sitting will end" confirmation. |
| 2.12 | No clock-skew correction | Use `serverNow`/`remainingSeconds` from the API to compute an offset |
| 2.13 | Exam audio: no error / autoplay-blocked handling; next part not preloaded | `onError`/`play()` rejection UI with a manual play button; preload next part |
| 2.14 | No request timeouts/abort; out-of-order autosaves | `AbortController` timeout; sequence number per question so older writes can't overwrite newer |
| 2.15 | CSRF 403 not recovered; beacon puts CSRF in the URL | One retry after re-fetching the CSRF token; send beacon CSRF in body/header-compatible way and stop logging query strings |
| 2.16 | `bindArchiveDnd(document.body)` cross-binds multiple DnD questions | Scope to the component's root ref |
| 2.17 | `fake-live-N` question ids for CMS-only questions are never persisted | Confirm whether any live paper hits this; if so, map to real `questionId`s at publish time |

Exit criteria: fake-timer and offline tests pass; manually test: kill network mid-exam, reload mid-exam, let the deadline pass in each skill.

### Phase 2 status — done except 2.3 (2026-10-22)

Branch `fix/phase-2-exam-reliability`.

| Item | Result |
|---|---|
| 2.1 | Done. Every Redis/queue call in the attempt flow is best-effort with a 1.5s limit (`ATTEMPT_REDIS_TIMEOUT_MS`). With a Redis that never answers, start/save/submit/leave/auto-submit still complete (on the old code all 12 outage tests hung or failed). |
| 2.2 | Done. `sweepExpiredAttempts` plus a scheduler (every 30s, `ATTEMPT_SWEEP_INTERVAL_MS`, `ATTEMPT_SWEEPER=off` to disable) closes overdue attempts and those of a cancelled/ended mock without Redis. Verified on a running server with Redis off: 30 of 30 closed within a second, one audit each. The queued job retries 4 times with backoff. |
| 2.3 | **On hold** (owner decision pending, see above). |
| 2.4 | Done. A 5s grace (`ATTEMPT_GRACE_SECONDS`, 0 = strict) after the deadline for the last save and submit. The student's timer is unchanged; the server closes at deadline + grace everywhere (checks, sweeper, queued job). Side effect to be aware of: a client that keeps editing after its timer ends has up to 5 more seconds. |
| 2.5 | Done. A question with an unreadable payload keeps its marks in the maximum (none awarded) instead of being skipped, which used to inflate every other answer's value. It is logged as an error. (No real paper in the local database has one.) |
| 2.6 | **Closed, no change needed.** The audit's premise was wrong: the throttler keys every counter by controller + handler + student, so each exam endpoint already has its own bucket. A real-HTTP test exhausts one endpoint and shows heartbeat, save and the final submit still work. |
| 2.11 | **Resolved by decision**: refresh/leave ends the sitting and the student starts a new one. |
| 2.7 | Done. Concurrent 401s share one token refresh (a failed refresh fails them together once), so a student is not logged out mid-exam. |
| 2.8 | Done. The writing exam locks and auto-submits at zero, once. |
| 2.9 | Done. Failed saves retry on their own (2s, 4s ... 15s); essay text is kept per task and newer typing always wins; saves go out one at a time, in order. |
| 2.10 | Done. The reading/listening auto-submits share one guard (no double submit); the exam is marked submitted only after the submit really succeeded. |
| 2.12 | Done. The deadline is corrected for a wrong device clock using the server time from the heartbeat/poll. |
| 2.13 | Done. A visible banner with Play / Try again when the listening audio is blocked or fails; the next part pre-loads. |
| 2.14 | Done. Saves, heartbeat and poll give up after 15s / 10s so the page retries instead of hanging. |
| 2.15 | Done. A rejected CSRF token is renewed once; the leave beacon no longer carries the token in its URL. |
| 2.16 | Done. Drag-and-drop blocks bind only to their own group (the audit's "scope to the component" was wrong: a headings block's zones live in the passage, so the fix is a group filter). |
| 2.17 | Done as a safety net: answers the stored paper has no question for are logged, reported back and shown to the student as a notice. **The underlying data problem remains: nine Reading papers must be re-published from the CMS** (see below). |

Verification: shared 152, API 309 and web 311 tests pass; three browser tests (Reading, Writing, refresh rule) pass
and run beside a developer's own dev server; every new test was shown to fail on the previous code; the real-data
grading check (24 real papers, 438 questions, half closed by the sweeper after the grace window) matches the plain grader.

### Offline exam (2.3): how it works and its limits

- **While the connection is down** the student keeps answering and writing. Every change goes to the browser's local storage first. A bar at the top says so and counts what is waiting.
- **When the connection is good** answers are sent as before (about 1 second after a change) and marked sent only after the server confirms.
- **Submit or timer end while offline:** the exam locks, the student is told to keep the page open, and the browser retries every 5 seconds and the moment the connection returns. The result appears once the server has really accepted it.
- **Connection returns after the deadline:** the server keeps what was captured before the deadline, if (a) the attempt was closed by the timer, (b) it has been less than `OFFLINE_SYNC_WINDOW_MINUTES` (default 10, set 2026-10-24 on the owner's choice; 0 = off) since the deadline, and (c) the server heard nothing from the attempt in the 45 seconds before the deadline. Each answer carries the time the browser wrote it (corrected by the clock offset learned while online); later ones are ignored. It works once; a repeat after a lost reply is harmless. A newer answer already on the server is not overwritten. Essays can be replaced only if no reviewer has started on them.
- **Who can see it:** the attempt carries `late_synced_at` and an `attempt.late_sync` audit row with how many answers were accepted and ignored.
- **The copy on the device is temporary.** It is deleted when the sitting ends: after the result is shown, when an old finished attempt is opened, when the student chooses to leave, and when the page really goes away. Copies left by a crashed tab are removed after a day (and at the next exam page load).
- **Leaving by mistake asks first (owner request 2026-10-24).** The Back button and F5 / Ctrl+R open a box: "Leave this exam? If you leave now, your sitting ends and the answers saved on this device are deleted. To finish properly, use Submit instead." with "Stay in the exam" (the default) and "Leave and end my sitting"; it adds a stronger warning when some answers have not reached the server yet. The browser's own refresh button and closing the tab can only show the browser's plain "Leave site?" prompt (browsers do not allow custom text there). Previously the server was told the student had left even if they cancelled that prompt; now it is told only when the page really goes away.
- **Hardening added 2026-10-24.** (1) The countdown and the time stamped on each answer use a server clock: the last time the server told the browser the time, plus elapsed time counted by the browser's monotonic timer. Setting the device clock back while offline no longer adds time or makes answers look earlier. (2) Tab switches, focus loss and copy/paste attempts made while offline are kept on the device and sent when the connection returns, marked `offline` with when they happened; replayed events are not collapsed as flicker. (3) Staff see a "Answers sent late" notice on the attempt (admin attempt view and the faculty essay review). (4) A page-load bug found on the way: the exam page's load effect re-ran after the attempt loaded and fetched it twice; it now runs once per attempt.
- **Honest limits:** the answer times still come from the student's browser, so a student who edits the page's code in developer tools could write after the deadline and claim earlier times, but only inside the 10-minute window and only for an attempt that went quiet before the deadline; every such attempt is marked for review. A locked-down exam browser or a proctored room is the only complete answer to that. Refreshing or closing the page still ends the sitting (the earlier decision), so offline answers survive a dropped connection and a quick reload of a still-open attempt, not a closed tab.

---

## Phase 3 — Grading & scoring correctness

Do this behind characterization tests from 0.1 so every changed score is intentional. Ask the content owner to confirm the rules below.

| # | Issue | Fix |
|---|-------|-----|
| 3.1 | `normalizeAnswerText` strips all punctuation: "3.5"≈"35", "well-known"≠"well known", accents dropped | Normalize per type: keep digits' decimal point; treat hyphen as space-or-nothing (accept both); Unicode-aware |
| 3.2 | `word_limit` never enforced | Enforce per question (configurable: exact IELTS rule is "NO MORE THAN N WORDS") |
| 3.3 | Multi-select all-or-nothing | One mark per correct letter (IELTS convention); `slotResults` per slot |
| 3.4 | Missing key defaults (radio → option 1; blank → `'_'`) in `cms-blocks.ts` | Validate at **publish time**: refuse to publish a question without a key, with a clear admin error |
| 3.5 | Duplicate ids in `correct_answers` | De-duplicate before comparing |
| 3.6 | Writing band: Task 1 and Task 2 averaged equally; partial writing/overall band written after one task | Weight Task 2 ×2 (confirm with owner); only write the band once all tasks are reviewed; don't show unreviewed AI band as official |
| 3.7 | Mock overall band logic | Re-verify against IELTS rounding with tests |

Exit criteria: the diff of characterization-test outputs is reviewed and approved line by line.

### Phase 3 status — in progress (2026-10-22)

Branch `fix/phase-3-scoring`. Owner decisions (2026-10-22): multi-select partial credit **approved**; the other
scoring rules were **not** approved yet and are untouched; Listening keys must be sourced; interim: leave papers as is.

| Item | State |
|---|---|
| 3.1 matching (decimals, hyphens, accents) | **Done 2026-10-22, approved** (branch `fix/answer-matching`). The IELTS rules, as applied: spelling must be right (only the key's forms and the British/American pairs count; no automatic plurals), capitals do not matter, punctuation is ignored, a hyphenated word is one word and a hyphen is a word break ("well-known" = "well known"; closed compounds also match: "socioeconomic" = "socio-economic", a key can show only one), the decimal point stays (3.5 is not 35; 9:30 = 9.30), accents are dropped ("cafe" = "café", before this the letter was deleted), and a number may be written in figures or words ("twenty-one" = "21", "one hundred and five" = "105"). Checked on all 8,427 accepted answers in the database (494 normalise differently, all of the kinds above) and on the source-key comparison: no answer that was accepted before is refused now. |
| 3.2 word limit | **Closed, no code (approved).** Marking is against the key's accepted answers, and no key lists an answer longer than its limit, so an over-limit answer is already wrong. The exact meaning of "TWO WORDS AND/OR A NUMBER" is not defined in public, so no extra word counting was added. |
| 3.3 multi-select | **Done.** One mark per correct letter (previously all-or-nothing), counting at most as many picks as the screen allows, a repeated letter once. Affects 289 questions / 692 marks. Tests: shared, API end-to-end, results table. |
| 3.4 refuse to publish without keys | **Guard done; the data is not.** Publishing a Reading or Listening paper is now refused, naming the questions, when any question has no authored answer (`findMissingAnswerKeys`, validated on the real content: 957/957 Reading passages complete, 0/336 Listening parts). The 84 existing Listening papers still have no keys and need them supplied (see above); re-publishing them stays blocked until they do. |
| 3.5 duplicate keys | Done for multi-select (a duplicated letter counts once). No real question has duplicate keys. |
| 3.6 writing band weighting | **Done 2026-10-22, approved** (branch `fix/writing-band-weighting`). Task 1 is worth one third (scored out of 3) and Task 2 two thirds (out of 6): Writing band = (Task 1 + 2 x Task 2) / 3 to the nearest half band. Written only once faculty has reviewed every task; an AI estimate is never turned into the band (also removed from the student's history). A one-task paper takes that task's band. The mock overall band uses it and waits for both tasks. **Production:** attempts already reviewed there were banded with the old equal average; they need a one-time recalculation when production is updated (none exist locally). |
| 3.7 mock overall band | **Done 2026-10-22, approved** (branch `fix/mock-overall-label`). Checked, not changed: the rounding (.25 up to .5, .75 up to the next whole band) is right, and the Listening and Academic Reading raw-score tables match the official ones band for band. Changed: the mock has no Speaking, so every place that said "Overall" for a mock now says "Est. overall", the mock page explains it averages Reading, Listening and Writing, and the false "Official 4-skill aggregate" text is gone. The Writing screen's per-task "Calculated Overall Band" is now "Calculated Task Band". **Not covered:** General Training Reading uses a different table; the platform is Academic only. |

**Listening keys (LOCAL database only, 2026-10-22):** the owner does not have them and engnovate.com answers
automated requests with HTTP 403 (not bypassed). Keys were taken from public answer pages that allow crawling
(two independent sources for books 10-19, then ielts-hub.com for books 10-21 and ieltsextremes.com for books 2-9),
parsed from raw HTML. Every key is checked against the stored question (a letter where a letter is expected, answers
among the options, exactly 40 answers); anything that did not validate was left out, never guessed. A backup was
taken before each import. The importer and the key data are scratch tooling and are **not committed**.

| Result (local database) | Before | After |
|---|---|---|
| Listening papers fully keyed | 0 of 84 | **84 of 84** |
| Listening papers that award marks for guessing "A" | 84 | 0 |
| Reading marks without a key | 0 | 0 |

Verified on the 84 papers: no placeholder `_` keys remain; a student answering every question correctly scores full
marks; answering "A" everywhere scores at most 6 (chance); wrong typed words score 0.

**Single-source warning:** books 2-9 and 20-21 come from one site each and were not cross-checked. Books 10-19 were
confirmed by two sources. A second-source pass is still to do.

**Listening content audit (LOCAL database, 2026-10-22).** All 84 papers were checked for structure (4 parts, no empty
text or options, numbering, marks equal to authored questions: 0 problems) and every audio file loads. Then the
content was compared with ieltsextremes.com:
- **Audio length** (recording length of the source's full test vs the sum of our four parts): 71 of 80 tests agreed
  within 4%. **Five audio parts were cut off or almost empty and have been replaced (local database):** Book 3 Test 4
  part 3, Book 11 Test 4 part 4, Book 14 Test 2 part 4, Book 14 Test 3 part 3, Book 17 Test 4 part 3. The owner
  downloaded the correct per-part recordings; each was matched against the source's full-test recording (correlation
  0.977-1.000, and each fits exactly between its neighbouring parts), compressed to mono 64 kbps MP3 like the other
  parts, and uploaded to the same Cloudinary account as `ielts_audio/camN/T_partP_v2.mp3`. The Book 14 Test 2 file ran
  17 minutes (extra unrelated material after the closing announcement), so it was trimmed to 8.5 minutes. The CMS part
  and the paper section both point at the new links. All 336 parts are now 4-10 minutes. The old broken files were
  left in Cloudinary untouched. **Production still points at the broken files**; update the same five parts there
  (links in the scratchpad; `_v2` assets already exist in Cloudinary). Not done yet: a publish-time check that rejects
  an audio file far shorter than a normal part. (The source calls Book 12 tests 1-4 "tests 5-8"; they match.)
- **Question wording** could only be compared for the 29 tests whose pages show the questions (Books 13-20): about
  3,100 text fragments, 156 of 157 question groups match the source's question ranges, and the differences are mostly
  spelling variants or typos in the source. A few look like real typos in ours and still need a human look:
  20-3 part 1 ("monthly free for", source says "fee"), 16-1 part 3 option C ("fast movement", source "last
  movement"), 13-1 part 2 ("Granford", source "Grandford"), 15-3 part 1 (an extra "good communication skills" line the
  source does not have), 15-4 part 4 (extra word "life"), 14-4 part 3 ("how few books", source "how new books").
- Books 1-12 and 13-2 to 13-4 have no question text on the source, so their wording could not be compared.

**"In any order" typed answers (3.8, done):** Cambridge lets some answers be typed in any of several boxes (for
example Book 3 Test 3 questions 25-27). Keyed by position, a correct answer in the wrong box lost its mark. A typed
blank can now carry an optional `order_group`; blanks sharing one are marked as a set (each distinct correct answer
earns one mark in whichever box, a repeated answer earns one mark only, best pairing found). Authoring: a
FillInTheBlanks / TableCompletion block takes `anyOrderGroups: [["q25","q26","q27"]]`, which survives renumbering
and is carried into the payload. Without a group nothing changes. Applied locally to 6 groups in 5 papers (2-4 twice,
3-2, 3-3, 6-1, 7-4); the other "any order" answers were already "choose several" questions, which are order-free.
Known gap: the CMS builder has no control for `anyOrderGroups` yet, and re-saving a part in the builder may drop
it (then that question is order-strict again, as before). Add a builder control, or make saving keep unknown keys.
Book 9 Test 1 Q33 needed no rule: the stored sentence already prints "or animals", so the blank takes "plants" only.
Book 1 and 2-3 were finished from the owner's screenshots, which showed that the Book 1 key numbers its answers 1-41/42,
matching the stored papers. **Production was not touched**; it needs the same
import (with a fresh backup) once the owner approves.

---|---|---|
| Listening papers fully keyed | 0 of 84 | **37 of 84** (books 10-19) |
| Listening marks scored against a made-up key | 1,966 of 3,372 (plus every MC / matching default) | 1,175 (35%) |
| Reading marks without a key | 0 | 0 |

Verified on the 37 papers: no placeholder `_` keys remain; a student answering every question correctly scores
40/40; answering "A" everywhere scores at most 6 (chance); wrong typed words score 0. The other 47 papers still
award up to 18 marks for guessing "A" and cannot be scored fairly.

Still open: books 1-9 (no source found), books 20-21 (a single unverified source), and three tests with one
unresolved question each (13-1 Q38, 14-1 Q6, 19-3 Q3). **Production was not touched**; it needs the same import
(with a fresh backup) once the owner approves.

---

## Phase 4 — Admin / CMS / API hardening

| # | Issue | Fix |
|---|-------|-----|
| 4.1 | CMS stores raw HTML; sanitization is client-render-only | Sanitize on the API write path (`sanitize-html`/DOMPurify with same policy); keep client sanitization too |
| 4.2 | CMS DTOs unbounded (`blocks: unknown[]`, no `MaxLength`, no `@IsUUID`/`@IsUrl`) | Add limits and validators; validate `blocks` against a Zod schema from `packages/shared`; 400 instead of 500 for bad IDs |
| 4.3 | Publish: `sourceKey = cms-…-${Date.now()}` can collide; double-click duplicates papers; payloads not validated | Use UUID/idempotency key; run `safeParseQuestionPayload` on generated payloads; disable button while pending |
| 4.4 | Publish transaction does ~80 sequential inserts | `createMany` for questions and paper-questions |
| 4.5 | `papers.update` allows skill change / published→draft with attempts | Add transition rules; block skill change once sections exist |
| 4.6 | Dead code in `PapersService` (`addSection`, `createQuestion`, `attachQuestions`, `listQuestions`) | Remove after confirming no callers |
| 4.7 | Mock create/update: notifications run outside the tx; audience update wipes all assignments; `scheduled` with null launch time bypasses `launch` | Use `tx` for notification lookup (or notify after commit); upsert/diff assignments instead of delete-all; require `scheduledLaunchAt` or run readiness checks |
| 4.8 | Mock launch sends one email per student concurrently | Queue emails (BullMQ) with concurrency limit |
| 4.9 | Input validation 500s: `skill` query unvalidated, `page=NaN` on audit logs, no max password length, `bulkImportStudents` unbounded | Validate with DTOs/pipes; `ArrayMaxSize`; password max length; batch/limit bulk import |
| 4.10 | Auth: timing enumeration; login throttle keyed only by email; refresh not atomic; no index on `refresh_tokens.token_hash`; never purged | Dummy argon2 verify on unknown user; throttle by IP+email; atomic refresh (`updateMany where revokedAt null`); index; purge job |
| 4.11 | CSRF: `?csrf=` accepted; `endsWith` exemptions; `/leave` exempt | Header-only (body for beacon); exact-path allowlist; revisit `/leave` exemption |
| 4.12 | Logs include query strings (tokens) and reset links when SMTP unset | Log `path` only; never log reset URLs outside development |
| 4.13 | `/api/health` heavy, unauthenticated stats, 500 when DB down | Cheap `/health/live`; `/health/ready` with try/catch; move counts behind admin |
| 4.14 | `main.ts` custom SIGTERM handler calls `process.exit(0)`, bypassing graceful drain | Use `enableShutdownHooks` + `app.close()`; fix SSE interval leak in `session-events.service.ts` |
| 4.15 | Upload checks trust client `mimetype` | Magic-byte sniffing; delete orphaned Cloudinary assets on removal |
| 4.16 | AI eval: no timeout/retry/queue; unbounded concurrency; prompt injection from essay text; API key in Gemini URL | Move to a BullMQ queue with concurrency cap + retry; delimit essay text in the prompt; send key in header |
| 4.17 | Telegram visitor tracker in `apps/web/src/proxy.js` (IP to third parties on every page hit, forces uncacheable HTML) | Remove, or gate behind an env flag that is off by default |
| 4.18 | Contact form action returns success but discards the message | Implement delivery (mail/DB) or hide the form |
| 4.19 | Add security headers in `next.config.mjs` (`headers()`), validate `linkUrl` in notification bell | Add CSP (report-only first), `X-Frame-Options`, `Referrer-Policy`; allow only same-origin/relative URLs |

### Phase 4 status — done except 4.18 and two sub-items (2026-10-22, branch `feat/phase-4-hardening`)

Every item below was written test-first (the new tests fail on the old code), committed on its own, and
checked with typecheck, all test suites (shared 222, API 403, web 334), lint, `qa:grading` and
`qa:exam-grading` (0 of 7,213 questions lose marks). Local only; production untouched.

| # | Result |
|---|---|
| 4.1 | Done. CMS rich text (passage HTML, writing prompts, block `templates`) is cleaned on the API write path with the same DOMPurify policy as the web app. Instructions and answers are not touched (cleaning them would turn `R&D` into `R&amp;D`). Adds the `isomorphic-dompurify` dependency to the API. |
| 4.2 | Done. CMS DTOs have length limits, UUID checks for ids, web-URL checks for audio and chart links, and a Zod check of the block list's outer shape (`cmsBlocksEnvelopeSchema`). A draft listening part may still have an empty audio link. |
| 4.3 | Done. Source key is a UUID (not a timestamp); a second identical publish within 60 seconds (double click) returns the first paper, serialised with a database advisory lock; a block the converter rejects is a 400 naming the part. **Also found:** the converter silently turned an answer that is not one of the options (a typo such as `Z`) into option A, so the question was scored against a key nobody wrote. Publishing now refuses this (`findUnmatchedAnswerKeys`); the 403 existing papers have none. Exam-time conversion is unchanged on purpose (an error there would stop a student's exam). |
| 4.4 | Done. A paper's questions are inserted with two statements instead of about 80 (checked by counting INSERTs). |
| 4.5 | Done. A paper's skill cannot change once it has sections, questions or prompts; a paper that students attempted cannot go back to draft (archive it). |
| 4.6 | Done. Removed the unused `PapersService` methods and their four DTO files (no callers). |
| 4.7 | Done. Found and fixed more than listed: the notification lookup ran before the commit, so a new mock notified nobody, and every edit re-notified the old audience. Now: drafts are not announced; launching or scheduling announces once per student (skipped if they already have it); editing a scheduled mock announces only to added students. Audience changes add and remove only the difference, so everyone who stays keeps the same assignment and link. `status: scheduled` needs a launch time and passes the same readiness checks as launching. |
| 4.8 | Partly. Mail is sent at most 5 at a time. It is in-process, not a Redis queue (BullMQ): a restart mid-send can lose the unsent mails. A durable queue is still open. |
| 4.9 | Done. Query enums (practice skill, writing task type) and audit-log paging are validated (400, not NaN/500); password maximum 128; bulk import maximum 500 rows; name and email lengths bounded. |
| 4.10 | Mostly. Login does the same password-hash work for unknown, deactivated and real accounts; refresh rotation is atomic (two simultaneous refreshes: exactly one wins); index on `refresh_tokens.token_hash` (additive, idempotent migration); a daily purge of expired and long-revoked refresh tokens. **Deliberately not changed:** the login throttle stays keyed by account, not IP+email. Keying by IP+email would let one person try one account from many addresses without limit; the cost of the current key is that someone can lock a named account for a minute at a time. Say if you prefer the other trade. |
| 4.11 | Done. CSRF token is read from the header only (never the URL); exemptions are exact paths; `/leave` is no longer exempt: the exit beacon sends the token in its JSON body, which only that route accepts. |
| 4.12 | Done. Logs and error reports carry the path only (no query string); the "mail skipped" log drops the message body (reset links) unless `NODE_ENV` is development/unset. |
| 4.13 | Done. `/api/health/live` (no I/O), `/api/health/ready` (database, 503 when down), `/api/health` kept for the deploy scripts but 503 when the database is down; the exam counts are only returned with the `x-health-token` header matching `HEALTH_TOKEN`. Runbooks updated. **Set `HEALTH_TOKEN` in production or the `activeAttempts` check before a restore stops working.** |
| 4.14 | Done. Shutdown goes through Nest (drains requests, closes Prisma and Redis) and flushes Sentry from a lifecycle hook instead of `process.exit(0)`. The session-events stream: the keepalive timer and the `connected` hello were started before anyone subscribed, so a stream nobody read leaked a timer and the hello was never seen; both now start on subscribe. |
| 4.15 | Partly. Uploads are checked by their first bytes (JPEG/PNG/GIF/WEBP; MP3/WAV/OGG/M4A/AAC), not the claimed type. **Not done:** deleting orphaned Cloudinary files on removal. That is irreversible, assets can be shared by several papers, and the older audio was uploaded by script; it needs your decision on what may be deleted. |
| 4.16 | Mostly. Gemini key moved from the URL to a header; both providers have a 60 s timeout and 3 tries on temporary failures (429/5xx/timeouts); the essay and task prompt are delimited as data (a delimiter written inside the essay is neutralised); at most 3 evaluations run at once. **Not done:** a durable Redis queue (BullMQ). |
| 4.17 | Done. The Telegram visitor alert (visitor IPs to Telegram and a geolocation site, plus a cookie that made pages uncacheable) is off unless `VISITOR_ALERTS=on`. |
| 4.18 | Done (branch `feat/contact-form`). The form posts to a new public `POST /api/contact`: the message is saved first (`contact_messages`, additive migration), then emailed to `CONTACT_TO` with the visitor as reply-to. A mail failure or a missing inbox never loses the message; the form says "received" only when the API accepted it and shows an error otherwise. Limits: 5 messages an hour per visitor, a hidden trap field for bots, bounded field sizes, no header injection. **To go live set `SMTP_HOST/PORT/USER/PASS/FROM` and `CONTACT_TO` on the API** (see docs/DEPLOY.md, Email). There is no admin screen for the saved messages yet. |
| 4.19 | Done. `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, and a **report-only** CSP (it blocks nothing; check the browser console for violations, then enforce). Notification links accept in-app paths only (a `javascript:` link used to run). |

New settings: `HEALTH_TOKEN` (api), `VISITOR_ALERTS` (web), optional `AI_TIMEOUT_MS`, `AI_RETRY_DELAY_MS`, `AI_EVAL_CONCURRENCY`, `REFRESH_TOKEN_PURGE=off`. New migration: `20261022120000_refresh_token_hash_index` (additive).

---

## Phase 5 — Performance (measure against Phase-0 baselines)

### API / DB (additive migrations)

| # | Task |
|---|------|
| 5.1 | Indexes: `writing_submissions(submitted_at)`, `writing_scores(reviewed_at)`, `test_attempts(student_id,status,submitted_at)`, `refresh_tokens(token_hash)`, `sections(cms_passage_id)`, `sections(cms_listening_part_id)`, `writing_prompts(cms_*)`, trigram/`ILIKE` support for admin search if needed; drop the redundant `ai_evaluations.submission_id` index. Declare the raw-SQL partial unique index in a way `prisma migrate` won't drop |
| 5.2 | Autosave hot path: cache the valid `questionId` set per paper (in-memory LRU / Redis); remove the redundant paper lookup; batch answer upserts with one SQL statement |
| 5.3 | Heartbeat: collapse 3 queries to 1 (`UPDATE … WHERE id AND status AND deadline > now() RETURNING`) |
| 5.4 | `GET /attempts/:id`: cache the stripped, student-safe paper graph per paper id (invalidate on republish); stop re-walking payloads on every load |
| 5.5 | Submit: bulk-update answer grades (single `UPDATE … FROM (VALUES …)`) instead of N updates |
| 5.6 | Auto-submit worker: raise concurrency, consider running it as a separate process/entrypoint so it doesn't compete with HTTP |
| 5.7 | Integrity events: dedupe/throttle per attempt, cap `metadata` size, drop the extra `audit_logs` write + `count` per event |
| 5.8 | Paginate: CMS lists (return summaries, not full `blocks`), student progress/practice lists, admin student detail, mock results (aggregate in SQL), faculty lists (cursor). Remove the 50-student / 100-paper silent caps in `MockBuilder` (searchable, paged selects) |
| 5.9 | `audit_logs`: retention policy + index on `(action, created_at)`; replace `%ILIKE%` with prefix match |
| 5.10 | Prisma: set explicit `connection_limit`/pool config per environment; document `max_connections` headroom |
| 5.11 | JWT strategy does a DB read per request — add a short-TTL cache (Redis or in-process, ≤30 s) while keeping instant deactivation via the existing force-logout channel |

### Web

| # | Task |
|---|------|
| 5.12 | `CbtShell`: move timer, audio clock and resize-drag state into small leaf components so a tick/keystroke no longer re-renders the whole tree |
| 5.13 | Memoise sanitized passage HTML (`useMemo` keyed on part+content); `React.memo` question blocks and `ExamFooter`; stabilise `questions` array and page callbacks; fix `DragAndDropSummary` effects that run every render |
| 5.14 | `TextBlank`: sanitize once, not per keystroke |
| 5.15 | Lazy-load Recharts (`next/dynamic`, `ssr:false`) in dashboards/results |
| 5.16 | Remove the render-blocking Google Fonts `@import` from `ielts-cbt-app.css`; use `next/font` already in the layout |
| 5.17 | Pause polling (heartbeat excepted) when the tab is hidden; dedupe `fetchMe` calls (shell + page) with a shared cache |
| 5.18 | Images: replace 533 KB `logo-black.png` with SVG/WebP; delete unused `copperlane/*` assets; use `next/image` for exam figures where sizes are known |
| 5.19 | Convert pure-presentation marketing components from `'use client'` to server components |
| 5.20 | Admin lists: `AbortController`/request-id to stop stale debounced responses overwriting newer ones |

### Build / CI

| # | Task |
|---|------|
| 5.21 | Drop the duplicate compile: typecheck and build once (or use `tsc -b`); share `npm ci` cache between jobs |
| 5.22 | Dockerfiles: copy manifests first for layer caching; prune web deps from the API image; extend `.dockerignore` (`docs/`, `db/*.sql`, `scripts/`, `plan.md`) |
| 5.23 | Fix `deploy-aca-env.yml`: fail on migration timeout, check the specific execution, propagate background-job failures, add a version/sha to `/health` and compare it, avoid `cancel-in-progress` on production deploys |

Exit criteria: re-run the Phase-0 load test; record before/after; no regression in the smoke checklist.

### Phase 5 status — most done (2026-10-24, branch `perf/phase-5`)

Measured the way the plan asks: 1,500 students, concurrency 200, the same laptop (API, Postgres and the load
generator on one machine), compiled API, Redis off, minted sessions. The Phase-0 baseline used a one-question
paper; this run uses a realistic **40-question paper** and adds the attempt page, four autosaves of 10 answers and
three heartbeats per student, so the numbers below are a fresh before/after on that workload, not the old table.

| step (p50 / p95) | before | after | change |
|---|---|---|---|
| `POST /attempts/start` | 874 / 1245 ms | 759 / 1027 ms | -13% |
| `GET /attempts/:id` (attempt page) | 576 / 756 ms | 440 / 794 ms | -24% p50 |
| `PUT answers` (10 each) | 754 / 1332 ms | 436 / 583 ms | -42% |
| `POST heartbeat` | 466 / 818 ms | 167 / 287 ms | -64% |
| `POST /attempts/:id/submit` | 3292 / 6950 ms | 1143 / 1335 ms | **-65%** |
| whole journey, 1,500 students | 77.7 s | **35.8 s** | -54% |

Auto-submit at one shared deadline (Redis + BullMQ, 500 attempts, measured from the moment the jobs fire):
last one finalised **10.8 s -> 2.7 s** (worker concurrency 1 -> 8).

| # | Result |
|---|---|
| 5.1 | Done. Indexes for the writing queue and reports, a student's finished attempts, and the CMS foreign keys that had none; the duplicate `ai_evaluations` index is gone (migration `20261022140000_perf_indexes`, idempotent). The raw-SQL partial unique index (one live attempt per paper) is untouched; Prisma still cannot declare it, so never run `migrate dev` against a shared database. |
| 5.2 | Done. Autosave: which questions belong to a paper is cached 30 s (one load shared by everyone), the attempt is read once, and the batch is one `INSERT .. ON CONFLICT` instead of one upsert per answer. |
| 5.3 | Done. Heartbeat is one `UPDATE .. RETURNING`; an overdue, foreign or closed attempt falls through to the old full path, so the messages and the closing behaviour are unchanged. |
| 5.4 | Done. The paper graph shown on the attempt page (and its with-keys / scrubbed views) is cached per paper for 30 s, `PAPER_CACHE_SECONDS` (0 = off). An edited paper reaches students within that time. |
| 5.5 | Done. Submit grades all answers with one `UPDATE .. FROM unnest(..)` and no longer loads the writing prompts and CMS text of an objective paper. |
| 5.6 | Done. Auto-submit worker runs `AUTO_SUBMIT_CONCURRENCY` (default 8) jobs at once. `PROCESS_ROLE=web` / `worker` moves the worker, the overdue-attempt sweep and the daily clean-ups to their own process (`docs/DEPLOY.md`); the default `all` changes nothing. |
| 5.7 | Done. Integrity events: the same event inside a second counts once, at most 1,000 per attempt, details over 500 characters are replaced by a marker, and the extra audit-log row and second count are gone. |
| 5.8 | Partly. The mock builder searches papers per skill on the server, says when more exist, keeps an attached paper selectable and pages students; mock results count leave events in SQL. The CMS lists send summaries (title, dates, question and block counts) instead of every passage's text and blocks (about 8.6 MB for the 957 passages); the full item is fetched when opened. **Not done:** student progress/practice lists, admin student detail and faculty cursor paging. |
| 5.9 | Done. Audit-log filter is a prefix match that can use the index (`%` and `_` are plain characters); optional retention `AUDIT_LOG_RETENTION_DAYS` (off by default, minimum 30). |
| 5.10 | Done. `DB_POOL_SIZE` / `DB_POOL_TIMEOUT_SECONDS`; `docs/DEPLOY.md` has the `max_connections` headroom sum. |
| 5.11 | Done. The user behind a token is cached 15 s (`AUTH_USER_CACHE_SECONDS`); a deactivation still takes effect at once through the force-logout path, on every instance. |
| 5.12 | Partly. The two costs that mattered are gone without restructuring the screen: the passage HTML (regex work) is built once per paper instead of on every clock tick and audio update, and each question block is memoised with a stable answer callback so a tick no longer re-renders the questions. Not done: moving the timer and audio clock into their own leaf components. The 7 browser tests pass on it. |
| 5.13 | Mostly. A given text is sanitised once and remembered; question blocks are `React.memo` with stable callbacks (see 5.12). Not done: memoising `ExamFooter`. |
| 5.14 | Done (the same memo). |
| 5.15 | Done. Every chart lives in `components/charts/charts.jsx` and is loaded with `next/dynamic` only when a page shows one; an unused chart import in the admin overview was removed. |
| 5.16 | Done. Fonts come from `next/font`; the blocking Google Fonts `@import` is gone. |
| 5.17 | Done. Notification polling and the clock refreshes stop in a hidden tab and catch up when it returns (the exam heartbeat is untouched); the shell and page share one `/me` request (cleared on sign-out). |
| 5.18 | Partly. Logo 533 KB -> 26 KB, home backdrop 281 KB -> 138 KB, unused `copperlane` files removed; a test keeps public images under 150 KB. Not done: `next/image` for exam figures. |
| 5.19 | Partly. Three pure-markup home sections are now server components; the others hold state or handlers. |
| 5.20 | Done. Admin papers, mock and user lists (and the mock builder's student search) ignore an answer that arrives for old search text. |
| 5.21 | Done. The shared package is compiled once in CI; typecheck and the API/web builds reuse it. `setup-node` already shares the npm cache between jobs. |
| 5.22 | Partly. `.dockerignore` now skips docs, db dumps, scripts and tests, and the API image carries `APP_VERSION` (checked: a built image reports it). Manifests-first layering was already in place. **Tried and not achieved:** keeping the web app's packages out of the API image. `npm ci --workspace=...` still installed `next`, `react` and `recharts` (image 1.63 GB either way), so the plain `npm ci` was put back. A real fix needs a separate install stage built from only the API and shared manifests; not done. |
| 5.23 | Done in the workflow files, not run: a migration that does not finish in 5 minutes now fails the deploy; it follows the execution it started; a failed API or web update fails the step; production deploys queue instead of cancelling each other; the old smoke test (which looked for the exam counts that `/health` no longer returns without a token) is replaced by `/api/health/ready`, which checks the database, the schema, and that the running build's `version` equals the image tag (`APP_VERSION` is baked into the API image). |

New settings: `PAPER_CACHE_SECONDS`, `AUTH_USER_CACHE_SECONDS`, `AUTO_SUBMIT_CONCURRENCY`, `DB_POOL_SIZE`, `DB_POOL_TIMEOUT_SECONDS`, `AUDIT_LOG_RETENTION_DAYS`, build arg `APP_VERSION`.
Caveats: all numbers are one laptop, so use them as relative; a short paper cache means a paper edited during an exam shows up within 30 s.

---

## Mock results release and scheduling (branch `feat/mock-results-release`, 2026-10-24)

Asked for by the owner. Built on top of `perf/phase-5-leftovers`, with `fix/writing-band-weighting` and `feat/contact-form` merged in (the release uses the Task 1 / Task 2 weighting).

**What a student sees.** A paper sat on a mock ends on a plain "submitted" page: no band, score, answers or transcript, and the server no longer sends them (on submit, when the attempt is opened again, on the mock page, in the dashboard figures). Reading and Listening are marked at once but kept hidden. When every paper the student sat has its band, the result is **released once**: the in-app notice, one email with Reading, Listening, Writing and overall, and the bands appear on the mock's page. Practice papers behave as before.

**Writing marking, per mock.** `Faculty mark it` (default): released after a teacher has scored every task. `AI marks it`: released when the AI evaluation of every task has finished; the band is labelled AI-assessed in the email and on the page, a teacher can still score it, and then the band is replaced and the student gets an "updated" email. If the AI fails, the mock waits for faculty; it never releases a zero. This changes the earlier rule of 3.6 (never from the AI) only for mocks the admin sets to AI.

**A paper the student did not sit** does not hold the result back once the mock has ended; Writing then shows "not given" and there is no overall band. A paper still being sat holds it until it is closed. A cancelled mock releases nothing.

**Admin.** Mock results page: "Result to student" column (Released / Waiting for marking / Not sat), counts, "Release now to everyone waiting" (gives each student what exists; audited), "Resend email" per student.

**Scheduling fixes.** A start or closing time in the past is refused. Once the start time has passed, or anyone has sat a paper, the papers, students, start time and title are frozen; only the instructions and a later closing time can change (the builder shows this). A once-a-minute clock (`MockLifecycleService`, on the worker) opens a scheduled mock at its start, marks it completed at its closing time (the attempt sweep then closes any paper still being sat), sends the reminder emails 24 hours and 15 minutes before the start (each once; the 24-hour one is skipped if the start is under an hour away) and releases finished results.

**Deploy notes.** Migration `20261024200000_mock_results_release` (idempotent): `writing_marking`, reminder stamps, `results_released_at`, `writing_band_source`, two notification types. Mocks already completed are marked released, so nothing vanishes; mocks in progress at deploy time are released when their marking finishes. Needs `WEB_APP_URL` (links in the emails) and SMTP to actually send; optional `MAIL_TIMEZONE`, `MOCK_LIFECYCLE`.

**Not built (suggested, not asked for):** a reminder to faculty when a Writing task is unmarked after 48 hours, extra time for individual students, a CSV export, per-question marks after release, a cron-free guarantee if the worker is down (results then wait until it is back).

---

## Whole-project review, 2026-10-24: the 12 fixes (branch `fix/audit-top-12`)

Six independent reviews read the code (auth, exam engine, mock release, content, web client, infrastructure). Hosting findings were left out on purpose (the owner will handle Azure settings). The 12 most serious findings are fixed, each with a test that fails without the fix:

| # | Problem | Fix |
|---|---|---|
| 1 | Offline late sync discarded an answer the student had changed offline (grading re-stamped each answer with the close time) | Grading no longer touches an answer's `updated_at` |
| 2 | Listening band 4.0 started at 11 correct answers | Starts at 10; both official tables tested for every raw score. **Existing Listening attempts that scored exactly 10 hold band 3.5 and are not recalculated** |
| 3 | No "updated" mail when faculty re-scored after a release | The stored band is left to the release service once released |
| 4 | AI-marked mock could release a fixed band from the mock AI provider | Ignored in production; AI marking cannot be chosen without a provider key |
| 5 | Students could see draft and cancelled mocks | Hidden from the dashboard and by direct link |
| 6 | Matching-headings paragraph answer (`correctAnswer`) reached students | Scrubbed like `answer` |
| 7 | A published paper's passage or audio could be edited under students | Wording can change; questions and audio cannot, and deletion is refused, while a published paper uses it |
| 8 | A choose-N question with more correct letters than N could not be scored | Refused at publish; the builder warns |
| 9 | Deactivating a faculty member stranded their essays | Returned to the shared queue; a migration repairs stranded ones |
| 10 | Logout was exempt from CSRF | Needs the token (the web client sends it and retries once) |
| 11 | An offline submit that was later refused left the exam locked | The shell is not marked submitted until the page says so |
| 12 | The options dialog pulled focus back every second | Effect no longer depends on an unstable callback |

**Left open from the review (medium and low):** see the review summary given to the owner; the main ones are the mock-release sweep limit of 200, a mock with no closing time never ending, `availableUntil: null` accepted on a started mock, draft mocks reachable, reminder wording after a reschedule, HTML in outgoing mail not escaped, and the matching-headings paragraph-row mode that cannot publish.

### Second pass on the 12 fixes (same branch)

Each fix was re-read by independent reviewers who looked for other paths with the same flaw. What they found and what was done:

- **Release:** a regrade after release (late sync of Reading/Listening) is now stored and announced once, a faculty score whose release check failed is picked up by the sweep, two checks at once send one mail, a late-synced essay is re-evaluated by the AI.
- **Progress:** a cancelled or draft mock's sittings no longer count as practice; "papers completed" ignores hidden mocks.
- **Published content:** the edit guard also covers blanks inside text, passage placeholders and answer corrections (refused with its own explanation: the paper is marked from the answers stored at publish), ignores key order and block ids, and an archived paper cannot be put back on sale after its questions, keys or options changed. Duplicate-publish returns only a still-published paper.
- **Publishing:** the heading chosen on a matching-headings paragraph row (`correctAnswer`) is now read when publishing, a few more answer-looking fields are dropped from the student view.
- **Faculty:** returning essays waits until the deactivated account's session is dropped, and the other faculty are notified.
- **Login CSRF:** login, forgot-password and reset-password refuse a browser request whose Origin is not one of `CORS_ORIGIN`.
- **Exam page:** a manual submit in flight when the clock runs out is not followed by a second one; a queued submit keeps retrying through a 5xx; the options dialog keeps Tab inside it and moves focus between its lists.
- **Config:** `GEMINI_API_KEY`, `AI_PROVIDER`, `OPENAI_API_KEY` are in `deploy/api.env.example`.

Deliberately not changed, and why: a cancelled mock that already released a result still disappears from the student's page (rare; needs a decision on what a cancelled mock should show); a Listening matching-headings block built from paragraph rows still cannot render (Listening has no passage); an admin view of the shared essay queue; a tolerance for an edit made within network latency of an autosave (window of milliseconds); whether the database session time zone is UTC (late sync compares timestamps; it is the same assumption autosave has always made).

---

## Browser test suite (branch `test/e2e-full`, 2026-10-25)

52 browser tests (about 11 minutes): the click-everything sweep of 45 pages, 8 scenarios and the 8 earlier checks. See `docs/E2E_TESTING.md` and `docs/E2E_INVENTORY.md`.

Real problems they found and fixed: the student CSV import was broken since the file split of item 6.3 (its rules were lost; nothing noticed); there was no way to cancel a mock from the admin screen (button, confirmation and a notice to students added); the import dialog showed "[object Object]", started with sample passwords and did not report skipped rows; lint now fails on undefined names. Everything else the scenarios checked behaved as designed.

---

## Phase 6 — Structure & maintainability (behaviour-preserving)

Do these last, each in its own PR, each protected by tests.

| # | Task |
|---|------|
| 6.1 | Merge `ReadingBuilderForms` + `ListeningBuilderForms` (≈90% identical) into one component parameterised by skill; one `QUESTION_TYPES` source |
| 6.2 | Share a `useCmsList` hook (list/search/pagination/delete) across the three builders; one shared Quill config in `lib/quill-modules.js` (fix the missing cancel guard) |
| 6.3 | Split big files: `CbtShell.jsx` (944), `ReadingBuilder.jsx`, `ListeningBuilder.jsx`, `WritingBuilder.jsx`, `UsersAdmin.jsx`, `MockBuilder.jsx`, `MockResults.jsx` |
| 6.4 | Extract shared exam chrome (header, timer, fullscreen, resizer, confirm dialog, footer) so `WritingCbtLayout` and `CbtShell` stop drifting |
| 6.5 | Extract a shared portal shell (boot, skeleton, sidebar) for Admin/Faculty/Student; a `useRequireRole` hook replacing per-page `fetchMe` boilerplate |
| 6.6 | Builder draft protection: `beforeunload` warning + local draft autosave; consistent post-save behaviour across builders |
| 6.7 | Accessibility of the exam UI: real buttons/roles/labels for header controls, palette and part boxes; `aria-live` timer; dialog focus trap/Esc; labelled essay textarea; `prefers-reduced-motion` |
| 6.8 | Continue the TypeScript migration, in this order: `lib/auth-client.js` (single API layer) → `lib/exam-results.js` → `student-utils` → leaf components → shells. Only convert files that have tests |
| 6.9 | Dead code removal: unused components/config/data (`StudentCalendar`, `student-navigation`, `navigation`, `data/features|platform|footer`), unused `CbtShell` state/props, unused `getAiEvaluation`/`triggerAiEvaluation` or wire them up (poll AI status, handle `failed`) |
| 6.10 | Repo hygiene: move `scripts/fix-*`, `deep-audit-*`, `import-ptp-*` and `apps/api/src/scripts/import-*.ts` into `scripts/archive/` (they delete student attempts and use hardcoded personal paths); delete `fix_prisma_writing.py`; add guards (`--apply`, dry-run default) to anything kept; move local `.git/info/exclude` entries into `.gitignore`; generate `ielts_question_types_reference.json` instead of tracking it |
| 6.11 | Docs: mark `plan.md` as the original design (infra is Azure + Cloudinary); fix README/DEPLOY/`db/README` mismatches (email domains, `lint` job, health behaviour); update `PROGRESS.md` |


### Phase 6 status - mostly done (2026-10-24, branch `perf/phase-5-leftovers`)

| # | Result |
|---|--------|
| 6.1 | Done. Reading and Listening share one block editor (`components/admin/question-forms/QuestionForms.jsx`, switched on `skill`) and one list of block types; the two old files are thin wrappers. A test pins the differences that are real (wording, paragraph-only matching and heading drop zones for Reading, "Section" for Listening). |
| 6.2 | Done. `useCmsList` (list, search, paging, delete) is used by the Reading, Listening and Writing builders; one editor toolbar in `lib/quill-modules.js` (with the cancel guard on the image picker) replaces the two private copies. |
| 6.3 | Partly. Users admin is now a short page plus three dialogs and a utilities file; the passage HTML builder (`exam/passage-html.js`), the paper picker hook and the block forms are out of their big files. Not split: the rest of CbtShell, the three builders' list/editor views, MockResults. |
| 6.4 | Partly. One `ExamHeader` for all exam screens (it carries the keyboard and screen-reader fixes of 6.7). The footer, submit dialog and options sheet were already shared. The resizer is still in each layout. |
| 6.5 | Partly. `usePortalUser(role)` is the sign-in check for the admin, faculty and student shells (it keeps the hydration-safe first render). The sidebar and top bar are still three similar files. |
| 6.6 | Done. Each builder warns before the tab is closed or Back is pressed with unsaved work, keeps a copy in the browser a second after each change and offers it back next time (`useDraftGuard`), and the Writing builder now stays on the task after saving like the other two. |
| 6.7 | Done for the exam: header buttons are real buttons with names, the question palette and part boxes work from the keyboard and say answered / not answered, the timer is a `timer` and a polite announcement is made at 10, 5 and 1 minute, the options sheet is a labelled dialog that takes focus, closes on Esc and returns focus, the essay box is labelled, and the system "reduce motion" setting is respected. Not audited: a full screen-reader pass by a person. |
| 6.8 | Partly. `auth-client`, `exam-results`, `student-utils`, `exam-journal`, `server-clock` and `safe-link` are TypeScript. The API layer's parameters are typed; its replies are still loose and should be tightened per endpoint against the shared schemas. Components and shells are still JavaScript. |
| 6.9 | Done. Unused navigation configs, home-page data files, the student calendar and the unused AI evaluation helpers are deleted, and unused imports across the components removed. (The AI evaluation endpoints stay on the server; the web page does not poll them.) |
| 6.10 | Done. Import, audit and repair scripts moved to `scripts/archive/` with a note that they are not to be run again; `fix_prisma_writing.py` deleted; the generated question-types file is no longer tracked; local-only sync files are in `.gitignore`. |
| 6.11 | Done. `plan.md` is marked as the original design; README, DEPLOY and PROGRESS corrected (health endpoints, blocking lint job, offline exam, contact form). |

Phase 4 leftover closed on the way: a mail the server refuses is tried twice more in the background (`MAIL_RETRY_DELAYS_MS`); it is memory only, so a restart drops it. Not done: a durable outbox table, the per-IP login throttle (kept per account on purpose) and Cloudinary orphan clean-up.

---

## Manual smoke checklist (run after every phase)

- Login as admin / faculty / student; wrong password; logout
- Admin: create passage → assemble → publish Reading; same for Listening and Writing; preview a paper
- Admin: create mock, assign audience, launch; view results
- Student: start Reading practice → answer every question type → submit → score and band correct
- Student: Listening (audio plays through, grace period, submit); Writing (type, switch tasks, submit)
- Student: refresh mid-exam; go offline then online; let timer expire
- Faculty: claim, score a writing submission; student sees band and notification
- Mock flow end to end including overall band
- No answer keys visible in the browser network tab during a sitting

## Suggested order

Phase 0 → 1 → 2 → 3 → 4 → 5 → 6. Phases 4 and 5 can run in parallel once Phase 2 is done. Each phase ends only when its exit criteria and the smoke checklist pass.
