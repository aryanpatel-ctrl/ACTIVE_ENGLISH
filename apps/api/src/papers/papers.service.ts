import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaperSkill, PaperStatus, Prisma } from '@prisma/client';
import { cmsBlocksToQuestions, findOverfullMultiSelect, type CmsBlock } from '@ielts/shared';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePaperDto } from './dto/create-paper.dto';
import { UpdatePaperDto } from './dto/update-paper.dto';
import { ListPapersQueryDto } from './dto/list-papers-query.dto';

/**
 * The parts of a question payload that decide what can be answered and how it is marked: the ids of
 * its options, blanks, categories and bank items, the answer keys, and the answer slots. Wording is
 * left out so that a corrected typo does not count as a change.
 */
function payloadFingerprint(payload: unknown): string {
  const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, any>;
  const ids = (list: unknown) => (Array.isArray(list) ? list.map((item) => String(item?.id ?? item)) : null);
  return JSON.stringify([
    p.primitive ?? null,
    ids(p.options),
    ids(p.categories),
    ids(p.bank),
    Array.isArray(p.blanks)
      ? p.blanks.map((blank: any) => [String(blank?.id), blank?.correct_answers ?? blank?.correct_answer ?? null])
      : null,
    Array.isArray(p.items) ? p.items.map((item: any) => [String(item?.id), item?.correct_category_id ?? null]) : null,
    p.correct_answer ?? null,
    p.correct_answers ?? null,
    p.answer_slots ?? null,
    p.required_selections ?? null,
  ]);
}

@Injectable()
export class PapersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListPapersQueryDto) {
    const search = query.search?.trim();
    const baseWhere: Prisma.PaperWhereInput = {
      skill: query.skill as PaperSkill | undefined,
      OR: search
        ? [
            { title: { contains: search, mode: 'insensitive' } },
            { sourceKey: { contains: search, mode: 'insensitive' } },
          ]
        : undefined,
    };
    const where: Prisma.PaperWhereInput = {
      ...baseWhere,
      status: query.status as PaperStatus | undefined,
    };

