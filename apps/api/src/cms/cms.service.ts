import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PaperSkill, PaperStatus, Prisma, QuestionSkill, SectionType, WritingTaskType } from '@prisma/client';
import {
  cmsBlocksToQuestions,
  countCmsQuestions,
  findMissingAnswerKeys,
  findOverfullMultiSelect,
  findUnmatchedAnswerKeys,
  type CmsBlock,
  type CmsMappedQuestion,
} from '@ielts/shared';
import { blockAnswers, blockSkeleton, placeholderTokens } from './block-shape';
import { renumberCmsBlocksWithPassage } from '@ielts/shared';
import { sanitizeBlocks, sanitizeHtml } from '../common/sanitize-html';
import { PrismaService } from '../prisma/prisma.service';
import {
  CmsPassageDto,
  CmsPublishPaperDto,
  CmsListeningPartDto,
  CmsPublishListeningPaperDto,
  CmsPublishWritingPaperDto,
  CmsWritingTaskDto,
} from './dto/cms.dto';

function promptHasText(html: string): boolean {
  return String(html ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim().length > 0;
}

/**
 * An authored answer that is not one of the question's options would be stored as the first option.
 * Refuse it and name the questions, like a missing answer.
 */
function assertEveryAnswerMatchesAnOption(
  parts: Array<{ label: string; blocks: CmsBlock[]; startNumber: number; html: string }>,
) {
  const problems = parts
    .map((part) => ({ label: part.label, found: findUnmatchedAnswerKeys(part.blocks, part.startNumber, part.html) }))
    .filter((part) => part.found.length > 0);
  if (!problems.length) return;
  const detail = problems
    .map((part) => `${part.label}: ${part.found.slice(0, 12).map((f) => `Q${f.number} (answer "${f.answer}")`).join(', ')}`)
    .join('; ');
  throw new BadRequestException(`Some answers are not one of the question's options and would be scored against the wrong key. Fix: ${detail}`);
}

/** A multi-select question with more correct letters than the student may pick can never be scored. */
function assertMultiSelectKeysFit(parts: Array<{ label: string; blocks: CmsBlock[]; startNumber: number; html: string }>) {
  const problems = parts
    .map((part) => ({ label: part.label, found: findOverfullMultiSelect(part.blocks, part.startNumber, part.html) }))
    .filter((part) => part.found.length > 0);
  if (!problems.length) return;
  const detail = problems
    .map((part) => `${part.label}: ${part.found.map((f) => `Q${f.number} has ${f.correct} correct letters but students choose ${f.limit}`).join(', ')}`)
    .join('; ');
  throw new BadRequestException(`A choose-N question cannot have more correct letters than N, or no student could score it. Fix: ${detail}`);
}

/** A duplicate publish (a double click) inside this window returns the paper just made. */
const DUPLICATE_PUBLISH_WINDOW_MS = 60_000;

/**
 * Converts one part's authored blocks. A block the converter rejects (an answer that is not among
 * the options, for example) is the author's to fix, so it is a 400 that says which part.
 */
function mapBlocksOrReject(blocks: CmsBlock[], part: number, startNumber: number, label: string) {
  try {
    return cmsBlocksToQuestions(blocks, part, { startNumber });
  } catch (err) {
    if (err instanceof BadRequestException) throw err;
    const issues = (err as { issues?: Array<{ message?: string }> })?.issues;
    const detail = issues?.[0]?.message ?? (err instanceof Error ? err.message : 'invalid question');
    throw new BadRequestException(`${label} has a question that cannot be published: ${detail}`);
  }
}

/** All questions of a paper in two statements instead of two per question. */
async function insertMappedQuestions(
  tx: Prisma.TransactionClient,
  args: {
    paperId: string;
    sourceKey: string;
    skill: QuestionSkill;
    questions: CmsMappedQuestion[];
    sectionByPart: Map<number, string>;
  },
) {
  const rows = args.questions.map((mapped) => {
    const sectionId = args.sectionByPart.get(mapped.part);
    if (!sectionId) throw new BadRequestException('Could not attach questions to a part');
    return { mapped, sectionId, questionId: randomUUID() };
  });
  await tx.question.createMany({
    data: rows.map(({ mapped, questionId }) => ({
      id: questionId,
      skill: args.skill,
      questionType: mapped.questionType,
      payload: mapped.payload as Prisma.InputJsonValue,
      topicTags: [args.sourceKey, `part-${mapped.part}`],
      marks: mapped.marks,
    })),
  });
  await tx.paperQuestion.createMany({
    data: rows.map(({ mapped, sectionId, questionId }) => ({
      paperId: args.paperId,
      questionId,
      orderIndex: mapped.number,
      sectionId,
    })),
  });
}

/** Serialises two identical publishes (a double click) so the second sees the first. */
async function lockPublish(tx: Prisma.TransactionClient, key: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
}

function blankToNull(value?: string | null) {
  const trimmed = String(value ?? '').trim();
  return trimmed ? trimmed : null;
}

/**
 * A paper whose questions have no authored answer cannot be scored: typed blanks
 * end up keyed "_" and choice questions silently take their first option. Refuse
 * to publish it, and say exactly which questions to fix.
 */
function assertEveryQuestionHasAnswer(
  parts: Array<{ label: string; missing: number[] }>,
) {
  const problems = parts.filter((part) => part.missing.length > 0);
  if (!problems.length) return;
  const total = problems.reduce((sum, part) => sum + part.missing.length, 0);
  const detail = problems
    .map((part) => {
      const shown = part.missing.slice(0, 12).map((n) => `Q${n}`).join(', ');
      const more = part.missing.length > 12 ? ` and ${part.missing.length - 12} more` : '';
      return `${part.label}: ${shown}${more}`;
    })
    .join('; ');
  throw new BadRequestException(
    `Cannot publish: ${total} question(s) have no answer key, so they could not be scored. ` +
      `Add the correct answers in the builder first. ${detail}.`,
  );
}

/**
 * An answer correction on a published paper would be accepted and then do nothing: the paper is
 * graded from the questions stored when it was published. Better to say so than to look saved.
 */
const ANSWERS_IN_USE_MESSAGE = (what: string) =>
  `This ${what} is used by a published paper, which is marked from the answers stored when it was published, so changing an answer here would not change how it is marked. Archive the paper and publish a new one from the corrected ${what}.`;

/**
 * Blocks as the builder would save them (the same normalising and numbering from 1), without the
 * block ids. A block saved long ago, or by a script, may be shaped differently from what the builder
 * writes back, and that alone must not look like a change of questions.
 */
function canonicalContent(blocks: unknown, html: string | null | undefined) {
  try {
    const out = renumberCmsBlocksWithPassage((Array.isArray(blocks) ? blocks : []) as CmsBlock[], html ?? '', 1);
    return {
      blocks: out.blocks.map((block) => ({ type: block.type, config: block.config })),
      html: out.passageHtml,
    };
  } catch {
    return { blocks: blocks ?? [], html: html ?? '' };
  }
}

const IN_USE_MESSAGE = (what: string) =>
  `This ${what} is used by a published paper that students may be sitting. Wording can be corrected, but questions cannot be added, removed, reordered or retyped${what === 'listening part' ? ', and the audio cannot be replaced' : ''}. Archive the paper first, or make a new ${what}.`;

@Injectable()
export class CmsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * A summary per passage: title, dates, how many questions and blocks it has, how many papers use
   * it. The text and blocks (megabytes across the library) are fetched with getPassage when one is
   * opened. The counts are worked out here so the screens need nothing more.
   */
  async listPassages() {
    const rows = await this.prisma.cmsPassage.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        blocks: true,
        _count: { select: { sections: true } },
      },
    });
    return rows.map(({ blocks, ...rest }) => {
      const list = (Array.isArray(blocks) ? blocks : []) as CmsBlock[];
      return { ...rest, questionCount: countCmsQuestions(list), blockCount: list.length };
    });
  }

  async getPassage(id: string) {
    const passage = await this.prisma.cmsPassage.findUnique({ where: { id } });
    if (!passage) {
      throw new NotFoundException('Passage not found');
    }
    return passage;
  }

  createPassage(dto: CmsPassageDto, actorId: string) {
    return this.prisma.cmsPassage.create({
      data: {
        title: dto.title.trim(),
        htmlContent: sanitizeHtml(dto.htmlContent),
        blocks: sanitizeBlocks(dto.blocks) as Prisma.InputJsonValue,
        createdBy: actorId,
      },
    });
  }

  /** True when a published paper is built from this passage or listening part. */
  private async usedByPublishedPaper(where: { cmsPassageId: string } | { cmsListeningPartId: string }) {
    const section = await this.prisma.section.findFirst({
      where: { ...where, paper: { status: 'published' } },
      select: { id: true },
    });
    return section != null;
  }

  async updatePassage(id: string, dto: CmsPassageDto) {
    const existing = await this.getPassage(id);
    // Students may be sitting a published paper built from this passage: its words can be corrected,
    // but not its questions (see block-shape.ts).
    const before = canonicalContent(existing.blocks, existing.htmlContent);
    const after = canonicalContent(dto.blocks, dto.htmlContent);
    const structureChanged =
      blockSkeleton(before.blocks) !== blockSkeleton(after.blocks) ||
      placeholderTokens(before.html) !== placeholderTokens(after.html);
    const answersChanged = blockAnswers(before.blocks) !== blockAnswers(after.blocks);
    if ((structureChanged || answersChanged) && (await this.usedByPublishedPaper({ cmsPassageId: id }))) {
      throw new BadRequestException(structureChanged ? IN_USE_MESSAGE('passage') : ANSWERS_IN_USE_MESSAGE('passage'));
    }
    return this.prisma.cmsPassage.update({
      where: { id },
      data: {
        title: dto.title.trim(),
        htmlContent: sanitizeHtml(dto.htmlContent),
        blocks: sanitizeBlocks(dto.blocks) as Prisma.InputJsonValue,
      },
    });
  }

  async deletePassage(id: string) {
    await this.getPassage(id);
    if (await this.usedByPublishedPaper({ cmsPassageId: id })) {
      throw new BadRequestException('This passage is used by a published paper, so it cannot be deleted. Archive the paper first.');
    }
    await this.prisma.cmsPassage.delete({ where: { id } });
    return { success: true };
  }

  async publishPaper(dto: CmsPublishPaperDto, actorId: string) {
    const uniqueIds = [...new Set(dto.passageIds)];
    if (uniqueIds.length !== dto.passageIds.length) {
      throw new BadRequestException('Each passage can only be selected once');
    }

    const passages = await this.prisma.cmsPassage.findMany({
      where: { id: { in: dto.passageIds } },
    });
    const byId = new Map(passages.map((row) => [row.id, row]));
    const ordered = dto.passageIds.map((id) => {
      const passage = byId.get(id);
      if (!passage) {
        throw new NotFoundException(`Passage ${id} not found`);
      }
      return passage;
    });

    let startNumber = 1;
    const missingKeys: Array<{ label: string; missing: number[] }> = [];
    const startNumbers: number[] = [];
    const mappedParts = ordered.map((passage, index) => {
      startNumbers.push(startNumber);
      const blocks = (Array.isArray(passage.blocks) ? passage.blocks : []) as CmsBlock[];
      const questions = mapBlocksOrReject(blocks, index + 1, startNumber, `Passage ${index + 1} (${passage.title})`);
      missingKeys.push({
        label: `Passage ${index + 1} (${passage.title})`,
        missing: findMissingAnswerKeys(blocks, startNumber, passage.htmlContent ?? ''),
      });
      startNumber += questions.reduce((sum, q) => sum + q.numbers.length, 0);
      return { passage, blocks, questions };
    });
    assertEveryQuestionHasAnswer(missingKeys);
    assertEveryAnswerMatchesAnOption(startNumbers.map((startNumber, i) => ({ label: `Passage ${i + 1} (${ordered[i].title})`, blocks: mappedParts[i].blocks, startNumber, html: ordered[i].htmlContent ?? '' })));
    assertMultiSelectKeysFit(startNumbers.map((startNumber, i) => ({ label: `Passage ${i + 1} (${ordered[i].title})`, blocks: mappedParts[i].blocks, startNumber, html: ordered[i].htmlContent ?? '' })));

    const totalQuestions = mappedParts.reduce(
      (sum, part) => sum + part.questions.reduce((inner, q) => inner + q.numbers.length, 0),
      0,
    );
    const listed = mappedParts.reduce(
      (sum, part) => sum + countCmsQuestions(part.blocks),
      0,
    );

    if (totalQuestions < 39 || totalQuestions > 40) {
      throw new BadRequestException(
        `A reading paper must have 39 or 40 questions. Selected passages currently map to ${totalQuestions} (authoring count ${listed}).`,
      );
    }

    const sourceKey = `cms-reading-${randomUUID()}`;

    const title = dto.title.trim();
    const paper = await this.prisma.$transaction(async (tx) => {
      await lockPublish(tx, `reading|${actorId}|${title}|${dto.passageIds.join(',')}`);
      const recent = await tx.paper.findMany({
        where: {
          createdBy: actorId,
          skill: PaperSkill.reading,
          title,
          status: PaperStatus.published,
          createdAt: { gt: new Date(Date.now() - DUPLICATE_PUBLISH_WINDOW_MS) },
        },
        include: { sections: { orderBy: { orderIndex: 'asc' } } },
      });
      const duplicate = recent.find(
        (row) => row.sections.map((sec) => sec.cmsPassageId).join(',') === dto.passageIds.join(','),
      );
      if (duplicate) return duplicate;

      const created = await tx.paper.create({
        data: {
          sourceKey,
          skill: PaperSkill.reading,
          title,
          source: dto.source?.trim() || null,
          sourceVolume: dto.sourceVolume ?? null,
          status: PaperStatus.published,
          version: 1,
          createdBy: actorId,
          sections: {
            create: mappedParts.map((part, index) => ({
              sectionType: SectionType.reading_passage,
              orderIndex: index + 1,
              title: part.passage.title,
              passageText: part.passage.htmlContent,
              cmsPassageId: part.passage.id,
            })),
          },
        },
        include: { sections: true },
      });

      const sectionByPart = new Map(
        created.sections.map((section) => [section.orderIndex, section.id] as const),
      );

      await insertMappedQuestions(tx, {
        paperId: created.id,
        sourceKey,
        skill: QuestionSkill.reading,
        questions: mappedParts.flatMap((part) => part.questions),
        sectionByPart,
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'cms.paper_publish',
          target: created.id,
          metadata: {
            title: created.title,
            passageIds: dto.passageIds,
            questionCount: totalQuestions,
          },
        },
      });

      return created;
    }, { timeout: 30000 });

    return {
      success: true,
      paperId: paper.id,
      title: paper.title,
      questionCount: totalQuestions,
    };
  }

  listWritingTasks(taskType?: string) {
    const type =
      taskType === 'task1' || taskType === 'task2' ? taskType : undefined;
    return this.prisma.cmsWritingTask.findMany({
      where: type ? { taskType: type } : undefined,
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { writingPrompts: true } } }
    });
  }

  async getWritingTask(id: string) {
    const task = await this.prisma.cmsWritingTask.findUnique({ where: { id } });
    if (!task) {
      throw new NotFoundException('Writing task not found');
    }
    return task;
  }

  private normalizedWritingTask(dto: CmsWritingTaskDto) {
    const taskType =
      dto.taskType === 'task2' ? WritingTaskType.task2 : WritingTaskType.task1;
    if (!promptHasText(dto.promptHtml)) {
      throw new BadRequestException('Enter the task prompt');
    }
    const chartImageUrl = blankToNull(dto.chartImageUrl);
    if (taskType === WritingTaskType.task1 && !chartImageUrl) {
      throw new BadRequestException('Task 1 needs a chart or diagram image URL');
    }
    if (taskType === WritingTaskType.task1 && !dto.visualType) {
      throw new BadRequestException('Choose a Task 1 visual type');
    }
    if (taskType === WritingTaskType.task2 && !dto.essayType) {
      throw new BadRequestException('Choose a Task 2 essay type');
    }
    return {
      title: dto.title.trim(),
      taskType,
      visualType: taskType === WritingTaskType.task1 ? dto.visualType ?? null : null,
      essayType: taskType === WritingTaskType.task2 ? dto.essayType ?? null : null,
      promptHtml: sanitizeHtml(dto.promptHtml),
      chartImageUrl: taskType === WritingTaskType.task1 ? chartImageUrl : null,
      minWordCount: dto.minWordCount ?? (taskType === WritingTaskType.task2 ? 250 : 150),
    };
  }

  createWritingTask(dto: CmsWritingTaskDto, actorId: string) {
    const data = this.normalizedWritingTask(dto);
    return this.prisma.cmsWritingTask.create({
      data: { ...data, createdBy: actorId },
    });
  }

  async updateWritingTask(id: string, dto: CmsWritingTaskDto) {
    await this.getWritingTask(id);
    return this.prisma.cmsWritingTask.update({
      where: { id },
      data: this.normalizedWritingTask(dto),
    });
  }

  async deleteWritingTask(id: string) {
    await this.getWritingTask(id);
    await this.prisma.cmsWritingTask.delete({ where: { id } });
    return { success: true };
  }

  async publishWritingPaper(dto: CmsPublishWritingPaperDto, actorId: string) {
    if (dto.task1Id === dto.task2Id) {
      throw new BadRequestException('Select two different tasks');
    }

    const [task1, task2] = await Promise.all([
      this.getWritingTask(dto.task1Id),
      this.getWritingTask(dto.task2Id),
    ]);

    if (task1.taskType !== WritingTaskType.task1) {
      throw new BadRequestException('Part 1 must be a Task 1 visual prompt');
    }
    if (task2.taskType !== WritingTaskType.task2) {
      throw new BadRequestException('Part 2 must be a Task 2 essay prompt');
    }
    if (!task1.chartImageUrl) {
      throw new BadRequestException('Task 1 is missing a chart or diagram');
    }
    if (!promptHasText(task1.promptHtml) || !promptHasText(task2.promptHtml)) {
      throw new BadRequestException('Both tasks need a prompt');
    }

    const sourceKey = `cms-writing-${randomUUID()}`;

    const paper = await this.prisma.$transaction(async (tx) => {
      const created = await tx.paper.create({
        data: {
          sourceKey,
          skill: PaperSkill.writing,
          title: dto.title.trim(),
          status: PaperStatus.published,
          version: 1,
          createdBy: actorId,
          writingPrompts: {
            create: [
              {
                taskType: WritingTaskType.task1,
                promptText: task1.promptHtml,
                chartImageUrl: task1.chartImageUrl,
                minWordCount: task1.minWordCount || 150,
                cmsWritingTaskId: task1.id,
              },
              {
                taskType: WritingTaskType.task2,
                promptText: task2.promptHtml,
                chartImageUrl: null,
                minWordCount: task2.minWordCount || 250,
                cmsWritingTaskId: task2.id,
              },
            ],
          },
        },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'cms.writing_paper_publish',
          target: created.id,
          metadata: {
            title: created.title,
            task1Id: task1.id,
            task2Id: task2.id,
          },
        },
      });

      return created;
    });

    return {
      success: true,
      paperId: paper.id,
      title: paper.title,
    };
  }


  /** A summary per part (see listPassages); the blocks come with getListeningPart. */
  async listListeningParts() {
    const rows = await this.prisma.cmsListeningPart.findMany({
      orderBy: { createdAt: 'desc' },
      select: { id: true, title: true, audioUrl: true, createdAt: true, updatedAt: true, blocks: true },
    });
    return rows.map(({ blocks, ...rest }) => {
      const list = (Array.isArray(blocks) ? blocks : []) as CmsBlock[];
      return { ...rest, questionCount: countCmsQuestions(list), blockCount: list.length };
    });
  }

  async getListeningPart(id: string) {
    const part = await this.prisma.cmsListeningPart.findUnique({ where: { id } });
    if (!part) throw new NotFoundException('Listening part not found');
    return part;
  }

  createListeningPart(dto: CmsListeningPartDto, actorId: string) {
    return this.prisma.cmsListeningPart.create({
      data: {
        title: dto.title.trim(),
        audioUrl: dto.audioUrl ?? '',
        blocks: sanitizeBlocks(dto.blocks) as Prisma.InputJsonValue,
        createdBy: actorId,
      },
    });
  }

  async updateListeningPart(id: string, dto: CmsListeningPartDto) {
    const existing = await this.getListeningPart(id);
    // As for passages; and the recording itself must not be swapped under a sitting.
    const before = canonicalContent(existing.blocks, '');
    const after = canonicalContent(dto.blocks, '');
    const structureChanged =
      blockSkeleton(before.blocks) !== blockSkeleton(after.blocks) || (dto.audioUrl ?? '') !== (existing.audioUrl ?? '');
    const answersChanged = blockAnswers(before.blocks) !== blockAnswers(after.blocks);
    if ((structureChanged || answersChanged) && (await this.usedByPublishedPaper({ cmsListeningPartId: id }))) {
      throw new BadRequestException(structureChanged ? IN_USE_MESSAGE('listening part') : ANSWERS_IN_USE_MESSAGE('listening part'));
    }
    return this.prisma.cmsListeningPart.update({
      where: { id },
      data: {
        title: dto.title.trim(),
        audioUrl: dto.audioUrl ?? '',
        blocks: sanitizeBlocks(dto.blocks) as Prisma.InputJsonValue,
      },
    });
  }

  async deleteListeningPart(id: string) {
    await this.getListeningPart(id);
    if (await this.usedByPublishedPaper({ cmsListeningPartId: id })) {
      throw new BadRequestException('This listening part is used by a published paper, so it cannot be deleted. Archive the paper first.');
    }
    return this.prisma.cmsListeningPart.delete({ where: { id } });
  }

