-- Combined writing paper: multiple prompts per paper + single mock slot
ALTER TYPE "PaperSkill" ADD VALUE IF NOT EXISTS 'writing';

DROP INDEX IF EXISTS "writing_prompts_paper_id_key";
ALTER TABLE "writing_prompts" DROP CONSTRAINT IF EXISTS "writing_prompts_paper_id_key";

CREATE UNIQUE INDEX IF NOT EXISTS "writing_prompts_paper_id_task_type_key"
  ON "writing_prompts"("paper_id", "task_type");

ALTER TABLE "mock_tests" ADD COLUMN IF NOT EXISTS "writing_paper_id" UUID;

DO $$ BEGIN
  ALTER TABLE "mock_tests"
    ADD CONSTRAINT "mock_tests_writing_paper_id_fkey"
    FOREIGN KEY ("writing_paper_id") REFERENCES "papers"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "mock_tests_writing_paper_id_idx" ON "mock_tests"("writing_paper_id");
