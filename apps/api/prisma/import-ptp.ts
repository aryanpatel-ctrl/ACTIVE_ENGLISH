import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient, PaperStatus, PaperSkill, QuestionSkill, SectionType } from '@prisma/client';
import { finalizePtpPaper, type PtpPaper } from '@ielts/shared';

const prisma = new PrismaClient();

async function importOne(filePath: string) {
  const raw = JSON.parse(await readFile(filePath, 'utf8')) as PtpPaper;
  let mapped;
  let issues;
  try {
    ({ mapped, issues } = finalizePtpPaper(raw, {
      strict: true,
      cambridge: true,
      expectQuestionCount: 40,
    }));
  } catch (err) {
    throw new Error(
      `REFUSED import (Cambridge format lock): ${path.basename(filePath)}\n` +
        (err instanceof Error ? err.message : String(err)),
    );
  }
  const warns = issues.filter((i) => i.level === 'warn');
  if (warns.length) {
    console.warn(
      `  ⚠ ${path.basename(filePath)}: ${warns.length} warning(s)`,
      warns.slice(0, 5).map((w) => w.message),
    );
  }

  const existing = await prisma.paper.findUnique({
    where: { sourceKey: mapped.sourceKey },
    include: { paperQuestions: true },
  });

  if (existing) {
    const questionIds = existing.paperQuestions.map((pq) => pq.questionId);
    await prisma.paperQuestion.deleteMany({ where: { paperId: existing.id } });
    await prisma.section.deleteMany({ where: { paperId: existing.id } });
    if (questionIds.length) {
      await prisma.question.deleteMany({ where: { id: { in: questionIds } } });
    }
    await prisma.paper.delete({ where: { id: existing.id } });
  }

  const paper = await prisma.paper.create({
    data: {
      sourceKey: mapped.sourceKey,
      skill: PaperSkill.reading,
      title: mapped.title,
      status: PaperStatus.published,
      version: 1,
      sections: {
        create: mapped.sections.map((s) => ({
          sectionType: SectionType.reading_passage,
          orderIndex: s.orderIndex,
          title: s.title,
          passageText: s.passageText,
        })),
      },
    },
    include: { sections: true },
  });

  const sectionByPart = new Map(
    paper.sections.map((s) => [s.orderIndex, s.id] as const),
  );

  for (const q of mapped.questions) {
    const sectionId = sectionByPart.get(q.part);
    if (!sectionId) {
      throw new Error(`${mapped.sourceKey}: no section for part ${q.part}`);
    }

    const question = await prisma.question.create({
      data: {
        skill: QuestionSkill.reading,
        questionType: q.questionType,
        payload: q.payload,
        topicTags: [mapped.sourceKey, `part-${q.part}`],
        marks: q.marks ?? q.numbers?.length ?? 1,
      },
    });

    await prisma.paperQuestion.create({
      data: {
        paperId: paper.id,
        questionId: question.id,
        orderIndex: q.number,
        sectionId,
      },
    });
  }

  const answerSlots = mapped.questions.reduce(
    (sum, q) => sum + (q.numbers?.length ?? 1),
    0,
  );

  return {
    sourceKey: mapped.sourceKey,
    title: mapped.title,
    questions: mapped.questions.length,
    answerSlots,
    sections: mapped.sections.length,
    paperId: paper.id,
  };
}

async function main() {
  const dir = path.resolve(__dirname, '../../../content/reading');
  const files = (await readdir(dir))
    .filter((f) => /^(ptp-\d+|cam-c\d+-t\d+)\.json$/i.test(f))
    .sort();

  if (!files.length) {
    throw new Error(`No ptp-*.json / cam-*.json files in ${dir}`);
  }

  console.log(`Importing ${files.length} reading papers from ${dir}`);

  for (const file of files) {
    const result = await importOne(path.join(dir, file));
    console.log(
      `✓ ${file} → ${result.sourceKey} (${result.answerSlots} answer slots / ${result.questions} bank items, ${result.sections} passages) id=${result.paperId}`,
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
