-- When a student's connection dropped and their answers reached the server after the deadline, the
-- server accepts what was captured before it, once (phase 2.3). This marks such an attempt so staff
-- can see it. Idempotent so `migrate deploy` is safe against a database that already has it.
ALTER TABLE "test_attempts" ADD COLUMN IF NOT EXISTS "late_synced_at" TIMESTAMP(3);
