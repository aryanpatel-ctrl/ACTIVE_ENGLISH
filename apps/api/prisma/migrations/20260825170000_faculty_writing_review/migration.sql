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
