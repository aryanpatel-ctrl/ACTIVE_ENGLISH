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
