import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import {
  PrismaClient,
  PaperStatus,
  PaperSkill,
  WritingTaskType,
} from '@prisma/client';

loadEnv({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

type WritingTaskContent = {
  task_type: 'task1' | 'task2';
  min_word_count?: number;
  suggested_minutes?: number;
  chart_image_url?: string | null;
  prompt_text: string;
};

type WritingContent = {
  schema_version?: number;
  id: string;
  title: string;
  skill: 'writing' | 'writing_task1' | 'writing_task2';
  duration_minutes?: number;
  tasks: WritingTaskContent[];
};

async function upsertPrompt(
  paperId: string,
  task: WritingTaskContent,
) {
  const taskType =
    task.task_type === 'task2' ? WritingTaskType.task2 : WritingTaskType.task1;
  const minWordCount =
    task.min_word_count ?? (taskType === WritingTaskType.task1 ? 150 : 250);

  await prisma.writingPrompt.upsert({
    where: {
      paperId_taskType: { paperId, taskType },
    },
    create: {
      paperId,
      taskType,
      promptText: task.prompt_text,
      chartImageUrl: task.chart_image_url ?? null,
      minWordCount,
    },
    update: {
      promptText: task.prompt_text,
      chartImageUrl: task.chart_image_url ?? null,
      minWordCount,
    },
  });
}

async function importOne(filePath: string) {
  const raw = JSON.parse(await readFile(filePath, 'utf8')) as WritingContent;
  if (!raw.id || !raw.title || !raw.tasks?.length) {
    throw new Error(`${path.basename(filePath)}: missing id, title, or tasks`);
  }

  const skill =
    raw.skill === 'writing'
      ? PaperSkill.writing
      : raw.skill === 'writing_task2'
        ? PaperSkill.writing_task2
        : PaperSkill.writing_task1;

  const existing = await prisma.paper.findUnique({
    where: { sourceKey: raw.id },
    include: { writingPrompts: true },
  });

  let paperId: string;

  if (existing) {
    await prisma.paper.update({
      where: { id: existing.id },
      data: { title: raw.title, skill, status: PaperStatus.published },
    });
    paperId = existing.id;
  } else {
    const paper = await prisma.paper.create({
      data: {
        sourceKey: raw.id,
        skill,
        title: raw.title,
        status: PaperStatus.published,
        version: 1,
      },
    });
    paperId = paper.id;
  }

  for (const task of raw.tasks) {
    await upsertPrompt(paperId, task);
  }

  // Remove prompts no longer in the file (e.g. legacy split imports).
  const keep = new Set(
    raw.tasks.map((task) =>
      task.task_type === 'task2' ? WritingTaskType.task2 : WritingTaskType.task1,
    ),
  );
  const stale = (existing?.writingPrompts ?? []).filter(
    (prompt) => !keep.has(prompt.taskType),
  );
  if (stale.length) {
    await prisma.writingPrompt.deleteMany({
      where: { id: { in: stale.map((prompt) => prompt.id) } },
    });
  }

  return {
    sourceKey: raw.id,
    title: raw.title,
    skill,
    paperId,
    tasks: raw.tasks.length,
  };
}

async function main() {
  const dir = path.resolve(__dirname, '../../../content/writing');
  const files = (await readdir(dir))
    .filter((f) => /^c21-.*\.json$/i.test(f) || /^demo-w-.*\.json$/i.test(f))
    .sort();

  if (!files.length) {
    throw new Error(`No writing JSON files in ${dir}`);
  }

  console.log(`Importing ${files.length} writing papers from ${dir}`);
  for (const file of files) {
    const result = await importOne(path.join(dir, file));
    console.log(
      `✓ ${file} → ${result.sourceKey} (${result.skill}, ${result.tasks} tasks) id=${result.paperId}`,
    );
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