    const [items, total, all, published, draft, archived] = await Promise.all([
      this.prisma.paper.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: {
          _count: { select: { sections: true, paperQuestions: true } },
          writingPrompts: true,
        },
      }),
      this.prisma.paper.count({ where }),
      this.prisma.paper.count({ where: baseWhere }),
      this.prisma.paper.count({ where: { ...baseWhere, status: 'published' } }),
      this.prisma.paper.count({ where: { ...baseWhere, status: 'draft' } }),
      this.prisma.paper.count({ where: { ...baseWhere, status: 'archived' } }),
    ]);

    return {
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
      pageCount: Math.ceil(total / query.pageSize),
      counts: { all, published, draft, archived },
    };
  }

  async getById(id: string) {
    const paper = await this.prisma.paper.findUnique({
      where: { id },
      include: {
        sections: { 
          orderBy: { orderIndex: 'asc' },
          include: { cmsPassage: true, cmsListeningPart: true }
        },
        paperQuestions: {
          orderBy: { orderIndex: 'asc' },
          include: { question: true },
        },
        writingPrompts: { 
          orderBy: { taskType: 'asc' },
          include: { cmsWritingTask: true }
        },
      },
    });
    if (!paper) {
      throw new NotFoundException('Paper not found');
    }
    return paper;
  }

  async create(dto: CreatePaperDto, actorId: string) {
    const paper = await this.prisma.paper.create({
      data: {
        skill: dto.skill as PaperSkill,
        title: dto.title,
        version: dto.version ?? 1,
        createdBy: actorId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'paper.create',
        target: paper.id,
        metadata: { title: paper.title, skill: paper.skill },
      },
    });

    return paper;
  }

  async update(id: string, dto: UpdatePaperDto, actorId: string) {
    const current = await this.getById(id);

    // A paper's skill decides what its questions mean; once it has content, changing it would
    // leave sections and questions of the wrong kind behind.
    if (dto.skill && dto.skill !== current.skill) {
      const hasContent =
        current.sections.length + current.paperQuestions.length + (current.writingPrompts?.length ?? 0) > 0;
      if (hasContent) {
        throw new BadRequestException('The skill of a paper that already has content cannot be changed');
      }
    }

    // Students who sat a paper keep results tied to it; pulling it back to draft is for papers
    // nobody has attempted. Archive it instead.
    if (dto.status === 'draft' && current.status !== 'draft') {
      const attempts = await this.prisma.testAttempt.count({ where: { paperId: id } });
      if (attempts > 0) {
        throw new BadRequestException('This paper has been attempted, so it cannot go back to draft. Archive it instead');
      }
    }

    if (dto.status === 'published') {
      await this.assertPublishable(id);
      // Putting an archived paper back on sale: its questions were stored when it was first
      // published, but the exam is drawn from the live passage. Archiving is when a passage may be
      // edited freely, so check they still agree.
      if (current.status !== 'published') this.assertContentUnchangedSincePublish(current);
    }

    const paper = await this.prisma.paper.update({
      where: { id },
      data: {
        title: dto.title,
        skill: dto.skill as PaperSkill | undefined,
        status: dto.status as PaperStatus | undefined,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'paper.update',
        target: id,
        metadata: { ...dto } as Prisma.InputJsonValue,
      },
    });

    return paper;
  }

  /**
   * The passage or listening part behind each section must still produce the questions that were
   * stored when the paper was published (same numbers, types and marks). If it does not, the exam
   * would show one question and grade another.
   */
  private assertContentUnchangedSincePublish(paper: Awaited<ReturnType<PapersService['getById']>>) {
    const changed = (section: { title: string | null }) =>
      new BadRequestException(
        `The content of "${section.title ?? 'a section'}" was changed after this paper was published (questions added, removed or retyped), so it cannot be put back on sale. Publish a new paper from the updated passage instead.`,
      );

    for (const section of paper.sections) {
      const source = section.cmsPassage ?? section.cmsListeningPart;
      if (!source) continue;
      const stored = paper.paperQuestions.filter((row) => row.sectionId === section.id);
      const start = stored.length ? Math.min(...stored.map((row) => row.orderIndex)) : 1;

      let mapped;
      try {
        mapped = cmsBlocksToQuestions((Array.isArray(source.blocks) ? source.blocks : []) as CmsBlock[], section.orderIndex, {
          startNumber: start,
        });
      } catch {
        throw changed(section);
      }
      const fingerprint = (rows: Array<{ number: number; type: string; marks: number; payload: unknown }>) =>
        rows
          .map((row) => `${row.number}:${row.type}:${row.marks}:${payloadFingerprint(row.payload)}`)
          .sort()
          .join('|');
      const now = fingerprint(
        mapped.map((q) => ({ number: q.number, type: String(q.questionType), marks: Number(q.marks), payload: q.payload })),
      );
      const then = fingerprint(
        stored.map((row) => ({
          number: row.orderIndex,
          type: String(row.question.questionType),
          marks: Number(row.question.marks),
          payload: row.question.payload,
        })),
      );
      if (now !== then) throw changed(section);
      if (findOverfullMultiSelect(source.blocks, start, section.cmsPassage?.htmlContent ?? '').length) throw changed(section);
    }
  }

  private async assertPublishable(paperId: string) {
    const paper = await this.getById(paperId);

    if (paper.skill === 'reading' || paper.skill === 'listening') {
      if (!paper.sections.length) {
        throw new BadRequestException('Publish requires at least one section');
      }
      if (!paper.paperQuestions.length) {
        throw new BadRequestException('Publish requires at least one question');
      }
    }

    if (paper.skill === 'writing') {
      const prompts = paper.writingPrompts ?? [];
      const hasTask1 = prompts.some((prompt) => prompt.taskType === 'task1');
      const hasTask2 = prompts.some((prompt) => prompt.taskType === 'task2');
      if (!hasTask1 || !hasTask2) {
        throw new BadRequestException(
          'Publish requires Task 1 and Task 2 writing prompts',
        );
      }
    }

    if (paper.skill === 'writing_task1' || paper.skill === 'writing_task2') {
      const prompts = paper.writingPrompts ?? [];
      if (!prompts.length) {
        throw new BadRequestException('Publish requires a writing prompt');
      }
    }
  }
}
