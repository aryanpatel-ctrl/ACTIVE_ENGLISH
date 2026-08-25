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
