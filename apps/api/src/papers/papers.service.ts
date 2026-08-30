import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PaperSkill,
  PaperStatus,
  Prisma,
  QuestionSkill,
  SectionType,
  WritingTaskType,
} from '@prisma/client';
import { safeParseQuestionPayload } from '@ielts/shared';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePaperDto } from './dto/create-paper.dto';
import { UpdatePaperDto } from './dto/update-paper.dto';
import { CreateSectionDto } from './dto/create-section.dto';
import { CreateQuestionDto } from './dto/create-question.dto';
import { AttachQuestionsDto } from './dto/attach-questions.dto';
import { UpsertWritingPromptDto } from './dto/upsert-writing-prompt.dto';
import { ListPapersQueryDto } from './dto/list-papers-query.dto';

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
    await this.getById(id);

    if (dto.status === 'published') {
      await this.assertPublishable(id);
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

  async addSection(paperId: string, dto: CreateSectionDto, actorId: string) {
    const paper = await this.getById(paperId);
    this.assertDraft(paper.status);

    if (dto.sectionType === 'reading_passage' && !dto.passageText) {
      throw new BadRequestException('passageText is required for reading_passage');
    }
    if (dto.sectionType === 'listening_audio' && !dto.audioUrl) {
      throw new BadRequestException('audioUrl is required for listening_audio');
    }

    const section = await this.prisma.section.create({
      data: {
        paperId,
        sectionType: dto.sectionType as SectionType,
        orderIndex: dto.orderIndex,
        title: dto.title,
        passageText: dto.passageText,
        audioUrl: dto.audioUrl,
        transcriptText: dto.transcriptText,
        durationSeconds: dto.durationSeconds,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'paper.section_add',
        target: paperId,
        metadata: { sectionId: section.id, sectionType: section.sectionType },
      },
    });

    return section;
  }

  async createQuestion(dto: CreateQuestionDto, actorId: string) {
    const parsed = safeParseQuestionPayload(dto.payload);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid question payload',
        issues: parsed.error.issues,
      });
    }

    const question = await this.prisma.question.create({
      data: {
        skill: dto.skill as QuestionSkill,
        questionType: dto.questionType,
        payload: parsed.data as Prisma.InputJsonValue,
        difficulty: dto.difficulty,
        topicTags: dto.topicTags ?? [],
        marks: dto.marks ?? 1,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'question.create',
        target: question.id,
        metadata: {
          skill: question.skill,
          questionType: question.questionType,
          primitive: parsed.data.primitive,
        },
      },
    });

    return question;
  }

  listQuestions(skill?: string) {
    return this.prisma.question.findMany({
      where: skill ? { skill: skill as QuestionSkill } : undefined,
      orderBy: { createdAt: 'desc' },
    });
  }

  async attachQuestions(paperId: string, dto: AttachQuestionsDto, actorId: string) {
    const paper = await this.getById(paperId);
    this.assertDraft(paper.status);

    await this.prisma.$transaction([
      this.prisma.paperQuestion.deleteMany({ where: { paperId } }),
      this.prisma.paperQuestion.createMany({
        data: dto.items.map((item) => ({
          paperId,
          questionId: item.questionId,
          orderIndex: item.orderIndex,
          sectionId: item.sectionId,
        })),
      }),
    ]);

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'paper.attach_questions',
        target: paperId,
        metadata: { count: dto.items.length },
      },
    });

    return this.getById(paperId);
  }

  async upsertWritingPrompt(
    paperId: string,
    dto: UpsertWritingPromptDto,
    actorId: string,
  ) {
    const paper = await this.getById(paperId);
    this.assertDraft(paper.status);

    if (
      (paper.skill === 'writing_task1' && dto.taskType !== 'task1') ||
      (paper.skill === 'writing_task2' && dto.taskType !== 'task2')
    ) {
      throw new BadRequestException('taskType must match paper skill');
    }

    const defaultMin = dto.taskType === 'task1' ? 150 : 250;
    const prompt = await this.prisma.writingPrompt.upsert({
      where: {
        paperId_taskType: {
          paperId,
          taskType: dto.taskType as WritingTaskType,
        },
      },
      create: {
        paperId,
        taskType: dto.taskType as WritingTaskType,
        promptText: dto.promptText,
        chartImageUrl: dto.chartImageUrl,
        minWordCount: dto.minWordCount ?? defaultMin,
      },
      update: {
        taskType: dto.taskType as WritingTaskType,
        promptText: dto.promptText,
        chartImageUrl: dto.chartImageUrl,
        minWordCount: dto.minWordCount ?? defaultMin,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'paper.writing_prompt_upsert',
        target: paperId,
        metadata: { taskType: prompt.taskType },
      },
    });

    return prompt;
  }

  private assertDraft(status: PaperStatus) {
    if (status !== 'draft') {
      throw new BadRequestException('Only draft papers can be edited');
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
