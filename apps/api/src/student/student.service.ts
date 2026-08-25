import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

function stripAnswerKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => stripAnswerKeys(item));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (
        key === 'correct_answer' ||
        key === 'correct_answers' ||
        key === 'acceptable_variants'
      ) {
        continue;
      }
      out[key] = stripAnswerKeys(nested);
    }
    return out;
  }
  return value;
}

function toNumber(value: Prisma.Decimal | number | null | undefined) {
  if (value == null) return null;
  return typeof value === 'number' ? value : Number(value);
}

@Injectable()
export class StudentService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(studentId: string) {
    const assignments = await this.prisma.mockTestAssignment.findMany({
      where: { studentId },
      include: {
        mockTest: {
          select: {
            id: true,
            title: true,
            status: true,
            scheduledLaunchAt: true,
            availableUntil: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    const completed = assignments.filter((row) => row.status === 'completed');
    const inProgress = assignments.filter((row) => row.status === 'in_progress');
    const notStarted = assignments.filter((row) => row.status === 'not_started');

    const overallBands = completed
      .map((row) => toNumber(row.overallBandScore))
      .filter((band): band is number => band != null);

    const averageBand =
      overallBands.length > 0
        ? Math.round(
            (overallBands.reduce((sum, band) => sum + band, 0) /
              overallBands.length) *
              10,
          ) / 10
        : null;

    return {
      counts: {
        assigned: assignments.length,
        notStarted: notStarted.length,
        inProgress: inProgress.length,
        completed: completed.length,
      },
      averageBand,
      latestOverallBand: overallBands[0] ?? null,
      upcoming: assignments.slice(0, 5).map((row) => this.serializeAssignment(row)),
    };
  }

  async listAssignments(studentId: string) {
    const items = await this.prisma.mockTestAssignment.findMany({
      where: { studentId },
      include: {
        mockTest: {
          select: {
            id: true,
            title: true,
            instructions: true,
            status: true,
            scheduledLaunchAt: true,
            availableUntil: true,
            readingPaperId: true,
            listeningPaperId: true,
            writing1PaperId: true,
            writing2PaperId: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    return {
      items: items.map((row) => this.serializeAssignment(row)),
      total: items.length,
    };
  }

  async getAssignment(studentId: string, assignmentId: string) {
    const row = await this.prisma.mockTestAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        mockTest: {
          include: {
            readingPaper: { select: { id: true, title: true, skill: true, status: true } },
            listeningPaper: { select: { id: true, title: true, skill: true, status: true } },
            writing1Paper: { select: { id: true, title: true, skill: true, status: true } },
            writing2Paper: { select: { id: true, title: true, skill: true, status: true } },
          },
        },
      },
    });

    if (!row) {
      throw new NotFoundException('Assignment not found');
    }
    if (row.studentId !== studentId) {
      throw new ForbiddenException('This assignment does not belong to you');
    }

    return {
      ...this.serializeAssignment(row),
      papers: {
        reading: row.mockTest.readingPaper,
        listening: row.mockTest.listeningPaper,
        writing1: row.mockTest.writing1Paper,
        writing2: row.mockTest.writing2Paper,
      },
      attemptEngineReady: false,
      attemptEngineNote:
        'Timed attempts and auto-grading ship with Phase 3. Practice Reading is available now.',
    };
  }

  async listPracticePapers() {
    const items = await this.prisma.paper.findMany({
      where: {
        skill: 'reading',
        status: 'published',
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        skill: true,
        status: true,
        sourceKey: true,
        updatedAt: true,
        _count: { select: { sections: true, paperQuestions: true } },
      },
    });

    return { items, total: items.length };
  }

  async getPracticePaper(paperId: string) {
    const paper = await this.prisma.paper.findUnique({
      where: { id: paperId },
      include: {
        sections: { orderBy: { orderIndex: 'asc' } },
        paperQuestions: {
          orderBy: { orderIndex: 'asc' },
          include: { question: true },
        },
      },
    });

    if (!paper || paper.skill !== 'reading' || paper.status !== 'published') {
      throw new NotFoundException('Practice paper not found');
    }

    return {
      id: paper.id,
      title: paper.title,
      skill: paper.skill,
      status: paper.status,
      sections: paper.sections,
      paperQuestions: paper.paperQuestions.map((row) => ({
        questionId: row.questionId,
        orderIndex: row.orderIndex,
        sectionId: row.sectionId,
        question: {
          id: row.question.id,
          skill: row.question.skill,
          payload: stripAnswerKeys(row.question.payload),
        },
      })),
    };
  }

  private serializeAssignment(row: {
    id: string;
    status: string;
    readingBandScore: Prisma.Decimal | null;
    listeningBandScore: Prisma.Decimal | null;
    writingBandScore: Prisma.Decimal | null;
    overallBandScore: Prisma.Decimal | null;
    writingReviewStatus: string;
    submittedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    mockTest: {
      id: string;
      title: string;
      instructions?: string | null;
      status: string;
      scheduledLaunchAt: Date | null;
      availableUntil: Date | null;
      readingPaperId?: string | null;
      listeningPaperId?: string | null;
      writing1PaperId?: string | null;
      writing2PaperId?: string | null;
    };
  }) {
    return {
      id: row.id,
      status: row.status,
      readingBandScore: toNumber(row.readingBandScore),
      listeningBandScore: toNumber(row.listeningBandScore),
      writingBandScore: toNumber(row.writingBandScore),
      overallBandScore: toNumber(row.overallBandScore),
      writingReviewStatus: row.writingReviewStatus,
      submittedAt: row.submittedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      mockTest: row.mockTest,
    };
  }
}
