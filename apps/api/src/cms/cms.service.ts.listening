import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaperSkill, PaperStatus, Prisma, QuestionSkill, SectionType } from '@prisma/client';
import { cmsBlocksToQuestions, countCmsQuestions, type CmsBlock } from '@ielts/shared';
import { PrismaService } from '../prisma/prisma.service';
import { CmsListeningPartDto, CmsPassageDto, CmsPublishListeningPaperDto, CmsPublishPaperDto } from './dto/cms.dto';

@Injectable()
export class CmsService {
  constructor(private readonly prisma: PrismaService) {}

  listListeningParts() {
    return this.prisma.cmsListeningPart.findMany({
      orderBy: { createdAt: 'desc' },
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
        blocks: (dto.blocks ?? []) as Prisma.InputJsonValue,
        createdBy: actorId,
      },
    });
  }

  async updateListeningPart(id: string, dto: CmsListeningPartDto) {
    await this.getListeningPart(id);
    return this.prisma.cmsListeningPart.update({
      where: { id },
      data: {
        title: dto.title.trim(),
        audioUrl: dto.audioUrl ?? '',
        blocks: (dto.blocks ?? []) as Prisma.InputJsonValue,
      },
    });
  }

  async deleteListeningPart(id: string) {
    await this.getListeningPart(id);
    return this.prisma.cmsListeningPart.delete({ where: { id } });
  }

  listPassages() {
    return this.prisma.cmsPassage.findMany({
      orderBy: { createdAt: 'desc' },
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
        htmlContent: dto.htmlContent ?? '',
        blocks: (dto.blocks ?? []) as Prisma.InputJsonValue,
        createdBy: actorId,
      },
    });
  }

  async updatePassage(id: string, dto: CmsPassageDto) {
    await this.getPassage(id);
    return this.prisma.cmsPassage.update({
      where: { id },
      data: {
        title: dto.title.trim(),
        htmlContent: dto.htmlContent ?? '',
        blocks: (dto.blocks ?? []) as Prisma.InputJsonValue,
      },
    });
  }

  async deletePassage(id: string) {
    await this.getPassage(id);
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
    const mappedParts = ordered.map((passage, index) => {
      const blocks = (Array.isArray(passage.blocks) ? passage.blocks : []) as CmsBlock[];
      const questions = cmsBlocksToQuestions(blocks, index + 1, { startNumber });
      startNumber += questions.reduce((sum, q) => sum + q.numbers.length, 0);
      return { passage, blocks, questions };
    });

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

    const sourceKey = `cms-reading-${Date.now()}`;

    const paper = await this.prisma.$transaction(async (tx) => {
      const created = await tx.paper.create({
        data: {
          sourceKey,
          skill: PaperSkill.reading,
          title: dto.title.trim(),
          status: PaperStatus.published,
          version: 1,
          createdBy: actorId,
          sections: {
            create: mappedParts.map((part, index) => ({
              sectionType: SectionType.reading_passage,
              orderIndex: index + 1,
              title: part.passage.title,
              passageText: part.passage.htmlContent,
            })),
          },
        },
        include: { sections: true },
      });

      const sectionByPart = new Map(
        created.sections.map((section) => [section.orderIndex, section.id] as const),
      );

      for (const part of mappedParts) {
        const sectionId = sectionByPart.get(part.questions[0]?.part ?? 0);
        for (const mapped of part.questions) {
          const sectionForQuestion = sectionByPart.get(mapped.part) ?? sectionId;
          if (!sectionForQuestion) {
            throw new BadRequestException('Could not attach questions to a passage');
          }
          const question = await tx.question.create({
            data: {
              skill: QuestionSkill.reading,
              questionType: mapped.questionType,
              payload: mapped.payload as Prisma.InputJsonValue,
              topicTags: [sourceKey, `part-${mapped.part}`],
              marks: mapped.marks,
            },
          });
          await tx.paperQuestion.create({
            data: {
              paperId: created.id,
              questionId: question.id,
              orderIndex: mapped.number,
              sectionId: sectionForQuestion,
            },
          });
        }
      }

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
    const mappedParts = ordered.map((part, index) => {
      const blocks = (Array.isArray(part.blocks) ? part.blocks : []) as CmsBlock[];
      const questions = cmsBlocksToQuestions(blocks, index + 1, { startNumber });
      startNumber += questions.reduce((sum, q) => sum + q.numbers.length, 0);
      return { part, blocks, questions };
    });

    const totalQuestions = mappedParts.reduce(
      (sum, p) => sum + p.questions.reduce((inner, q) => inner + q.numbers.length, 0),
      0,
    );

    if (totalQuestions !== 40) {
      throw new BadRequestException(
        `A listening paper must have exactly 40 questions. Selected parts map to ${totalQuestions}.`,
      );
    }

    const sourceKey = `cms-listening-${Date.now()}`;

    const paper = await this.prisma.$transaction(async (tx) => {
      const created = await tx.paper.create({
        data: {
          sourceKey,
          skill: PaperSkill.listening,
          title: dto.title.trim(),
          status: PaperStatus.published,
          version: 1,
          createdBy: actorId,
          sections: {
            create: mappedParts.map((p, index) => ({
              sectionType: SectionType.listening_audio,
              orderIndex: index + 1,
              title: p.part.title,
              audioUrl: p.part.audioUrl,
            })),
          },
        },
        include: { sections: true },
      });

      const sectionByPart = new Map(
        created.sections.map((section) => [section.orderIndex, section.id] as const),
      );

      for (const p of mappedParts) {
        const sectionId = sectionByPart.get(p.questions[0]?.part ?? 0);
        for (const mapped of p.questions) {
          const sectionForQuestion = sectionByPart.get(mapped.part) ?? sectionId;
          if (!sectionForQuestion) {
            throw new BadRequestException('Could not attach questions to a part');
          }
          const question = await tx.question.create({
            data: {
              skill: QuestionSkill.listening,
              questionType: mapped.questionType,
              payload: mapped.payload as Prisma.InputJsonValue,
              topicTags: [sourceKey, `part-${mapped.part}`],
              marks: mapped.marks,
            },
          });
          await tx.paperQuestion.create({
            data: {
              paperId: created.id,
              questionId: question.id,
              orderIndex: mapped.number,
              sectionId: sectionForQuestion,
            },
          });
        }
      }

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
