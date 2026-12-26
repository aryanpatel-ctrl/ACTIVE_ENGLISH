# IELTS CBT OS — progress

Living status for the current product. Tick only what is **done and verified**.

**Scale target:** ~1,500 users · 3 roles · Reading / Listening / Writing papers.
**Stack:** Next.js (`apps/web`) + NestJS (`apps/api`) + Postgres + Redis + Cloudinary.

`[x]` done · `[~]` partial · `[ ]` later

---

## Overall

| Area | Status |
|------|--------|
| Auth, RBAC, admin user provisioning | `[x]` cookie sessions + CSRF + password reset |
| Reading / Listening / Writing CMS | `[x]` builder → assembler → publish |
| Student CBT (R/L/W) + faculty writing queue | `[x]` |
| Full mocks (R + L + W required to launch) | `[x]` |
| Student dashboard / results / in-app + email notify | `[x]` / `[~]` email if SMTP is set |
| Automated tests (grading / CMS convert / mock overall) | `[x]` `npm test` in `@ielts/shared` |
| Exam survives a dropped connection (answers kept on the device, sent when it returns) | `[x]` 10-minute late-sync window, see `docs/IMPROVEMENT_PLAN.md` |
| Contact form (emails `CONTACT_TO`) | `[x]` needs SMTP set |
| Speaking | `[ ]` not in the product |
| Self-registration | `[ ]` admin-provisioned only |

---

## Done in the current product

- Three-role portals (`/admin`, `/faculty`, `/student`)
- JWT in **httpOnly cookies** (not localStorage) + CSRF header
- Reading / Listening / Writing authoring and student exam chrome
- Mocks require published Reading **and** Listening **and** combined Writing
- Start does not resume; leaving the exam or loading a stale attempt URL expires it
- Admin can open a student’s sitting (paper, band, integrity events)
- Faculty can see Reading / Listening / Writing bands, not only the writing queue
- Paper library can archive / re-publish
- Profile: name + change password; forgot-password email if SMTP is configured
- `paper_questions.section_id` is a real FK to `sections`

---

## Later (not blocking the current CBT loop)

- Speaking module
- WhatsApp (email is the extra channel today)
- Printable writing PDF
- Question-level analytics
- Persist CBT contrast/text-size per user
- Hindi / i18n
- Shared CBT chrome extracted to one shell

See `docs/DEPLOY.md` for production env (RDS, Redis, Cloudinary, CORS, cookies, SMTP).

---

## TypeScript migration (apps/web)

The web app is being converted file by file rather than in one unreviewable
change. `tsconfig.json` runs `strict` with `allowJs: true` and `checkJs: false`,
so untouched `.jsx` files keep working exactly as before and a converted file is
type-checked properly from the moment it lands.

`npm run typecheck` covers shared, api **and** web, and CI runs it as a blocking
step, so a type error in a converted file fails the build.

Converted so far:

- `lib/cn.ts`
- `lib/initials.ts`
- `lib/block-id.ts`
- `lib/sanitize-html.ts`
- `lib/server-clock.ts`, `lib/safe-link.ts`, `lib/exam-journal.ts`
- `lib/exam-results.ts`, `lib/auth-client.ts` (the single API layer)
- `components/student/student-utils.ts`

Next: leaf components, then the shells. `auth-client.ts` parameters are typed by name (ids are strings,
bodies are records); the response types are still `any`, to be tightened per endpoint with the shared Zod schemas.
Convert a file only when it has tests, for the same reason the exam-shell merge
waited for them.
