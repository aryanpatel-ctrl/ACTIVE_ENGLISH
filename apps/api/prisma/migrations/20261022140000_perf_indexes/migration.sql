-- Indexes for queries that were scanning (phase 5.1). Written idempotently so `migrate deploy` is safe
-- against a database that already has them. They lock writes to a table while building; the tables
-- involved are small except test_attempts, so run this deploy outside an exam window.

-- Faculty queue and reports sort by these.
CREATE INDEX IF NOT EXISTS "writing_submissions_submitted_at_idx" ON "writing_submissions" ("submitted_at");
CREATE INDEX IF NOT EXISTS "writing_scores_reviewed_at_idx" ON "writing_scores" ("reviewed_at");

-- A student's finished attempts, newest first (progress, history, practice lists).
CREATE INDEX IF NOT EXISTS "test_attempts_student_id_status_submitted_at_idx" ON "test_attempts" ("student_id", "status", "submitted_at");

-- Foreign keys without an index: deleting or re-pointing a CMS passage, listening part or writing
-- task had to scan the whole table to find who referenced it.
CREATE INDEX IF NOT EXISTS "sections_cmsPassageId_idx" ON "sections" ("cmsPassageId");
CREATE INDEX IF NOT EXISTS "sections_cmsListeningPartId_idx" ON "sections" ("cmsListeningPartId");
CREATE INDEX IF NOT EXISTS "writing_prompts_cms_writing_task_id_idx" ON "writing_prompts" ("cms_writing_task_id");

-- submission_id already has a unique index (ai_evaluations_submission_id_key); this one duplicated it.
DROP INDEX IF EXISTS "ai_evaluations_submission_id_idx";
