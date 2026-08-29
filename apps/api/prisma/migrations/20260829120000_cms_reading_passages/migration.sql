-- CreateTable
CREATE TABLE "cms_passages" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "html_content" TEXT NOT NULL,
    "blocks" JSONB NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cms_passages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cms_passages_created_at_idx" ON "cms_passages"("created_at");

-- AddForeignKey
ALTER TABLE "cms_passages" ADD CONSTRAINT "cms_passages_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
