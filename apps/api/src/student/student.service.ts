import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { writingBandFromTasks } from '@ielts/shared';
import { PrismaService } from '../prisma/prisma.service';

function toNumber(value: Prisma.Decimal | number | null | undefined) {
  if (value == null) return null;
  return typeof value === 'number' ? value : Number(value);
}

function parsePaperSortKey(title: string = '') {
  const t = (title || '').trim().toLowerCase();

  const camMatch =
    t.match(/cambridge\s*(?:ielts)?\s*(\d+).*?test\s*(\d+)/i) ||
    t.match(/cam\s*(\d+).*?test\s*(\d+)/i) ||
    t.match(/cambridge\s*(?:ielts)?\s*(\d+)/i);

  if (camMatch) {
    const volume = parseInt(camMatch[1], 10) || 0;
    const test = camMatch[2] ? parseInt(camMatch[2], 10) : 0;
    return { seriesPriority: 1, volume, test, title: t };
  }

  const plusMatch =
    t.match(/plus\s*(\d+).*?test\s*(\d+)/i) ||
    t.match(/plus\s*(\d+)/i);

  if (plusMatch) {
    const volume = parseInt(plusMatch[1], 10) || 0;
    const test = plusMatch[2] ? parseInt(plusMatch[2], 10) : 0;
    return { seriesPriority: 2, volume, test, title: t };
  }

  const numMatch = t.match(/(\d+)/);
  const num = numMatch ? parseInt(numMatch[1], 10) : 0;
  return { seriesPriority: 3, volume: num, test: 0, title: t };
}

function comparePracticePapers(a: { title?: string | null }, b: { title?: string | null }) {
  const keyA = parsePaperSortKey(a?.title || '');
  const keyB = parsePaperSortKey(b?.title || '');

  if (keyA.seriesPriority !== keyB.seriesPriority) {
    return keyA.seriesPriority - keyB.seriesPriority;
  }
  if (keyA.volume !== keyB.volume) {
    return keyB.volume - keyA.volume; // Descending volume (Cam 21 -> 20 -> 19)
  }
  if (keyA.test !== keyB.test) {
    return keyA.test - keyB.test; // Ascending test within volume (Test 1 -> 2 -> 3)
  }
  return (a?.title || '').localeCompare(b?.title || '');
}

