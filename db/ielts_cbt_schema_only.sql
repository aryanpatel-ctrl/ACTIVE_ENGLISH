-- IELTS CBT schema (concatenated Prisma migrations)
-- Prefer db/ielts_cbt_full.sql for a ready database with demo data.

-- >>> apps/api/prisma/migrations/20260824170536_init_auth_users/migration.sql
-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('admin', 'faculty', 'student');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('active', 'inactive');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_idx" ON "audit_logs"("actor_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- >>> apps/api/prisma/migrations/20260824171558_add_papers_question_bank/migration.sql
-- CreateEnum
CREATE TYPE "PaperSkill" AS ENUM ('reading', 'listening', 'writing_task1', 'writing_task2');

-- CreateEnum
CREATE TYPE "PaperStatus" AS ENUM ('draft', 'published', 'archived');

-- CreateEnum
CREATE TYPE "SectionType" AS ENUM ('reading_passage', 'listening_audio');

-- CreateEnum
CREATE TYPE "QuestionSkill" AS ENUM ('reading', 'listening');

-- CreateEnum
CREATE TYPE "WritingTaskType" AS ENUM ('task1', 'task2');

-- CreateTable
CREATE TABLE "papers" (
    "id" UUID NOT NULL,
    "skill" "PaperSkill" NOT NULL,
    "title" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "PaperStatus" NOT NULL DEFAULT 'draft',
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "papers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sections" (
    "id" UUID NOT NULL,
    "paper_id" UUID NOT NULL,
    "section_type" "SectionType" NOT NULL,
    "order_index" INTEGER NOT NULL,
    "title" TEXT,
    "passage_text" TEXT,
    "audio_url" TEXT,
    "transcript_text" TEXT,
    "duration_seconds" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" UUID NOT NULL,
    "skill" "QuestionSkill" NOT NULL,
    "question_type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "difficulty" TEXT,
    "topic_tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "marks" DECIMAL(4,2) NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paper_questions" (
    "paper_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "order_index" INTEGER NOT NULL,
    "section_id" UUID,

    CONSTRAINT "paper_questions_pkey" PRIMARY KEY ("paper_id","question_id")
);

-- CreateTable
CREATE TABLE "writing_prompts" (
    "id" UUID NOT NULL,
    "paper_id" UUID NOT NULL,
    "task_type" "WritingTaskType" NOT NULL,
    "prompt_text" TEXT NOT NULL,
    "chart_image_url" TEXT,
    "min_word_count" INTEGER NOT NULL DEFAULT 150,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "writing_prompts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "papers_skill_status_idx" ON "papers"("skill", "status");

-- CreateIndex
CREATE INDEX "sections_paper_id_idx" ON "sections"("paper_id");

-- CreateIndex
CREATE UNIQUE INDEX "sections_paper_id_order_index_key" ON "sections"("paper_id", "order_index");

-- CreateIndex
CREATE INDEX "questions_skill_question_type_idx" ON "questions"("skill", "question_type");

-- CreateIndex
CREATE INDEX "paper_questions_question_id_idx" ON "paper_questions"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "paper_questions_paper_id_order_index_key" ON "paper_questions"("paper_id", "order_index");

-- CreateIndex
CREATE UNIQUE INDEX "writing_prompts_paper_id_key" ON "writing_prompts"("paper_id");

-- AddForeignKey
ALTER TABLE "papers" ADD CONSTRAINT "papers_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sections" ADD CONSTRAINT "sections_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_questions" ADD CONSTRAINT "paper_questions_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paper_questions" ADD CONSTRAINT "paper_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "writing_prompts" ADD CONSTRAINT "writing_prompts_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- >>> apps/api/prisma/migrations/20260824171615_questions_payload_gin/migration.sql
-- GIN index for JSONB question payloads (analytics / filtering later)
CREATE INDEX IF NOT EXISTS questions_payload_gin_idx ON questions USING GIN (payload jsonb_path_ops);

-- >>> apps/api/prisma/migrations/20260824200000_paper_source_key/migration.sql
-- AlterTable
ALTER TABLE "papers" ADD COLUMN "source_key" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "papers_source_key_key" ON "papers"("source_key");

-- >>> apps/api/prisma/migrations/20260825122500_add_mock_tests/migration.sql
-- CreateEnum
CREATE TYPE "MockTestStatus" AS ENUM ('draft', 'scheduled', 'live', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "MockAssignmentStatus" AS ENUM ('not_started', 'in_progress', 'completed');

-- CreateEnum
CREATE TYPE "MockAudienceMode" AS ENUM ('all', 'selected');

-- CreateTable
CREATE TABLE "mock_tests" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "instructions" TEXT,
    "reading_paper_id" UUID,
    "listening_paper_id" UUID,
    "writing1_paper_id" UUID,
    "writing2_paper_id" UUID,
    "created_by" UUID NOT NULL,
    "scheduled_launch_at" TIMESTAMP(3),
    "available_until" TIMESTAMP(3),
    "status" "MockTestStatus" NOT NULL DEFAULT 'draft',
    "audience_mode" "MockAudienceMode" NOT NULL DEFAULT 'all',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mock_tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mock_test_assignments" (
    "id" UUID NOT NULL,
    "mock_test_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "MockAssignmentStatus" NOT NULL DEFAULT 'not_started',
    "overall_band_score" DECIMAL(3,1),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mock_test_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mock_tests_status_scheduled_launch_at_idx" ON "mock_tests"("status", "scheduled_launch_at");

-- CreateIndex
CREATE INDEX "mock_tests_created_by_idx" ON "mock_tests"("created_by");

-- CreateIndex
CREATE INDEX "mock_tests_reading_paper_id_idx" ON "mock_tests"("reading_paper_id");

-- CreateIndex
CREATE INDEX "mock_tests_listening_paper_id_idx" ON "mock_tests"("listening_paper_id");

-- CreateIndex
CREATE INDEX "mock_tests_writing1_paper_id_idx" ON "mock_tests"("writing1_paper_id");

-- CreateIndex
CREATE INDEX "mock_tests_writing2_paper_id_idx" ON "mock_tests"("writing2_paper_id");

-- CreateIndex
CREATE UNIQUE INDEX "mock_test_assignments_mock_test_id_student_id_key" ON "mock_test_assignments"("mock_test_id", "student_id");

-- CreateIndex
CREATE INDEX "mock_test_assignments_mock_test_id_status_idx" ON "mock_test_assignments"("mock_test_id", "status");

-- CreateIndex
CREATE INDEX "mock_test_assignments_student_id_status_idx" ON "mock_test_assignments"("student_id", "status");

-- AddForeignKey
ALTER TABLE "mock_tests" ADD CONSTRAINT "mock_tests_reading_paper_id_fkey" FOREIGN KEY ("reading_paper_id") REFERENCES "papers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mock_tests" ADD CONSTRAINT "mock_tests_listening_paper_id_fkey" FOREIGN KEY ("listening_paper_id") REFERENCES "papers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mock_tests" ADD CONSTRAINT "mock_tests_writing1_paper_id_fkey" FOREIGN KEY ("writing1_paper_id") REFERENCES "papers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mock_tests" ADD CONSTRAINT "mock_tests_writing2_paper_id_fkey" FOREIGN KEY ("writing2_paper_id") REFERENCES "papers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mock_tests" ADD CONSTRAINT "mock_tests_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mock_test_assignments" ADD CONSTRAINT "mock_test_assignments_mock_test_id_fkey" FOREIGN KEY ("mock_test_id") REFERENCES "mock_tests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mock_test_assignments" ADD CONSTRAINT "mock_test_assignments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- >>> apps/api/prisma/migrations/20260825134000_mock_assignment_results/migration.sql
-- CreateEnum
CREATE TYPE "WritingReviewStatus" AS ENUM ('none', 'pending', 'completed');

-- AlterTable
ALTER TABLE "mock_test_assignments"
ADD COLUMN "reading_band_score" DECIMAL(3,1),
ADD COLUMN "listening_band_score" DECIMAL(3,1),
ADD COLUMN "writing_band_score" DECIMAL(3,1),
ADD COLUMN "writing_review_status" "WritingReviewStatus" NOT NULL DEFAULT 'none',
ADD COLUMN "submitted_at" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "mock_test_assignments_mock_test_id_writing_review_status_idx"
ON "mock_test_assignments"("mock_test_id", "writing_review_status");

-- >>> apps/api/prisma/migrations/20260825143000_add_test_attempts/migration.sql
-- CreateEnum
CREATE TYPE "AttemptStatus" AS ENUM ('in_progress', 'submitted', 'auto_submitted', 'expired');

-- CreateTable
CREATE TABLE "test_attempts" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "paper_id" UUID NOT NULL,
    "mock_test_id" UUID,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "duration_seconds" INTEGER NOT NULL,
    "server_deadline" TIMESTAMP(3) NOT NULL,
    "status" "AttemptStatus" NOT NULL DEFAULT 'in_progress',
    "raw_score" DECIMAL(6,2),
    "max_score" DECIMAL(6,2),
    "band_score" DECIMAL(3,1),
    "submitted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "test_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answers" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "student_answer" JSONB NOT NULL,
    "is_correct" BOOLEAN,
    "marks_awarded" DECIMAL(6,2),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "answers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "test_attempts_student_id_paper_id_status_idx" ON "test_attempts"("student_id", "paper_id", "status");

-- CreateIndex
CREATE INDEX "test_attempts_server_deadline_status_idx" ON "test_attempts"("server_deadline", "status");

-- CreateIndex
CREATE INDEX "test_attempts_mock_test_id_idx" ON "test_attempts"("mock_test_id");

-- One active attempt per student per paper
CREATE UNIQUE INDEX "test_attempts_one_active_per_paper"
ON "test_attempts"("student_id", "paper_id")
WHERE "status" = 'in_progress';

-- CreateIndex
CREATE INDEX "answers_question_id_idx" ON "answers"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "answers_attempt_id_question_id_key" ON "answers"("attempt_id", "question_id");

-- AddForeignKey
ALTER TABLE "test_attempts" ADD CONSTRAINT "test_attempts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_attempts" ADD CONSTRAINT "test_attempts_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "papers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_attempts" ADD CONSTRAINT "test_attempts_mock_test_id_fkey" FOREIGN KEY ("mock_test_id") REFERENCES "mock_tests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "test_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- >>> apps/api/prisma/migrations/20260825160000_add_attempt_essay/migration.sql
-- AlterTable
ALTER TABLE "test_attempts" ADD COLUMN "essay_text" TEXT;
ALTER TABLE "test_attempts" ADD COLUMN "word_count" INTEGER;

-- >>> apps/api/prisma/migrations/20260825163000_combined_writing_paper/migration.sql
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

-- >>> apps/api/prisma/migrations/20260825164500_drop_writing_prompt_paper_unique/migration.sql
-- The original schema used a unique INDEX (not a named constraint) on paper_id alone.
DROP INDEX IF EXISTS "writing_prompts_paper_id_key";

-- >>> apps/api/prisma/migrations/20260825170000_faculty_writing_review/migration.sql
-- CreateEnum
CREATE TYPE "WritingSubmissionStatus" AS ENUM ('pending', 'in_review', 'reviewed');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('writing_reviewed', 'mock_test_assigned', 'general');

-- CreateTable
CREATE TABLE "writing_submissions" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "task_type" "WritingTaskType" NOT NULL,
    "essay_text" TEXT NOT NULL,
    "word_count" INTEGER NOT NULL DEFAULT 0,
    "status" "WritingSubmissionStatus" NOT NULL DEFAULT 'pending',
    "assigned_faculty_id" UUID,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "writing_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "writing_scores" (
    "id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "task_achievement" DECIMAL(3,1) NOT NULL,
    "coherence_cohesion" DECIMAL(3,1) NOT NULL,
    "lexical_resource" DECIMAL(3,1) NOT NULL,
    "grammar_accuracy" DECIMAL(3,1) NOT NULL,
    "band_score" DECIMAL(3,1) NOT NULL,
    "feedback_text" TEXT,
    "reviewed_by" UUID NOT NULL,
    "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "writing_scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link_url" TEXT,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "writing_submissions_attempt_id_task_type_key" ON "writing_submissions"("attempt_id", "task_type");

-- CreateIndex
CREATE INDEX "writing_submissions_status_assigned_faculty_id_idx" ON "writing_submissions"("status", "assigned_faculty_id");

-- CreateIndex
CREATE INDEX "writing_submissions_student_id_status_idx" ON "writing_submissions"("student_id", "status");

-- CreateIndex
CREATE INDEX "writing_submissions_assigned_faculty_id_status_idx" ON "writing_submissions"("assigned_faculty_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "writing_scores_submission_id_key" ON "writing_scores"("submission_id");

-- CreateIndex
CREATE INDEX "writing_scores_reviewed_by_idx" ON "writing_scores"("reviewed_by");

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at");

-- AddForeignKey
ALTER TABLE "writing_submissions" ADD CONSTRAINT "writing_submissions_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "test_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "writing_submissions" ADD CONSTRAINT "writing_submissions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "writing_submissions" ADD CONSTRAINT "writing_submissions_assigned_faculty_id_fkey" FOREIGN KEY ("assigned_faculty_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "writing_scores" ADD CONSTRAINT "writing_scores_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "writing_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "writing_scores" ADD CONSTRAINT "writing_scores_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- >>> apps/api/prisma/migrations/20260825180000_hardening_integrity_audit/migration.sql
-- CreateTable
CREATE TABLE "attempt_integrity_events" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attempt_integrity_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "attempt_integrity_events_attempt_id_created_at_idx" ON "attempt_integrity_events"("attempt_id", "created_at");

-- CreateIndex
CREATE INDEX "attempt_integrity_events_event_type_created_at_idx" ON "attempt_integrity_events"("event_type", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs"("action", "created_at");

-- AddForeignKey
ALTER TABLE "attempt_integrity_events" ADD CONSTRAINT "attempt_integrity_events_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "test_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

