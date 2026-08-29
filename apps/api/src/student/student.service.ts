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
        key === 'acceptable_variants' ||
        key === 'correct_category_id'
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
    const progress = await this.getProgress(studentId);
    return {
      counts: progress.mocks.counts,
      averageBand: progress.averages.overall,
      latestOverallBand: progress.averages.latestOverall,
      skillAverages: progress.averages,
      practiceCounts: progress.practice.counts,
      upcoming: progress.recentMocks,
      charts: {
        skillAverages: progress.charts.skillAverages,
        overallTrend: progress.charts.overallTrend,
      },
    };
  }

  async getProgress(studentId: string) {
    const [assignments, attempts] = await Promise.all([
      this.prisma.mockTestAssignment.findMany({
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
      }),
      this.prisma.testAttempt.findMany({
        where: {
          studentId,
          status: { in: ['submitted', 'auto_submitted'] },
        },
        include: {
          paper: {
            select: { id: true, title: true, skill: true },
          },
        },
        orderBy: { submittedAt: 'desc' },
        take: 100,
      }),
    ]);

    const completed = assignments.filter((row) => row.status === 'completed');
    const inProgress = assignments.filter((row) => row.status === 'in_progress');
    const notStarted = assignments.filter((row) => row.status === 'not_started');

    const avg = (values: number[]) =>
      values.length
        ? Math.round(
            (values.reduce((sum, value) => sum + value, 0) / values.length) * 10,
          ) / 10
        : null;

    const readingBands = assignments
      .map((row) => toNumber(row.readingBandScore))
      .filter((band): band is number => band != null);
    const listeningBands = assignments
      .map((row) => toNumber(row.listeningBandScore))
      .filter((band): band is number => band != null);
    const writingBands = assignments
      .map((row) => toNumber(row.writingBandScore))
      .filter((band): band is number => band != null);
    const overallBands = assignments
      .map((row) => toNumber(row.overallBandScore))
      .filter((band): band is number => band != null);

    const skillKey = (skill: string) => {
      if (skill === 'listening') return 'listening';
      if (skill === 'writing' || skill === 'writing_task1' || skill === 'writing_task2') {
        return 'writing';
      }
      return 'reading';
    };

    const practiceCounts = { reading: 0, listening: 0, writing: 0 };
    const practiceBands: Record<'reading' | 'listening' | 'writing', number[]> = {
      reading: [],
      listening: [],
      writing: [],
    };

    for (const attempt of attempts) {
      const key = skillKey(attempt.paper.skill);
      practiceCounts[key] += 1;
      const band = toNumber(attempt.bandScore);
      if (band != null) practiceBands[key].push(band);
    }

    const history = attempts.map((attempt) => ({
      id: attempt.id,
      paperId: attempt.paperId,
      paperTitle: attempt.paper.title,
      skill: skillKey(attempt.paper.skill),
      rawSkill: attempt.paper.skill,
      bandScore: toNumber(attempt.bandScore),
      rawScore: toNumber(attempt.rawScore),
      maxScore: toNumber(attempt.maxScore),
      status: attempt.status,
      mockTestId: attempt.mockTestId,
      submittedAt: attempt.submittedAt,
    }));

    const overallTrend = [...assignments]
      .filter((row) => toNumber(row.overallBandScore) != null)
      .reverse()
      .slice(-12)
      .map((row) => ({
        label: row.mockTest.title.slice(0, 18),
        band: toNumber(row.overallBandScore) as number,
        submittedAt: row.submittedAt,
        assignmentId: row.id,
      }));

    // If few mock overalls, fall back to attempt bands for trend.
    const attemptTrend =
      overallTrend.length >= 2
        ? overallTrend
        : [...attempts]
            .filter((row) => toNumber(row.bandScore) != null)
            .reverse()
            .slice(-12)
            .map((row) => ({
              label: row.paper.title.slice(0, 18),
              band: toNumber(row.bandScore) as number,
              submittedAt: row.submittedAt,
              assignmentId: row.id,
            }));

    const skillAverages = [
      { name: 'Reading', skill: 'reading', average: avg(readingBands) ?? avg(practiceBands.reading) },
      {
        name: 'Listening',
        skill: 'listening',
        average: avg(listeningBands) ?? avg(practiceBands.listening),
      },
      { name: 'Writing', skill: 'writing', average: avg(writingBands) ?? avg(practiceBands.writing) },
      { name: 'Overall', skill: 'overall', average: avg(overallBands) },
    ];

    return {
      mocks: {
        counts: {
          assigned: assignments.length,
          notStarted: notStarted.length,
          inProgress: inProgress.length,
          completed: completed.length,
        },
        pendingWritingReviews: assignments.filter(
          (row) => row.writingReviewStatus === 'pending',
        ).length,
      },
      practice: {
        counts: practiceCounts,
        averages: {
          reading: avg(practiceBands.reading),
          listening: avg(practiceBands.listening),
          writing: avg(practiceBands.writing),
        },
      },
      averages: {
        reading: avg(readingBands) ?? avg(practiceBands.reading),
        listening: avg(listeningBands) ?? avg(practiceBands.listening),
        writing: avg(writingBands) ?? avg(practiceBands.writing),
        overall: avg(overallBands),
        latestOverall: overallBands[0] ?? null,
      },
      charts: {
        skillAverages,
        overallTrend: attemptTrend,
        mockStatus: [
          { name: 'Not started', count: notStarted.length },
          { name: 'In progress', count: inProgress.length },
          { name: 'Completed', count: completed.length },
        ],
      },
      recentMocks: assignments.slice(0, 5).map((row) => this.serializeAssignment(row)),
      history,
    };
  }

  async listAssignments(studentId: string) {
    const items = await this.prisma.mockTestAssignment.findMany({
      where: {
        studentId,
        mockTest: {
          status: { in: ['scheduled', 'live', 'completed'] },
        },
      },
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
            writingPaperId: true,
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
            writingPaper: { select: { id: true, title: true, skill: true, status: true } },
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
        writing: row.mockTest.writingPaper,
        writing1: row.mockTest.writing1Paper,
        writing2: row.mockTest.writing2Paper,
      },
      attemptEngineReady: true,
      attemptEngineNote:
        'Reading, Listening, and Writing attempts use the server timer and autosave. Writing bands arrive after faculty review.',
    };
  }

  async listPracticePapers(
    studentId: string,
    skill?: 'reading' | 'listening' | 'writing' | 'writing_task1' | 'writing_task2',
  ) {
    const items = await this.prisma.paper.findMany({
      where: {
        skill: skill ?? { in: ['reading', 'listening', 'writing'] },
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
        writingPrompts: {
          select: {
            taskType: true,
            minWordCount: true,
            chartImageUrl: true,
          },
          orderBy: { taskType: 'asc' },
        },
        _count: { select: { sections: true, paperQuestions: true } },
      },
    });

    const paperIds = items.map((paper) => paper.id);
    const attempts = paperIds.length
      ? await this.prisma.testAttempt.findMany({
          where: {
            studentId,
            paperId: { in: paperIds },
            mockTestId: null,
          },
          orderBy: { startedAt: 'desc' },
          select: {
            id: true,
            paperId: true,
            status: true,
            bandScore: true,
            rawScore: true,
            maxScore: true,
            submittedAt: true,
            startedAt: true,
          },
        })
      : [];

    const latestByPaper = new Map<string, (typeof attempts)[number]>();
    for (const attempt of attempts) {
      if (!latestByPaper.has(attempt.paperId)) {
        latestByPaper.set(attempt.paperId, attempt);
      }
    }

    return {
      items: items.map((paper) => {
        const latest = latestByPaper.get(paper.id) ?? null;
        const completed =
          latest &&
          (latest.status === 'submitted' || latest.status === 'auto_submitted');
        const inProgress = latest?.status === 'in_progress';
        return {
          ...paper,
          latestAttempt: latest
            ? {
                id: latest.id,
                status: latest.status,
                bandScore:
                  latest.bandScore != null ? Number(latest.bandScore) : null,
                rawScore:
                  latest.rawScore != null ? Number(latest.rawScore) : null,
                maxScore:
                  latest.maxScore != null ? Number(latest.maxScore) : null,
                submittedAt: latest.submittedAt,
                startedAt: latest.startedAt,
              }
            : null,
          canResume: Boolean(inProgress),
          canRetake: Boolean(completed),
        };
      }),
      total: items.length,
    };
  }

  async getPracticePaper(paperId: string) {
    const paper = await this.prisma.paper.findUnique({
      where: { id: paperId },
      include: {
        writingPrompts: { orderBy: { taskType: 'asc' } },
        sections: { orderBy: { orderIndex: 'asc' } },
        paperQuestions: {
          orderBy: { orderIndex: 'asc' },
          include: { question: true },
        },
      },
    });

    const allowed =
      paper &&
      paper.status === 'published' &&
      (paper.skill === 'reading' ||
        paper.skill === 'listening' ||
        paper.skill === 'writing' ||
        paper.skill === 'writing_task1' ||
        paper.skill === 'writing_task2');

    if (!allowed || !paper) {
      throw new NotFoundException('Practice paper not found');
    }

    const writingPrompts = paper.writingPrompts.map((prompt) => ({
      taskType: prompt.taskType,
      promptText: prompt.promptText,
      chartImageUrl: prompt.chartImageUrl,
      minWordCount: prompt.minWordCount,
    }));

    return {
      id: paper.id,
      title: paper.title,
      skill: paper.skill,
      status: paper.status,
      writingPrompts,
      writingPrompt: writingPrompts[0] ?? null,
      sections: paper.sections.map((section) => ({
        ...section,
        transcriptText: paper.skill === 'listening' ? null : section.transcriptText,
      })),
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

  async listNotifications(studentId: string) {
    const items = await this.prisma.notification.findMany({
      where: { userId: studentId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const unreadCount = await this.prisma.notification.count({
      where: { userId: studentId, isRead: false },
    });
    return { items, unreadCount, total: items.length };
  }

  async markNotificationRead(studentId: string, notificationId: string) {
    const row = await this.prisma.notification.findUnique({
      where: { id: notificationId },
    });
    if (!row || row.userId !== studentId) {
      throw new NotFoundException('Notification not found');
    }
    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
  }

  async markAllNotificationsRead(studentId: string) {
    await this.prisma.notification.updateMany({
      where: { userId: studentId, isRead: false },
      data: { isRead: true },
    });
    return { ok: true };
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
      writingPaperId?: string | null;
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
