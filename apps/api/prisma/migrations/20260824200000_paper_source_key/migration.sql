-- AlterTable
ALTER TABLE "papers" ADD COLUMN "source_key" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "papers_source_key_key" ON "papers"("source_key");
