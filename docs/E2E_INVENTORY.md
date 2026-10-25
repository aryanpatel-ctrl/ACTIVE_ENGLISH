# End-to-end inventory: every page and control, per role

Generated from the click-everything sweep (`apps/web/e2e/sweep.spec.mjs`, run with `npm run test:e2e`). It opens each page, lists every control, clicks the harmless ones, and fails on any error (uncaught error, console error, failed request, server error, blank page).

Controls that change data or end a session are **not** clicked by the sweep. They are listed under *Left to a scenario*, and each needs a scenario test (`apps/web/e2e/scenario-*.spec.mjs`). Opening `/practice/<id>` or `/attempts/<id>` starts a sitting, so the sweep does not follow those; the exam scenarios cover them.

Totals: **public** 4 pages, 61 controls listed, 0 clicked; **admin** 26 pages, 767 controls listed, 53 clicked; **faculty** 7 pages, 133 controls listed, 16 clicked; **student** 8 pages, 168 controls listed, 16 clicked.

## Public

| Page | Controls listed | Clicked | Problems |
|---|---:|---:|---:|
| `/` | 42 | - | 0 |
| `/login` | 9 | - | 0 |
| `/forgot-password` | 5 | - | 0 |
| `/reset-password?token=none` | 5 | - | 0 |

## Admin

| Page | Controls listed | Clicked | Problems |
|---|---:|---:|---:|
| `/admin` | 26 | 1 | 0 |
| `/admin/papers` | 37 | 1 | 0 |
| `/admin/papers/<id>/preview` | 27 | 7 | 0 |
| `/admin/builder` | 27 | 1 | 0 |
| `/admin/assembler` | 27 | 1 | 0 |
| `/admin/listening-builder` | 27 | 1 | 0 |
| `/admin/listening-assembler` | 25 | 1 | 0 |
| `/admin/writing-builder` | 31 | 1 | 0 |
| `/admin/writing-assembler` | 28 | 1 | 0 |
| `/admin/mocks` | 34 | 1 | 0 |
| `/admin/mocks/new` | 38 | 1 | 0 |
| `/admin/mocks/<id>` | 43 | 1 | 0 |
| `/admin/mocks/<id>` | 43 | 1 | 0 |
| `/admin/mocks/<id>/results` | 28 | 1 | 0 |
| `/admin/users` | 38 | 3 | 0 |
| `/admin/users/<id>` | 22 | 1 | 0 |
| `/admin/attempts/<id>` | 23 | 1 | 0 |
| `/admin/audit` | 25 | 1 | 0 |
| `/admin/profile` | 28 | 1 | 0 |
| `/admin/users?tab=students&action=import` | 42 | 6 | 0 |
| `/admin/papers/<id>/preview` | 24 | 5 | 0 |
| `/admin/papers/<id>/preview` | 27 | 7 | 0 |
| `/admin/papers/<id>/preview` | 24 | 5 | 0 |
| `/admin/mocks/<id>/results` | 26 | 1 | 0 |
| `/admin/users/<id>` | 24 | 1 | 0 |
| `/admin/users/<id>` | 23 | 1 | 0 |

**Left to a scenario (18):**

- button "Log out" (on `/admin`, `/admin/assembler`, `/admin/attempts/<id>`, …)
- button "Archive" (on `/admin/papers`)
- button "Submit" (on `/admin/papers/<id>/preview`)
- button "Add Reading Passage" (on `/admin/builder`)
- button "Delete" (on `/admin/builder`, `/admin/listening-builder`, `/admin/writing-builder`)
- button "Assign Slot" (on `/admin/assembler`, `/admin/listening-assembler`, `/admin/writing-assembler`)
- button "Add Listening Part" (on `/admin/listening-builder`)
- button "Add Task 1 (Visual)" (on `/admin/writing-builder`)
- button "Add Task 2 (Essay)" (on `/admin/writing-builder`)
- radio "writingMarking" (on `/admin/mocks/<id>`, `/admin/mocks/new`)
- button "Save Mock Draft" (on `/admin/mocks/<id>`, `/admin/mocks/new`)
- button "Schedule / Launch Mock" (on `/admin/mocks/<id>`)
- button "Import CSV" (on `/admin/users`, `/admin/users?tab=students&action=import`)
- button "Add Student" (on `/admin/users`, `/admin/users?tab=students&action=import`)
- button "Deactivate" (on `/admin/users`, `/admin/users?tab=students&action=import`)
- button "Save Changes" (on `/admin/profile`)
- button "Cancel" (on `/admin/users?tab=students&action=import`)
- button "Validate & Import" (on `/admin/users?tab=students&action=import`)

## Faculty

| Page | Controls listed | Clicked | Problems |
|---|---:|---:|---:|
| `/faculty` | 18 | 2 | 0 |
| `/faculty/reviews` | 21 | 2 | 0 |
| `/faculty/reviews/<id>` | 20 | 4 | 0 |
| `/faculty/reviews/<id>` | 20 | 2 | 0 |
| `/faculty/results` | 14 | 2 | 0 |
| `/faculty/profile` | 19 | 2 | 0 |
| `/faculty/reviews?status=reviewed` | 21 | 2 | 0 |

**Left to a scenario (3):**

- button "Log out" (on `/faculty`, `/faculty/profile`, `/faculty/results`, …)
- button "Release Official Band 6.0" (on `/faculty/reviews/<id>`)
- button "Save Changes" (on `/faculty/profile`)

## Student

| Page | Controls listed | Clicked | Problems |
|---|---:|---:|---:|
| `/student` | 24 | 2 | 0 |
| `/student/practice` | 23 | 2 | 0 |
| `/student/listening` | 23 | 2 | 0 |
| `/student/writing` | 23 | 2 | 0 |
| `/student/mocks` | 19 | 2 | 0 |
| `/student/mocks/<id>` | 19 | 2 | 0 |
| `/student/results` | 15 | 2 | 0 |
| `/student/profile` | 22 | 2 | 0 |

**Left to a scenario (6):**

- button "Log out" (on `/student`, `/student/listening`, `/student/mocks`, …)
- button "Start Timed Test" (on `/student/listening`, `/student/practice`, `/student/writing`)
- button "Start Reading" (on `/student/mocks/<id>`)
- button "Start Listening" (on `/student/mocks/<id>`)
- button "Start Writing" (on `/student/mocks/<id>`)
- button "Save Changes" (on `/student/profile`)

