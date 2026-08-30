-- Drop unused mock writing task-1/task-2 slots (UI only uses combined writing).
ALTER TABLE "mock_tests" DROP CONSTRAINT IF EXISTS "mock_tests_writing1_paper_id_fkey";
ALTER TABLE "mock_tests" DROP CONSTRAINT IF EXISTS "mock_tests_writing2_paper_id_fkey";
DROP INDEX IF EXISTS "mock_tests_writing1_paper_id_idx";
DROP INDEX IF EXISTS "mock_tests_writing2_paper_id_idx";
ALTER TABLE "mock_tests" DROP COLUMN IF EXISTS "writing1_paper_id";
ALTER TABLE "mock_tests" DROP COLUMN IF EXISTS "writing2_paper_id";

-- Heartbeat so abandoned sittings expire without waiting for the next Start click.
ALTER TABLE "test_attempts" ADD COLUMN IF NOT EXISTS "last_heartbeat_at" TIMESTAMP(3);

-- Password reset tokens.
CREATE TABLE IF NOT EXISTS "password_reset_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");
CREATE INDEX IF NOT EXISTS "password_reset_tokens_token_hash_idx" ON "password_reset_tokens"("token_hash");

ALTER TABLE "password_reset_tokens"
  DROP CONSTRAINT IF EXISTS "password_reset_tokens_user_id_fkey";
ALTER TABLE "password_reset_tokens"
  ADD CONSTRAINT "password_reset_tokens_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Clear orphaned section pointers before adding the FK.
UPDATE "paper_questions"
SET "section_id" = NULL
WHERE "section_id" IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "sections" s WHERE s."id" = "paper_questions"."section_id"
  );

CREATE INDEX IF NOT EXISTS "paper_questions_section_id_idx" ON "paper_questions"("section_id");

ALTER TABLE "paper_questions"
  DROP CONSTRAINT IF EXISTS "paper_questions_section_id_fkey";
ALTER TABLE "paper_questions"
  ADD CONSTRAINT "paper_questions_section_id_fkey"
  FOREIGN KEY ("section_id") REFERENCES "sections"("id") ON DELETE SET NULL ON UPDATE CASCADE;