async publishListeningPaper(dto: CmsPublishListeningPaperDto, actorId: string) {
    const uniqueIds = Array.from(new Set(dto.partIds));
    if (uniqueIds.length !== dto.partIds.length) {
      throw new BadRequestException('Each part can only be selected once');
    }

    const parts = await this.prisma.cmsListeningPart.findMany({
      where: { id: { in: dto.partIds } },
    });
    const byId = new Map(parts.map((row) => [row.id, row]));
    const ordered = dto.partIds.map((id) => {
      const part = byId.get(id);
      if (!part) {
        throw new NotFoundException(`Listening part ${id} not found`);
      }
      return part;
    });

    let startNumber = 1;
    const missingKeys: Array<{ label: string; missing: number[] }> = [];
    const startNumbers: number[] = [];
    const mappedParts = ordered.map((part, index) => {
      startNumbers.push(startNumber);
      const blocks = (Array.isArray(part.blocks) ? part.blocks : []) as CmsBlock[];
      const questions = mapBlocksOrReject(blocks, index + 1, startNumber, `Part ${index + 1} (${part.title})`);
      missingKeys.push({
        label: `Part ${index + 1} (${part.title})`,
        missing: findMissingAnswerKeys(blocks, startNumber, ''),
      });
      startNumber += questions.reduce((sum, q) => sum + q.numbers.length, 0);
      return { part, blocks, questions };
    });
    assertEveryQuestionHasAnswer(missingKeys);
    assertEveryAnswerMatchesAnOption(startNumbers.map((startNumber, i) => ({ label: `Part ${i + 1} (${ordered[i].title})`, blocks: mappedParts[i].blocks, startNumber, html: '' })));
    assertMultiSelectKeysFit(startNumbers.map((startNumber, i) => ({ label: `Part ${i + 1} (${ordered[i].title})`, blocks: mappedParts[i].blocks, startNumber, html: '' })));

    const totalQuestions = mappedParts.reduce(
      (sum, p) => sum + p.questions.reduce((inner, q) => inner + q.numbers.length, 0),
      0,
    );

    if (totalQuestions !== 40) {
      throw new BadRequestException(
        `A listening paper must have exactly 40 questions. Selected parts map to ${totalQuestions}.`,
      );
    }

    const sourceKey = `cms-listening-${randomUUID()}`;

    const title = dto.title.trim();
    const paper = await this.prisma.$transaction(async (tx) => {
      await lockPublish(tx, `listening|${actorId}|${title}|${dto.partIds.join(',')}`);
      const recent = await tx.paper.findMany({
        where: {
          createdBy: actorId,
          skill: PaperSkill.listening,
          title,
          status: PaperStatus.published,
          createdAt: { gt: new Date(Date.now() - DUPLICATE_PUBLISH_WINDOW_MS) },
        },
        include: { sections: { orderBy: { orderIndex: 'asc' } } },
      });
      const duplicate = recent.find(
        (row) => row.sections.map((sec) => sec.cmsListeningPartId).join(',') === dto.partIds.join(','),
      );
      if (duplicate) return duplicate;

      const created = await tx.paper.create({
        data: {
          sourceKey,
          skill: PaperSkill.listening,
          title,
          status: PaperStatus.published,
          version: 1,
          createdBy: actorId,
          sections: {
            create: mappedParts.map((p, index) => ({
              sectionType: SectionType.listening_audio,
              orderIndex: index + 1,
              title: p.part.title,
              audioUrl: p.part.audioUrl,
              cmsListeningPartId: p.part.id,
            })),
          },
        },
        include: { sections: true },
      });

      const sectionByPart = new Map(
        created.sections.map((section) => [section.orderIndex, section.id] as const),
      );

      await insertMappedQuestions(tx, {
        paperId: created.id,
        sourceKey,
        skill: QuestionSkill.listening,
        questions: mappedParts.flatMap((part) => part.questions),
        sectionByPart,
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'cms.listening_publish',
          target: created.id,
          metadata: {
            title: created.title,
            partIds: dto.partIds,
          },
        },
      });

      return created;
    }, { timeout: 30000 });

    return {
      success: true,
      paperId: paper.id,
      title: paper.title,
      questionCount: totalQuestions,
    };
  }
}
