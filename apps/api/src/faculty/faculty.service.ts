import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  NotificationType,
  PaperSkill,
  Prisma,
  UserRole,
  UserStatus,
  WritingReviewStatus,
  WritingSubmissionStatus,
  WritingTaskType,
} from '@prisma/client';
import { averageIeltsBands, roundIeltsBand, writingBandFromTasks } from '@ielts/shared';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { ListWritingSubmissionsQueryDto, ScoreWritingDto } from './dto/score-writing.dto';
import { AiEvalService } from '../ai-eval/ai-eval.service';
import { MockReleaseService } from '../mock-tests/mock-release.service';

function toNumber(value: Prisma.Decimal | number | null | undefined) {
  if (value == null) return null;
  return typeof value === 'number' ? value : Number(value);
}

/** IELTS official-style rounding to nearest 0.5 (.25 → .5, .75 → next whole). */
function countWords(text: string) {
  const trimmed = (text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

type EssayMap = { task1: string; task2: string };

function parseEssays(essayText: string | null, skill: PaperSkill): EssayMap {
  if (!essayText) return { task1: '', task2: '' };
  try {
    const parsed = JSON.parse(essayText) as Partial<EssayMap>;
    if (parsed && typeof parsed === 'object') {
      return {
        task1: typeof parsed.task1 === 'string' ? parsed.task1 : '',
        task2: typeof parsed.task2 === 'string' ? parsed.task2 : '',
      };
    }
  } catch {
    /* plain text legacy */
  }
  if (skill === PaperSkill.writing_task2) return { task1: '', task2: essayText };
  return { task1: essayText, task2: '' };
}

@Injectable()
export class FacultyService {
  private readonly logger = new Logger(FacultyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly aiEval: AiEvalService,
    // Optional so tests that build this service by hand keep working.
    @Optional() private readonly release?: MockReleaseService,
  ) {}

  async overview(facultyId: string) {
    const pendingWhere: Prisma.WritingSubmissionWhereInput = {
      status: WritingSubmissionStatus.pending,
      OR: [{ assignedFacultyId: facultyId }, { assignedFacultyId: null }],
    };
    const openWhere: Prisma.WritingSubmissionWhereInput = {
      OR: [
        {
          status: WritingSubmissionStatus.pending,
          OR: [{ assignedFacultyId: facultyId }, { assignedFacultyId: null }],
        },
        {
          status: WritingSubmissionStatus.in_review,
          assignedFacultyId: facultyId,
        },
      ],
    };
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      faculty,
      pending,
      inReview,
      reviewed,
      unassigned,
      oldestPending,
      queueRows,
      recentRows,
      bandStats,
      releasedThisWeek,
      mocksAwaitingWriting,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: facultyId },
        select: { fullName: true },
      }),
      this.prisma.writingSubmission.count({ where: pendingWhere }),
      this.prisma.writingSubmission.count({
        where: {
          status: WritingSubmissionStatus.in_review,
          assignedFacultyId: facultyId,
        },
      }),
      this.prisma.writingSubmission.count({
        where: {
          status: WritingSubmissionStatus.reviewed,
          assignedFacultyId: facultyId,
        },
      }),
      this.prisma.writingSubmission.count({
        where: {
          status: WritingSubmissionStatus.pending,
          assignedFacultyId: null,
        },
      }),
      this.prisma.writingSubmission.findFirst({
        where: pendingWhere,
        orderBy: { submittedAt: 'asc' },
        select: { submittedAt: true },
      }),
      this.prisma.writingSubmission.findMany({
        where: openWhere,
        orderBy: { submittedAt: 'asc' },
        take: 6,
        include: this.submissionInclude,
      }),
      this.prisma.writingSubmission.findMany({
        where: {
          status: WritingSubmissionStatus.reviewed,
          assignedFacultyId: facultyId,
          score: { isNot: null },
        },
        orderBy: { score: { reviewedAt: 'desc' } },
        take: 6,
        include: this.submissionInclude,
      }),
      this.prisma.writingScore.aggregate({
        where: { reviewedById: facultyId },
        _avg: { bandScore: true },
        _count: true,
      }),
      this.prisma.writingScore.count({
        where: { reviewedById: facultyId, reviewedAt: { gte: weekAgo } },
      }),
      this.prisma.mockTestAssignment.count({
        where: { writingReviewStatus: WritingReviewStatus.pending },
      }),
    ]);

    return {
      facultyName: faculty?.fullName ?? null,
      pending,
      inReview,
      reviewed,
      unassigned,
      oldestPendingAt: oldestPending?.submittedAt ?? null,
      averageReleasedBand: toNumber(bandStats._avg.bandScore),
      scoresReleased: bandStats._count,
      releasedThisWeek,
      mocksAwaitingWriting,
      queue: queueRows.map((row) => this.serializeSubmission(row)),
      recentScores: recentRows.map((row) => this.serializeSubmission(row)),
    };
  }

  async listSkillResults() {
    const assignments = await this.prisma.mockTestAssignment.findMany({
      where: {
        OR: [
          { readingBandScore: { not: null } },
          { listeningBandScore: { not: null } },
          { writingBandScore: { not: null } },
        ],
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
      include: {
        student: { select: { id: true, fullName: true, email: true } },
        mockTest: { select: { id: true, title: true, status: true } },
      },
    });

    return {
      items: assignments.map((row) => ({
        assignmentId: row.id,
        student: row.student,
        mockTest: row.mockTest,
        status: row.status,
        readingBandScore: toNumber(row.readingBandScore),
        listeningBandScore: toNumber(row.listeningBandScore),
        writingBandScore: toNumber(row.writingBandScore),
        overallBandScore: toNumber(row.overallBandScore),
        writingReviewStatus: row.writingReviewStatus,
        submittedAt: row.submittedAt,
      })),
      total: assignments.length,
    };
  }

  async listSubmissions(facultyId: string, query: ListWritingSubmissionsQueryDto) {
    const status = query.status ?? 'all';
    const where: Prisma.WritingSubmissionWhereInput =
      status === 'pending'
        ? {
            status: WritingSubmissionStatus.pending,
            OR: [{ assignedFacultyId: facultyId }, { assignedFacultyId: null }],
          }
        : status === 'in_review'
          ? {
              status: WritingSubmissionStatus.in_review,
              assignedFacultyId: facultyId,
            }
          : status === 'reviewed'
            ? {
                status: WritingSubmissionStatus.reviewed,
                assignedFacultyId: facultyId,
              }
            : {
                OR: [
                  { assignedFacultyId: facultyId },
                  {
                    status: WritingSubmissionStatus.pending,
                    assignedFacultyId: null,
                  },
                ],
              };

    const items = await this.prisma.writingSubmission.findMany({
      where,
      orderBy: [{ submittedAt: 'asc' }],
      include: {
        student: { select: { id: true, fullName: true, email: true } },
        assignedFaculty: { select: { id: true, fullName: true } },
        score: true,
        attempt: {
          select: {
            id: true,
            mockTestId: true,
            paper: { select: { id: true, title: true, skill: true } },
          },
        },
      },
      take: 100,
    });

    return {
      items: items.map((row) => this.serializeSubmission(row)),
      total: items.length,
    };
  }

  async getSubmission(facultyId: string, submissionId: string) {
    const row = await this.loadSubmission(submissionId);
    this.assertCanView(facultyId, row);
    return this.serializeSubmission(row, true);
  }

  async claim(facultyId: string, submissionId: string) {
    const row = await this.loadSubmission(submissionId);
    if (row.status === WritingSubmissionStatus.reviewed) {
      throw new BadRequestException('Submission is already reviewed');
    }
    if (
      row.assignedFacultyId &&
      row.assignedFacultyId !== facultyId &&
      row.status === WritingSubmissionStatus.in_review
    ) {
      throw new ForbiddenException('Another faculty member is reviewing this submission');
    }

    // The checks above give friendly errors, but two reviewers can pass them at
    // the same moment. The rule is enforced again, atomically, in the update
    // itself: it only matches while the submission is still claimable by this
    // reviewer, so exactly one concurrent claim wins.
    const claimed = await this.prisma.writingSubmission.updateMany({
      where: {
        id: submissionId,
        status: {
          in: [WritingSubmissionStatus.pending, WritingSubmissionStatus.in_review],
        },
        OR: [
          { assignedFacultyId: null },
          { assignedFacultyId: facultyId },
          { status: WritingSubmissionStatus.pending },
        ],
      },
      data: {
        assignedFacultyId: facultyId,
        status: WritingSubmissionStatus.in_review,
      },
    });
    if (claimed.count === 0) {
      const current = await this.loadSubmission(submissionId);
      if (current.status === WritingSubmissionStatus.reviewed) {
        throw new BadRequestException('Submission is already reviewed');
      }
      throw new ForbiddenException('Another faculty member is reviewing this submission');
    }
    const updated = await this.prisma.writingSubmission.findUniqueOrThrow({
      where: { id: submissionId },
      include: this.submissionInclude,
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: facultyId,
        action: 'writing.claim',
        target: submissionId,
        metadata: { attemptId: row.attemptId, taskType: row.taskType },
      },
    });

    return this.serializeSubmission(updated, true);
  }

  async score(facultyId: string, submissionId: string, dto: ScoreWritingDto) {
    if (!dto.validateBands()) {
      throw new BadRequestException('Each criterion must be a 0–9 band in 0.5 steps');
    }

    const row = await this.loadSubmission(submissionId);
    if (row.status === WritingSubmissionStatus.reviewed && row.score) {
      throw new BadRequestException('Submission already reviewed');
    }
    if (row.assignedFacultyId && row.assignedFacultyId !== facultyId) {
      throw new ForbiddenException('This submission is assigned to another faculty member');
    }

    // A submission marked reviewed but missing its score (an inconsistent state)
    // may be scored again; otherwise "already reviewed" is final.
    const rescoreOrphan = row.status === WritingSubmissionStatus.reviewed && !row.score;

    const average =
      (dto.taskAchievement +
        dto.coherenceCohesion +
        dto.lexicalResource +
        dto.grammarAccuracy) /
      4;
    const bandScore = roundIeltsBand(average);

    let mockOwner: { mockTestId: string; studentId: string } | null = null;
    const result = await this.prisma.$transaction(async (tx) => {
      // Re-check inside the transaction, atomically: a double-clicked Score (or
      // two reviewers) can both pass the checks above, but only one update can
      // match, and the other rolls back before it scores, notifies or audits.
      const claimed = await tx.writingSubmission.updateMany({
        where: {
          id: submissionId,
          // Only the row's own columns here: after waiting for the other
          // transaction's lock Postgres re-checks them against the committed
          // row, but a relation filter would still see the old snapshot.
          ...(rescoreOrphan ? {} : { status: { not: WritingSubmissionStatus.reviewed } }),
          OR: [{ assignedFacultyId: null }, { assignedFacultyId: facultyId }],
        },
        data: {
          assignedFacultyId: facultyId,
          status: WritingSubmissionStatus.reviewed,
        },
      });
      if (claimed.count === 0) {
        const current = await tx.writingSubmission.findUniqueOrThrow({
          where: { id: submissionId },
          select: { status: true, assignedFacultyId: true },
        });
        if (current.assignedFacultyId && current.assignedFacultyId !== facultyId) {
          throw new ForbiddenException('This submission is assigned to another faculty member');
        }
        throw new BadRequestException('Submission already reviewed');
      }
      const submission = await tx.writingSubmission.findUniqueOrThrow({
        where: { id: submissionId },
      });

      const score = await tx.writingScore.upsert({
        where: { submissionId },
        create: {
          submissionId,
          taskAchievement: dto.taskAchievement,
          coherenceCohesion: dto.coherenceCohesion,
          lexicalResource: dto.lexicalResource,
          grammarAccuracy: dto.grammarAccuracy,
          bandScore,
          feedbackText: dto.feedbackText?.trim() || null,
          reviewedById: facultyId,
          reviewedAt: new Date(),
        },
        update: {
          taskAchievement: dto.taskAchievement,
          coherenceCohesion: dto.coherenceCohesion,
          lexicalResource: dto.lexicalResource,
          grammarAccuracy: dto.grammarAccuracy,
          bandScore,
          feedbackText: dto.feedbackText?.trim() || null,
          reviewedById: facultyId,
          reviewedAt: new Date(),
        },
      });

      await this.applyAttemptBand(tx, submission.attemptId);
      // A mock's Writing result is announced once, with the rest of the mock, when it is released
      // (MockReleaseService), not part by part as faculty score.
      const owner = await tx.testAttempt.findUniqueOrThrow({
        where: { id: submission.attemptId },
        select: { mockTestId: true, studentId: true },
      });
      mockOwner = owner.mockTestId ? { mockTestId: owner.mockTestId, studentId: owner.studentId } : null;
      if (!mockOwner) await this.notifyStudent(tx, submission, bandScore);

      await tx.auditLog.create({
        data: {
          actorId: facultyId,
          action: 'writing.score',
          target: submissionId,
          metadata: {
            bandScore,
            taskType: submission.taskType,
            attemptId: submission.attemptId,
          },
        },
      });

      return score;
    });

    const fresh = await this.loadSubmission(submissionId);
    const studentEmail = fresh.student.email;
    const part = fresh.taskType === WritingTaskType.task2 ? 'Part 2' : 'Part 1';
    const owner = mockOwner as { mockTestId: string; studentId: string } | null;
    if (owner) {
      if (this.release) {
        await this.release.evaluateForStudent(owner.mockTestId, owner.studentId).catch((err) =>
          this.logger.error('Release check failed', err instanceof Error ? err.stack : undefined),
        );
      }
    } else {
      void this.mail.send({
        to: studentEmail,
        subject: `Writing ${part} reviewed — Band ${bandScore.toFixed(1)}`,
        text: `Your Writing ${part} has been reviewed. Band ${bandScore.toFixed(1)}. Open results: ${(process.env.WEB_APP_URL ?? 'http://localhost:3000')}/student/results`,
      });
    }
    return {
      ...this.serializeSubmission(fresh, true),
      savedBandScore: toNumber(result.bandScore),
    };
  }

  /**
   * Called inside the transaction that finalizes a writing attempt: creates the
   * task submissions and auto-assigns the least-loaded active faculty member.
   * Database writes only, so they commit or roll back together with the attempt
   * closing — a student can never see "submitted" while faculty received nothing.
   * Reviewer notifications, email and AI evaluation are sent afterwards by
   * `notifyReviewers`, once the transaction has committed.
   */
  async createSubmissionsForAttempt(
    attemptId: string,
    tx?: Prisma.TransactionClient,
  ) {
    const db = tx ?? this.prisma;
    const attempt = await db.testAttempt.findUnique({
      where: { id: attemptId },
      include: {
        paper: {
          include: { writingPrompts: { orderBy: { taskType: 'asc' } } },
        },
      },
    });
    if (!attempt) return [];
    if (
      attempt.paper.skill !== PaperSkill.writing &&
      attempt.paper.skill !== PaperSkill.writing_task1 &&
      attempt.paper.skill !== PaperSkill.writing_task2
    ) {
      return [];
    }

    const essays = parseEssays(attempt.essayText, attempt.paper.skill);
    const facultyId = await this.pickFacultyId(db);

    const taskTypes: WritingTaskType[] =
      attempt.paper.skill === PaperSkill.writing
        ? [WritingTaskType.task1, WritingTaskType.task2]
        : attempt.paper.skill === PaperSkill.writing_task2
          ? [WritingTaskType.task2]
          : [WritingTaskType.task1];

    // Prefer prompts on the paper when present.
    const fromPrompts = attempt.paper.writingPrompts.map((p) => p.taskType);
    const types = fromPrompts.length ? fromPrompts : taskTypes;

    const created = [];
    for (const taskType of types) {
      const key = taskType === WritingTaskType.task2 ? 'task2' : 'task1';
      const essayText = essays[key] || '';
      const wordCount = countWords(essayText);

      const row = await db.writingSubmission.upsert({
        where: {
          attemptId_taskType: { attemptId, taskType },
        },
        create: {
          attemptId,
          studentId: attempt.studentId,
          taskType,
          essayText,
          wordCount,
          status: WritingSubmissionStatus.pending,
          assignedFacultyId: facultyId,
          submittedAt: attempt.submittedAt ?? new Date(),
        },
        update: {
          essayText,
          wordCount,
          submittedAt: attempt.submittedAt ?? new Date(),
          // Keep existing assignment/status if already claimed or reviewed.
        },
      });
      created.push(row);
    }

    if (attempt.mockTestId) {
      await db.mockTestAssignment.updateMany({
        where: {
          mockTestId: attempt.mockTestId,
          studentId: attempt.studentId,
        },
        data: {
          writingReviewStatus: WritingReviewStatus.pending,
          status: 'in_progress',
        },
      });
    }

    return created;
  }

  /**
   * Best-effort follow-ups for freshly created submissions: kick off the AI
   * evaluation and tell the assigned reviewer. Call after the creating
   * transaction has committed; failures here never undo a submission.
   */
  async notifyReviewers(
    submissions: Array<{
      id: string;
      attemptId: string;
      taskType: WritingTaskType;
      assignedFacultyId: string | null;
    }>,
  ) {
    for (const row of submissions) {
      // Trigger AI Evaluation in background
      this.aiEval.evaluateSubmission(row.id).catch(() => {
        /* error logged inside AiEvalService */
      });

      const facultyId = row.assignedFacultyId;
      if (!facultyId) continue;
      try {
        const facultyUser = await this.prisma.user.findUnique({
          where: { id: facultyId },
          select: { email: true, fullName: true },
        });
        if (!facultyUser) continue;
        const part = row.taskType === WritingTaskType.task2 ? 'Part 2' : 'Part 1';
        await this.prisma.notification.create({
          data: {
            userId: facultyId,
            type: NotificationType.general,
            title: 'New writing review assigned',
            message: `Writing ${part} submission from student is ready for your review.`,
            linkUrl: `/faculty/reviews/${row.id}`,
            metadata: {
              submissionId: row.id,
              attemptId: row.attemptId,
              taskType: row.taskType,
            },
          },
        });

        const appUrl = process.env.WEB_APP_URL ?? 'http://localhost:3000';
        await this.mail.send({
          to: facultyUser.email,
          subject: `Writing submission assigned for review: ${part}`,
          text: `Hi ${facultyUser.fullName},\n\nA new Writing ${part} submission is assigned to you for review.\n\nGrade essay here:\n${appUrl}/faculty/reviews/${row.id}\n`,
        });
      } catch {
        // Non-blocking notification error
      }
    }
  }

  private async pickFacultyId(
    db: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<string | null> {
    const faculty = await db.user.findMany({
      where: { role: UserRole.faculty, status: UserStatus.active },
      select: { id: true },
    });
    if (!faculty.length) return null;

    const open = await db.writingSubmission.groupBy({
      by: ['assignedFacultyId'],
      where: {
        assignedFacultyId: { in: faculty.map((f) => f.id) },
        status: {
          in: [WritingSubmissionStatus.pending, WritingSubmissionStatus.in_review],
        },
      },
      _count: { _all: true },
    });
    const load = new Map(open.map((row) => [row.assignedFacultyId!, row._count._all]));
    faculty.sort(
      (a, b) => (load.get(a.id) ?? 0) - (load.get(b.id) ?? 0) || a.id.localeCompare(b.id),
    );
    return faculty[0]?.id ?? null;
  }

  /**
   * The official Writing band of an attempt: Task 1 counts one third and Task 2 two thirds
   * (a score out of 3 plus a score out of 6), and it is only written once faculty has reviewed
   * every task. An AI estimate is shown to the student as an estimate, never as this band.
   */
  private async applyAttemptBand(
    tx: Prisma.TransactionClient,
    attemptId: string,
  ) {
    const siblings = await tx.writingSubmission.findMany({
      where: { attemptId },
      include: { score: true },
    });
    if (!siblings.length) return;

    const allReviewed = siblings.every(
      (s) => s.status === WritingSubmissionStatus.reviewed && s.score?.bandScore != null,
    );

    const writingBand = allReviewed
      ? writingBandFromTasks(
          siblings.map((s) => ({ taskType: s.taskType, band: toNumber(s.score!.bandScore) as number })),
        )
      : null;

    if (writingBand != null) {
      await tx.testAttempt.update({
        where: { id: attemptId },
        data: { bandScore: writingBand },
      });
    }

    const attempt = await tx.testAttempt.findUniqueOrThrow({ where: { id: attemptId } });

    if (attempt.mockTestId) {
      const assignment = await tx.mockTestAssignment.findUnique({
        where: {
          mockTestId_studentId: {
            mockTestId: attempt.mockTestId,
            studentId: attempt.studentId,
          },
        },
        include: {
          mockTest: {
            select: {
              readingPaperId: true,
              listeningPaperId: true,
              writingPaperId: true,
            },
          },
        },
      });
      if (!assignment) return;

      const nextReading = toNumber(assignment.readingBandScore);
      const nextListening = toNumber(assignment.listeningBandScore);
      const mock = assignment.mockTest;
      const readingDone = !mock.readingPaperId || nextReading != null;
      const listeningDone = !mock.listeningPaperId || nextListening != null;
      const writingConfigured = Boolean(mock.writingPaperId);

      const data: Prisma.MockTestAssignmentUpdateInput = {
        writingReviewStatus: allReviewed
          ? WritingReviewStatus.completed
          : WritingReviewStatus.pending,
      };

      // After a result has been released the stored band is changed only by the release service,
      // which compares it with the new one, tells the student ("updated") and records it. Writing it
      // here first made that comparison see no change, so the student was never told.
      if (writingBand != null && assignment.resultsReleasedAt == null) {
        data.writingBandScore = writingBand;
        data.writingBandSource = 'faculty';
        if (writingConfigured && readingDone && listeningDone) {
          const allBands = [nextReading, nextListening, writingBand].filter(
            (score): score is number => score != null,
          );
          if (allBands.length) {
            data.overallBandScore = averageIeltsBands(allBands);
          }
          data.status = 'completed';
          data.submittedAt = assignment.submittedAt ?? new Date();
        }
      }

      await tx.mockTestAssignment.update({
        where: { id: assignment.id },
        data,
      });
    }
  }

  private async notifyStudent(
    tx: Prisma.TransactionClient,
    submission: { id: string; studentId: string; taskType: WritingTaskType; attemptId: string },
    bandScore: number,
  ) {
    const part = submission.taskType === WritingTaskType.task2 ? 'Part 2' : 'Part 1';
    await tx.notification.create({
      data: {
        userId: submission.studentId,
        type: NotificationType.writing_reviewed,
        title: `Writing ${part} reviewed`,
        message: `Your Writing ${part} has been reviewed — Band ${bandScore.toFixed(1)}.`,
        linkUrl: '/student/results',
        metadata: {
          submissionId: submission.id,
          attemptId: submission.attemptId,
          taskType: submission.taskType,
          bandScore,
        },
      },
    });
  }

  private readonly submissionInclude = {
    student: { select: { id: true, fullName: true, email: true } },
    assignedFaculty: { select: { id: true, fullName: true } },
    score: true,
    aiEvaluation: true,
    attempt: {
      select: {
        id: true,
        mockTestId: true,
        lateSyncedAt: true,
        paper: {
          select: {
            id: true,
            title: true,
            skill: true,
            writingPrompts: {
              orderBy: { taskType: 'asc' as const },
              select: {
                taskType: true,
                promptText: true,
                chartImageUrl: true,
                minWordCount: true,
              },
            },
          },
        },
      },
    },
  } satisfies Prisma.WritingSubmissionInclude;

  private async loadSubmission(submissionId: string) {
    const row = await this.prisma.writingSubmission.findUnique({
      where: { id: submissionId },
      include: this.submissionInclude,
    });
    if (!row) throw new NotFoundException('Writing submission not found');
    return row;
  }

  private assertCanView(
    facultyId: string,
    row: { assignedFacultyId: string | null; status: WritingSubmissionStatus },
  ) {
    if (row.assignedFacultyId === facultyId) return;
    if (
      row.status === WritingSubmissionStatus.pending &&
      row.assignedFacultyId == null
    ) {
      return;
    }
    if (
      row.status === WritingSubmissionStatus.pending &&
      row.assignedFacultyId !== facultyId
    ) {
      // Still allow viewing pending assigned to someone else so faculty can coordinate;
      // claiming will still enforce ownership for in_review.
      return;
    }
    if (row.assignedFacultyId && row.assignedFacultyId !== facultyId) {
      throw new ForbiddenException('This submission is assigned to another faculty member');
    }
  }

  private serializeSubmission(
    row: any,
    includeEssay = false,
  ) {
    const prompt =
      row.attempt.paper.writingPrompts?.find((p: any) => p.taskType === row.taskType) ??
      null;

    return {
      id: row.id,
      attemptId: row.attemptId,
      studentId: row.studentId,
      taskType: row.taskType,
      wordCount: row.wordCount,
      status: row.status,
      assignedFacultyId: row.assignedFacultyId,
      submittedAt: row.submittedAt,
      student: row.student,
      assignedFaculty: row.assignedFaculty,
      paper: {
        id: row.attempt.paper.id,
        title: row.attempt.paper.title,
        skill: row.attempt.paper.skill,
      },
      mockTestId: row.attempt.mockTestId,
      // Set when the essay was written offline and reached the server after the deadline.
      attemptLateSyncedAt: row.attempt.lateSyncedAt ?? null,
      prompt: prompt
        ? {
            taskType: prompt.taskType,
            promptText: prompt.promptText,
            chartImageUrl: prompt.chartImageUrl,
            minWordCount: prompt.minWordCount,
          }
        : null,
      essayText: includeEssay ? row.essayText : undefined,
      score: row.score
        ? {
            taskAchievement: toNumber(row.score.taskAchievement),
            coherenceCohesion: toNumber(row.score.coherenceCohesion),
            lexicalResource: toNumber(row.score.lexicalResource),
            grammarAccuracy: toNumber(row.score.grammarAccuracy),
            bandScore: toNumber(row.score.bandScore),
            feedbackText: row.score.feedbackText,
            reviewedAt: row.score.reviewedAt,
          }
        : null,
      aiEvaluation: row.aiEvaluation
        ? {
            id: row.aiEvaluation.id,
            status: row.aiEvaluation.status,
            taskAchievement: toNumber(row.aiEvaluation.taskAchievement),
            coherenceCohesion: toNumber(row.aiEvaluation.coherenceCohesion),
            lexicalResource: toNumber(row.aiEvaluation.lexicalResource),
            grammarAccuracy: toNumber(row.aiEvaluation.grammarAccuracy),
            overallBand: toNumber(row.aiEvaluation.overallBand),
            generalFeedback: row.aiEvaluation.generalFeedback,
            strengths: row.aiEvaluation.strengths,
            weaknesses: row.aiEvaluation.weaknesses,
            annotations: row.aiEvaluation.annotations,
            rewrittenEssay: row.aiEvaluation.rewrittenEssay,
            modelUsed: row.aiEvaluation.modelUsed,
          }
        : null,
    };
  }
}
