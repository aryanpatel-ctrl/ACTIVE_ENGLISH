-- CreateTable: cms_listening_parts
CREATE TABLE "cms_listening_parts" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "audio_url" TEXT,
    "blocks" JSONB NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cms_listening_parts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cms_listening_parts_created_at_idx" ON "cms_listening_parts"("created_at");

-- AddForeignKey: cms_listening_parts → users
ALTER TABLE "cms_listening_parts" ADD CONSTRAINT "cms_listening_parts_created_by_fkey"
  FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: sections – add CMS link columns
ALTER TABLE "sections"
  ADD COLUMN IF NOT EXISTS "cms_writing_task_id" UUID,
  ADD COLUMN IF NOT EXISTS "cmsPassageId" UUID,
  ADD COLUMN IF NOT EXISTS "cmsListeningPartId" UUID;

-- AddForeignKey: sections → cms_writing_tasks
ALTER TABLE "sections" ADD CONSTRAINT "sections_cms_writing_task_id_fkey"
  FOREIGN KEY ("cms_writing_task_id") REFERENCES "cms_writing_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey: sections → cms_passages (via cmsPassageId)
ALTER TABLE "sections" ADD CONSTRAINT "sections_cmsPassageId_fkey"
  FOREIGN KEY ("cmsPassageId") REFERENCES "cms_passages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey: sections → cms_listening_parts
ALTER TABLE "sections" ADD CONSTRAINT "sections_cmsListeningPartId_fkey"
  FOREIGN KEY ("cmsListeningPartId") REFERENCES "cms_listening_parts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable: writing_prompts – add CMS link columns
ALTER TABLE "writing_prompts"
  ADD COLUMN IF NOT EXISTS "cms_writing_task_id" UUID,
  ADD COLUMN IF NOT EXISTS "cmsPassageId" UUID,
  ADD COLUMN IF NOT EXISTS "cmsListeningPartId" UUID;

-- AddForeignKey: writing_prompts → cms_writing_tasks
ALTER TABLE "writing_prompts" ADD CONSTRAINT "writing_prompts_cms_writing_task_id_fkey"
  FOREIGN KEY ("cms_writing_task_id") REFERENCES "cms_writing_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey: writing_prompts → cms_passages (via cmsPassageId)
ALTER TABLE "writing_prompts" ADD CONSTRAINT "writing_prompts_cmsPassageId_fkey"
  FOREIGN KEY ("cmsPassageId") REFERENCES "cms_passages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey: writing_prompts → cms_listening_parts
ALTER TABLE "writing_prompts" ADD CONSTRAINT "writing_prompts_cmsListeningPartId_fkey"
  FOREIGN KEY ("cmsListeningPartId") REFERENCES "cms_listening_parts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
