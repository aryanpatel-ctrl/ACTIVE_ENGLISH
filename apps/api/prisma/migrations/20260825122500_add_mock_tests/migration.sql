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
