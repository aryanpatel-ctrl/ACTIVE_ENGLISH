# Browser tests (end to end)

These drive a real Chrome browser against the real app and a throwaway database, the way people use it.
They never touch your live data: the database name must contain "test", and the API and web server are
started on their own ports (4310 and 3100).

## Running them

```bash
docker compose up -d              # local Postgres (and Redis) must be running
npm run test:e2e -w @ielts/web    # builds the API, seeds the test database, runs everything (about 11 minutes)
```

Useful variations (from `apps/web`, after one `npm run test:e2e` has built and seeded):

```bash
node e2e/prepare.mjs                                              # reset the test data first
npx playwright test e2e/scenario-mock-journey.spec.mjs            # one file
npx playwright test --headed --workers=1 e2e/scenario-faculty.spec.mjs   # watch the browser
npx playwright show-trace test-results/<folder>/trace.zip         # replay a failure
```

Each scenario assumes freshly seeded data, so run `node e2e/prepare.mjs` before re-running a single file.

## What is covered

| File | What it proves |
|---|---|
| `sweep.spec.mjs` | Every page of every role opens with no error, and every harmless control can be clicked without breaking anything (45 pages). The list of pages and controls is in `docs/E2E_INVENTORY.md`. |
| `scenario-mock-journey.spec.mjs` | Admin creates and launches a mock; a student sits Reading, Listening and Writing and is shown nothing about the result; the reviewer scores; the result is released once, with one email, and appears on the mock page. |
| `scenario-mock-rules.spec.mjs` | What the mock form refuses (past start, end before start, short title, AI marking without a provider), the frozen mock, "Release now" and "Resend", cancelling. |
| `scenario-admin-content.spec.mjs` | The Reading, Listening and Writing builders, assembling and publishing a paper, and a published paper's questions being protected. |
| `scenario-people.spec.mjs` | Adding and importing students, deactivating and reactivating, a deactivated reviewer's essays returning to the queue. |
| `scenario-student-exam.spec.mjs` | Practice lists, the exam screen (timer, palette, options sheet), submit confirmation, results with answers, Listening transcript afterwards, Writing word count. |
| `scenario-faculty.spec.mjs` | The review queue, scoring with four criteria, the student being told, read-only after scoring, one reviewer not scoring another's essay. |
| `scenario-account-access.spec.mjs` | Signing in and out for each role, forgotten password by email, the profile page, who may open which pages and server calls. |
| `student-*.spec.mjs` | The earlier checks: a Reading sitting, the offline exam and its late sync, leaving and refreshing, a Writing sitting, a mock paper. |

## How they work

- `prepare.mjs` migrates the test database and seeds a small school: an administrator, two reviewers,
  three students, CMS content, Reading, Listening and Writing papers, a draft and a live mock, and a few
  finished sittings. It writes the ids to `e2e/.seed.json` (not committed).
- `mail-sink.mjs` is a tiny mail server. The API sends its emails to it, so the tests can read them
  and nothing reaches a real inbox. Real SMTP settings are never used in the tests.
- `helpers.mjs` holds the sign-in helper (which waits out the server's 10-sign-ins-a-minute limit), the mail
  reader, a silent audio file for the demo recordings, and a watcher that fails a test when a page
  throws, logs an error, or gets an error from the server.

## Not covered

Real email delivery, real AI marking (the app refuses AI marking without a provider key, which is itself
tested), uploading images (they go to Cloudinary), real audio, anything on Azure, and how pages look.

## Sitting a mock paper in a test

A paper of a mock has no Submit button; it ends when its timer does. A test therefore cannot click
Submit. It installs a fake clock (`page.clock.install()`) before the page loads, answers, then calls
`runOutTheClock(page)` from `e2e/helpers.mjs`, which moves the page's clock two hours on, and waits
for the redirect to the mock's page. The clock stays moved for that tab, so each paper is sat in a tab
of its own (see `sit()` in `scenario-mock-journey.spec.mjs`).
