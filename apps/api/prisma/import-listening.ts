import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { PrismaClient, PaperStatus, PaperSkill, QuestionSkill, SectionType } from '@prisma/client';
import { finalizePtpPaper, type PtpPaper } from '@ielts/shared';

const prisma = new PrismaClient();

async function attachQuestions(
  paperId: string,
  sourceKey: string,
  mapped: ReturnType<typeof finalizePtpPaper>['mapped'],
  sectionByPart: Map<number, string>,
) {
  for (const q of mapped.questions) {
    const sectionId = sectionByPart.get(q.part);
    if (!sectionId) {
      throw new Error(`${sourceKey}: no section for part ${q.part}`);
    }

    const question = await prisma.question.create({
      data: {
        skill: QuestionSkill.listening,
        questionType: q.questionType,
        payload: q.payload,
        topicTags: [sourceKey, `part-${q.part}`],
        marks: q.marks ?? q.numbers?.length ?? 1,
      },
    });

    await prisma.paperQuestion.create({
      data: {
        paperId,
        questionId: question.id,
        orderIndex: q.number,
        sectionId,
      },
    });
  }
}

async function importOne(filePath: string) {
  const raw = JSON.parse(await readFile(filePath, 'utf8')) as PtpPaper;
  const { mapped, issues } = finalizePtpPaper(raw, {
    strict: true,
    cambridge: false,
    expectQuestionCount: 40,
  });
  const warns = issues.filter((i) => i.level === 'warn');
  if (warns.length) {
    console.warn(
      `  ⚠ ${path.basename(filePath)}: ${warns.length} warning(s)`,
      warns.slice(0, 5).map((w) => w.message),
    );
  }

  const existing = await prisma.paper.findUnique({
    where: { sourceKey: mapped.sourceKey },
    include: { paperQuestions: true, sections: true },
  });

  if (existing) {
    const attemptCount = await prisma.testAttempt.count({
      where: { paperId: existing.id },
    });

    if (attemptCount > 0) {
      const sectionByPart = new Map<number, string>();

      for (const section of mapped.sections) {
        const current = existing.sections.find((s) => s.orderIndex === section.orderIndex);
        if (current) {
          await prisma.section.update({
            where: { id: current.id },
            data: {
              title: section.title,
              audioUrl: section.audioUrl,
              transcriptText: section.transcriptText,
              durationSeconds: section.durationSeconds ?? null,
            },
          });
          sectionByPart.set(section.orderIndex, current.id);
          continue;
        }

        const created = await prisma.section.create({
          data: {
            paperId: existing.id,
            sectionType: SectionType.listening_audio,
            orderIndex: section.orderIndex,
            title: section.title,
            audioUrl: section.audioUrl,
            transcriptText: section.transcriptText,
            durationSeconds: section.durationSeconds ?? null,
          },
        });
        sectionByPart.set(section.orderIndex, created.id);
      }

      await prisma.paper.update({
        where: { id: existing.id },
        data: { title: mapped.title },
      });

      if (existing.paperQuestions.length === 0) {
        await attachQuestions(existing.id, mapped.sourceKey, mapped, sectionByPart);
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
        paperId: existing.id,
        mode:
          existing.paperQuestions.length === 0 || existing.sections.length === 0
            ? ('repaired' as const)
            : ('updated-audio' as const),
      };
    }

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
      skill: PaperSkill.listening,
      title: mapped.title,
      status: PaperStatus.published,
      version: 1,
      sections: {
        create: mapped.sections.map((s) => ({
          sectionType: SectionType.listening_audio,
          orderIndex: s.orderIndex,
          title: s.title,
          audioUrl: s.audioUrl,
          transcriptText: s.transcriptText,
          durationSeconds: s.durationSeconds ?? null,
        })),
      },
    },
    include: { sections: true },
  });

  const sectionByPart = new Map(
    paper.sections.map((s) => [s.orderIndex, s.id] as const),
  );

  await attachQuestions(paper.id, mapped.sourceKey, mapped, sectionByPart);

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
    mode: 'created' as const,
  };
}

async function main() {
  const dir = path.resolve(__dirname, '../../../content/listening');
  const files = (await readdir(dir))
    .filter((f) => /^demo-l-\d+\.json$/i.test(f))
    .sort();

  if (!files.length) {
    throw new Error(`No demo-l-*.json files in ${dir}`);
  }

  console.log(`Importing ${files.length} listening papers from ${dir}`);

  for (const file of files) {
    const result = await importOne(path.join(dir, file));
    console.log(
      `✓ ${file} → ${result.sourceKey} (${result.answerSlots} answer slots / ${result.questions} bank items, ${result.sections} parts, ${result.mode}) id=${result.paperId}`,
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