/** The mock statuses a student may see. Drafts and cancelled mocks are hidden from them. */
const STUDENT_VISIBLE_MOCK_STATUSES: Array<'scheduled' | 'live' | 'completed'> = ['scheduled', 'live', 'completed'];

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
      skillCompletion: progress.practice.completion,
      upcoming: progress.recentMocks,
      charts: {
        skillAverages: progress.charts.skillAverages,
        overallTrend: progress.charts.overallTrend,
      },
    };
  }

  async getProgress(studentId: string) {
    const [allAssignments, allAttempts, paperTotals, completedPapers] = await Promise.all([
      this.prisma.mockTestAssignment.findMany({
        // A draft (or cancelled) mock is not the student's business yet: no title, no link.
        where: { studentId, mockTest: { status: { in: STUDENT_VISIBLE_MOCK_STATUSES } } },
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
          writingSubmissions: {
            select: {
              taskType: true,
              score: { select: { bandScore: true } },
            },
          },
        },
        orderBy: { submittedAt: 'desc' },
      }),
      this.prisma.paper.groupBy({
        by: ['skill'],
        where: { status: 'published' },
        _count: { _all: true },
      }),
      this.prisma.testAttempt.findMany({
        where: {
          studentId,
          status: { in: ['submitted', 'auto_submitted'] },
          paper: { status: 'published' },
          // Practice sittings, or sittings of a mock whose result has been released to this student:
          // a hidden mock must not even move a "papers completed" counter.
          OR: [
            { mockTestId: null },
            {
              mockTest: {
                status: { in: STUDENT_VISIBLE_MOCK_STATUSES },
                assignments: { some: { studentId, resultsReleasedAt: { not: null } } },
              },
            },
          ],
        },
        distinct: ['paperId'],
        select: {
          paperId: true,
          paper: { select: { skill: true } },
        },
      }),
    ]);

    // Mock results stay hidden until released: leave their bands, and the sittings behind them, out
    // of every figure below.
    const releasedMocks = new Set(
      allAssignments.filter((row) => row.resultsReleasedAt != null).map((row) => row.mockTestId),
    );
    const assignments = allAssignments.map((row) =>
      row.resultsReleasedAt == null
        ? {
            ...row,
            readingBandScore: null,
            listeningBandScore: null,
            writingBandScore: null,
            overallBandScore: null,
            writingReviewStatus: 'none' as const,
          }
        : row,
    );
    // Only practice sittings, and sittings of a mock whose result is released and visible, count.
    // A mock that is unreleased, a draft or cancelled contributes nothing (its assignment may not
    // even be in the list above, so the rule is "released or not a mock", not "not unreleased").
    const attempts = allAttempts.filter((row) => !row.mockTestId || releasedMocks.has(row.mockTestId));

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

    const skillKey = (skill: string): 'reading' | 'listening' | 'writing' => {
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

    const paperTotalsBySkill = { reading: 0, listening: 0, writing: 0 };
    for (const row of paperTotals) {
      paperTotalsBySkill[skillKey(row.skill)] += row._count._all;
    }
    const completedIds = {
      reading: new Set<string>(),
      listening: new Set<string>(),
      writing: new Set<string>(),
    };
    for (const row of completedPapers) {
      completedIds[skillKey(row.paper.skill)].add(row.paperId);
    }
    const skillCompletion = {
      reading: {
        completed: completedIds.reading.size,
        total: paperTotalsBySkill.reading,
      },
      listening: {
        completed: completedIds.listening.size,
        total: paperTotalsBySkill.listening,
      },
      writing: {
        completed: completedIds.writing.size,
        total: paperTotalsBySkill.writing,
      },
    };

    const history = attempts.map((attempt) => {
      // The stored band is the official one. If it is not written yet, show a Writing band only
      // when every task has been reviewed; an AI estimate is never shown as the band.
      let bandScore = toNumber(attempt.bandScore);
      if (bandScore == null && attempt.writingSubmissions?.length) {
        const reviewed = attempt.writingSubmissions.filter((s) => s.score?.bandScore != null);
        if (reviewed.length === attempt.writingSubmissions.length) {
          bandScore = writingBandFromTasks(
            reviewed.map((s) => ({ taskType: s.taskType, band: Number(s.score!.bandScore) })),
          );
        }
      }

      return {
        id: attempt.id,
        paperId: attempt.paperId,
        paperTitle: attempt.paper.title,
        skill: skillKey(attempt.paper.skill),
        rawSkill: attempt.paper.skill,
        bandScore,
        rawScore: toNumber(attempt.rawScore),
        maxScore: toNumber(attempt.maxScore),
        status: attempt.status,
        mockTestId: attempt.mockTestId,
        submittedAt: attempt.submittedAt,
      };
    });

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
        completion: skillCompletion,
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
          status: { in: STUDENT_VISIBLE_MOCK_STATUSES },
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
    if (!STUDENT_VISIBLE_MOCK_STATUSES.includes(row.mockTest.status as 'scheduled')) {
      throw new NotFoundException('Assignment not found');
    }

    // Which papers the student has already submitted, so the page can say so without any score.
    const sittings = await this.prisma.testAttempt.findMany({
      where: {
        studentId,
        mockTestId: row.mockTestId,
        status: { in: ['submitted', 'auto_submitted'] },
      },
      select: { paper: { select: { skill: true } } },
    });
    const sat = { reading: false, listening: false, writing: false };
    for (const sitting of sittings) {
      const skill = sitting.paper.skill;
      if (skill === 'listening') sat.listening = true;
      else if (skill === 'reading') sat.reading = true;
      else sat.writing = true;
    }

    return {
      ...this.serializeAssignment(row),
      sat,
      writingMarking: row.mockTest.writingMarking,
      papers: {
        reading: row.mockTest.readingPaper,
        listening: row.mockTest.listeningPaper,
        writing: row.mockTest.writingPaper,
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
        source: true,
        sourceVolume: true,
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

    const attemptIds = attempts.map((row) => row.id);
    const submissions = attemptIds.length
      ? await this.prisma.writingSubmission.findMany({
          where: { attemptId: { in: attemptIds } },
          select: {
            attemptId: true,
            taskType: true,
            status: true,
            wordCount: true,
            score: { select: { bandScore: true } },
          },
        })
      : [];
    const submissionsByAttempt = new Map<string, typeof submissions>();
    for (const row of submissions) {
      const list = submissionsByAttempt.get(row.attemptId) ?? [];
      list.push(row);
      submissionsByAttempt.set(row.attemptId, list);
    }

    const practicePapers = items.map((paper) => {
      const paperAttempts = attempts.filter((row) => row.paperId === paper.id);
      const latest = paperAttempts[0] ?? null;
      const lastCompleted =
        paperAttempts.find(
          (row) =>
            row.status === 'submitted' || row.status === 'auto_submitted',
        ) ?? null;
      const display = lastCompleted ?? latest;
      const writingParts = display
        ? (submissionsByAttempt.get(display.id) ?? [])
            .slice()
            .sort((a, b) => Number(a.taskType === 'task2') - Number(b.taskType === 'task2'))
            .map((row) => ({
            taskType: row.taskType,
            status: row.status,
            wordCount: row.wordCount,
            bandScore:
              row.score?.bandScore != null ? Number(row.score.bandScore) : null,
          }))
        : [];
      return {
        ...paper,
        latestAttempt: display
          ? {
              id: display.id,
              status: display.status,
              bandScore:
                display.bandScore != null ? Number(display.bandScore) : null,
              rawScore:
                display.rawScore != null ? Number(display.rawScore) : null,
              maxScore:
                display.maxScore != null ? Number(display.maxScore) : null,
              submittedAt: display.submittedAt,
              startedAt: display.startedAt,
            }
          : null,
        writingParts,
        completedAttemptCount: paperAttempts.filter(
          (row) =>
            row.status === 'submitted' || row.status === 'auto_submitted',
        ).length,
        canResume: false,
        canRetake: Boolean(lastCompleted),
      };
    });

    practicePapers.sort(comparePracticePapers);

    // Facets for the practice filter: the source first, then the volumes that
    // exist within it, so the UI never offers a combination with no papers.
    const bySource = new Map<string, Set<number>>();
    for (const paper of practicePapers) {
      if (!paper.source) continue;
      const volumes = bySource.get(paper.source) ?? new Set<number>();
      if (paper.sourceVolume != null) volumes.add(paper.sourceVolume);
      bySource.set(paper.source, volumes);
    }
    const sources = [...bySource.entries()]
      .map(([source, volumes]) => ({
        source,
        volumes: [...volumes].sort((a, b) => a - b),
        count: practicePapers.filter((paper) => paper.source === source).length,
      }))
      .sort((a, b) => a.source.localeCompare(b.source));

    return {
      items: practicePapers,
      total: practicePapers.length,
      sources,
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
    writingBandSource?: string | null;
    resultsReleasedAt?: Date | null;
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
    };
  }) {
    // A student sees no band for a mock until its results are released (MockReleaseService), not even
    // from the page's own JSON: the numbers are removed here, not just hidden by the screen.
    const released = row.resultsReleasedAt != null;
    return {
      id: row.id,
      status: row.status,
      resultsReleased: released,
      resultsReleasedAt: row.resultsReleasedAt ?? null,
      writingBandSource: released ? row.writingBandSource ?? null : null,
      readingBandScore: released ? toNumber(row.readingBandScore) : null,
      listeningBandScore: released ? toNumber(row.listeningBandScore) : null,
      writingBandScore: released ? toNumber(row.writingBandScore) : null,
      overallBandScore: released ? toNumber(row.overallBandScore) : null,
      writingReviewStatus: released ? row.writingReviewStatus : 'none',
      submittedAt: row.submittedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      mockTest: row.mockTest,
    };
  }
}
