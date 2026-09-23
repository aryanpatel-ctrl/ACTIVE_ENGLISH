-- The AiEvaluation model was added to schema.prisma when the Gemini writing
-- evaluation engine landed, but no migration was ever generated for it — the
-- table reached the shared Neon database through `prisma db push`. Any database
-- built from migrations alone (a fresh environment, CI, the Azure migration
-- job) therefore had no `ai_evaluations` table, and AI evaluation failed at
-- runtime with "relation does not exist".
--
-- Written idempotently because the existing Neon database already has these
-- objects; `migrate deploy` must be able to apply this without erroring there.

-- CreateEnum
DO $$
BEGIN
    CREATE TYPE "AiEvaluationStatus" AS ENUM ('queued', 'processing', 'completed', 'failed');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END
$$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "ai_evaluations" (
    "id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "status" "AiEvaluationStatus" NOT NULL DEFAULT 'queued',
    "task_achievement" DECIMAL(3,1) NOT NULL DEFAULT 0.0,
    "coherence_cohesion" DECIMAL(3,1) NOT NULL DEFAULT 0.0,
    "lexical_resource" DECIMAL(3,1) NOT NULL DEFAULT 0.0,
    "grammar_accuracy" DECIMAL(3,1) NOT NULL DEFAULT 0.0,
    "overall_band" DECIMAL(3,1) NOT NULL DEFAULT 0.0,
    "general_feedback" TEXT,
    "strengths" JSONB,
    "weaknesses" JSONB,
    "annotations" JSONB,
    "rewritten_essay" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'openai',
    "model_used" TEXT NOT NULL DEFAULT 'gpt-4o-mini',
    "tokens_used" INTEGER,
    "latency_ms" INTEGER,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_evaluations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ai_evaluations_submission_id_key" ON "ai_evaluations"("submission_id");
CREATE INDEX IF NOT EXISTS "ai_evaluations_submission_id_idx" ON "ai_evaluations"("submission_id");
CREATE INDEX IF NOT EXISTS "ai_evaluations_status_idx" ON "ai_evaluations"("status");

-- AddForeignKey
DO $$
BEGIN
    ALTER TABLE "ai_evaluations"
        ADD CONSTRAINT "ai_evaluations_submission_id_fkey"
        FOREIGN KEY ("submission_id") REFERENCES "writing_submissions"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END
$$;
