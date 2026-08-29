-- CreateTable
CREATE TABLE "cms_writing_tasks" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "task_type" "WritingTaskType" NOT NULL,
    "visual_type" TEXT,
    "essay_type" TEXT,
    "prompt_html" TEXT NOT NULL,
    "chart_image_url" TEXT,
    "min_word_count" INTEGER NOT NULL,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cms_writing_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "cms_writing_tasks_task_type_idx" ON "cms_writing_tasks"("task_type");

-- CreateIndex
CREATE INDEX "cms_writing_tasks_created_at_idx" ON "cms_writing_tasks"("created_at");

-- AddForeignKey
ALTER TABLE "cms_writing_tasks" ADD CONSTRAINT "cms_writing_tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
