-- Mock results are held back until marking is complete, then released once (see MockReleaseService).
-- Idempotent so `migrate deploy` is safe against a database that already has parts of it.
DO $$ BEGIN
  CREATE TYPE "WritingMarking" AS ENUM ('faculty', 'ai');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'mock_result_released';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'mock_reminder';

ALTER TABLE "mock_tests" ADD COLUMN IF NOT EXISTS "writing_marking" "WritingMarking" NOT NULL DEFAULT 'faculty';
ALTER TABLE "mock_tests" ADD COLUMN IF NOT EXISTS "reminder_24h_sent_at" TIMESTAMP(3);
ALTER TABLE "mock_tests" ADD COLUMN IF NOT EXISTS "reminder_15m_sent_at" TIMESTAMP(3);

ALTER TABLE "mock_test_assignments" ADD COLUMN IF NOT EXISTS "writing_band_source" TEXT;
ALTER TABLE "mock_test_assignments" ADD COLUMN IF NOT EXISTS "results_released_at" TIMESTAMP(3);

-- Mocks sat before this change were shown to students as they went. Mark them released, so none
-- of them vanishes from a student's page the moment this is deployed.
UPDATE "mock_test_assignments" SET "results_released_at" = COALESCE("submitted_at", "updated_at")
WHERE "results_released_at" IS NULL AND "status" = 'completed';
