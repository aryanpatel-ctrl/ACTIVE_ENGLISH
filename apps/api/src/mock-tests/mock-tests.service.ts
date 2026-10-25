import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  MockAssignmentStatus,
  MockTestStatus,
  NotificationType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MockReleaseService } from './mock-release.service';
import { hasRealAiProvider, mockAiBandsAllowed } from '../ai-eval/ai-provider-config';
import { MailService } from '../mail/mail.service';
import {
  AudienceMode,
  CreateMockTestDto,
} from './dto/create-mock-test.dto';
import { ListMockTestsQueryDto } from './dto/list-mock-tests-query.dto';
import { UpdateMockTestDto } from './dto/update-mock-test.dto';

const paperSummarySelect = {
  id: true,
  title: true,
  skill: true,
  status: true,
  version: true,
} as const;

const slotDefinitions = [
  { field: 'readingPaperId', relation: 'readingPaper', skill: 'reading' },
  { field: 'listeningPaperId', relation: 'listeningPaper', skill: 'listening' },
  { field: 'writingPaperId', relation: 'writingPaper', skill: 'writing' },
] as const;

type SlotField = (typeof slotDefinitions)[number]['field'];
type SlotRelation = (typeof slotDefinitions)[number]['relation'];

export type ReadinessBlocker = {
  code: string;
  message: string;
  slot?: SlotField;
};

const MAIL_CONCURRENCY = 5;

/** Runs `fn` over `items`, never more than `limit` at a time. */
async function mapWithConcurrency<T>(items: T[], limit: number, fn: (item: T) => Promise<unknown>) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

@Injectable()
export class MockTestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    // Optional so tests that build this service by hand keep working.
    @Optional() private readonly release?: MockReleaseService,
  ) {}

  async list(query: ListMockTestsQueryDto) {
    const search = query.search?.trim();
    const baseWhere: Prisma.MockTestWhereInput = {
      title: search ? { contains: search, mode: 'insensitive' } : undefined,
    };
    const where: Prisma.MockTestWhereInput = {
      ...baseWhere,
      status: query.status as MockTestStatus | undefined,
    };

    const statuses = Object.values(MockTestStatus);
    const [items, total, all, groupedCounts] = await Promise.all([
      this.prisma.mockTest.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: {
          _count: { select: { assignments: true } },
          createdBy: {
            select: { id: true, fullName: true, email: true },
          },
        },
      }),
      this.prisma.mockTest.count({ where }),
      this.prisma.mockTest.count({ where: baseWhere }),
      this.prisma.mockTest.groupBy({
        by: ['status'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const counts = Object.fromEntries([
      ['all', all],
      ...statuses.map((status) => [status, 0]),
    ]) as Record<'all' | MockTestStatus, number>;
    for (const group of groupedCounts) {
      counts[group.status] = group._count._all;
    }

    return {
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
      pageCount: Math.ceil(total / query.pageSize),
      counts,
    };
  }

  async getById(id: string) {
    const [mockTest, assignmentGroups] = await Promise.all([
      this.prisma.mockTest.findUnique({
        where: { id },
        include: {
          readingPaper: { select: paperSummarySelect },
          listeningPaper: { select: paperSummarySelect },
          writingPaper: { select: paperSummarySelect },
          createdBy: {
            select: { id: true, fullName: true, email: true },
          },
          assignments: { select: { studentId: true } },
          _count: { select: { assignments: true, testAttempts: true } },
        },
      }),
      this.prisma.mockTestAssignment.groupBy({
        by: ['status'],
        where: { mockTestId: id },
        _count: { _all: true },
      }),
    ]);
    if (!mockTest) {
      throw new NotFoundException('Mock test not found');
    }

    const assignmentStatusCounts = Object.fromEntries(
      Object.values(MockAssignmentStatus).map((status) => [status, 0]),
    ) as Record<MockAssignmentStatus, number>;
    for (const group of assignmentGroups) {
      assignmentStatusCounts[group.status] = group._count._all;
    }

    return { ...mockTest, assignmentStatusCounts };
  }

  async getResults(id: string) {
    const mockTest = await this.prisma.mockTest.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        status: true,
        scheduledLaunchAt: true,
        availableUntil: true,
        audienceMode: true,
        writingMarking: true,
        readingPaper: { select: paperSummarySelect },
        listeningPaper: { select: paperSummarySelect },
        writingPaper: { select: paperSummarySelect },
      },
    });
    if (!mockTest) {
      throw new NotFoundException('Mock test not found');
    }

    const assignments = await this.prisma.mockTestAssignment.findMany({
      where: { mockTestId: id },
      orderBy: [{ status: 'asc' }, { submittedAt: 'desc' }, { createdAt: 'asc' }],
      include: {
        student: {
          select: {
            id: true,
            fullName: true,
            email: true,
            status: true,
          },
        },
      },
    });

    const attempts = await this.prisma.testAttempt.findMany({
      where: { mockTestId: id },
      select: {
        id: true,
        studentId: true,
        status: true,
        paper: { select: { skill: true } },
      },
      orderBy: { startedAt: 'desc' },
    });

    // Counted in the database: loading every leave event row for a class of
    // students made this page slow for no reason.
    const leaveRows = await this.prisma.attemptIntegrityEvent.groupBy({
      by: ['attemptId'],
      where: {
        attempt: { mockTestId: id },
        eventType: { in: ['visibility_hidden', 'window_blur'] },
      },
      _count: { _all: true },
    });
    const leavesByAttempt = new Map(
      leaveRows.map((row) => [row.attemptId, row._count._all]),
    );

    const toNumber = (value: Prisma.Decimal | number | null | undefined) =>
      value == null ? null : Number(value);

    const students = assignments.map((assignment) => {
      const studentAttempts = attempts.filter(
        (row) => row.studentId === assignment.student.id,
      );
      const bySkill = (skill: string) =>
        studentAttempts.find((row) => row.paper.skill === skill) ?? null;
      const summarize = (row: (typeof studentAttempts)[number] | null) =>
        row
          ? {
              id: row.id,
              status: row.status,
              leaveCount: leavesByAttempt.get(row.id) ?? 0,
            }
          : null;
      return {
        assignmentId: assignment.id,
        studentId: assignment.student.id,
        fullName: assignment.student.fullName,
        email: assignment.student.email,
        accountStatus: assignment.student.status,
        status: assignment.status,
        readingBandScore: toNumber(assignment.readingBandScore),
        listeningBandScore: toNumber(assignment.listeningBandScore),
        writingBandScore: toNumber(assignment.writingBandScore),
        overallBandScore: toNumber(assignment.overallBandScore),
        writingReviewStatus: assignment.writingReviewStatus,
        writingBandSource: assignment.writingBandSource,
        resultsReleasedAt: assignment.resultsReleasedAt,
        submittedAt: assignment.submittedAt,
        attempts: {
          reading: summarize(bySkill('reading')),
          listening: summarize(bySkill('listening')),
          writing: summarize(bySkill('writing')),
        },
        integrity: {
          leaveCount: studentAttempts.reduce(
            (sum, row) => sum + (leavesByAttempt.get(row.id) ?? 0),
            0,
          ),
        },
      };
    });

    const assigned = students.length;
    const attempted = students.filter(
      (student) =>
        student.status === 'in_progress' || student.status === 'completed',
    ).length;
    const completed = students.filter(
      (student) => student.status === 'completed',
    ).length;
    const notStarted = students.filter(
      (student) => student.status === 'not_started',
    ).length;
    const inProgress = students.filter(
      (student) => student.status === 'in_progress',
    ).length;
    const pendingWritingReviews = students.filter(
      (student) => student.writingReviewStatus === 'pending',
    ).length;
    const writingReviewsCompleted = students.filter(
      (student) => student.writingReviewStatus === 'completed',
    ).length;

    const averageOf = (picker: (s: (typeof students)[number]) => number | null) => {
      const values = students
        .map(picker)
        .filter((score): score is number => typeof score === 'number');
      if (!values.length) return null;
      return Math.round((values.reduce((sum, score) => sum + score, 0) / values.length) * 10) / 10;
    };

    const averageOverall = averageOf((s) => s.overallBandScore);
    const averageReading = averageOf((s) => s.readingBandScore);
    const averageListening = averageOf((s) => s.listeningBandScore);
    const averageWriting = averageOf((s) => s.writingBandScore);

    const overallDistribution: Array<{ band: string; count: number }> = [];
    for (let tenths = 40; tenths <= 90; tenths += 5) {
      const band = tenths / 10;
      const count = students.filter(
        (student) => student.overallBandScore === band,
      ).length;
      overallDistribution.push({ band: band.toFixed(1), count });
    }

    return {
      mock: mockTest,
      summary: {
        assigned,
        attempted,
        completed,
        notStarted,
        inProgress,
        averageOverall,
        averageReading,
        averageListening,
        averageWriting,
        pendingWritingReviews,
        writingReviewsCompleted,
        resultsReleased: students.filter((student) => student.resultsReleasedAt != null).length,
        awaitingRelease: students.filter(
          (student) => student.resultsReleasedAt == null && student.status !== 'not_started',
        ).length,
        completionRate:
          assigned === 0 ? 0 : Math.round((completed / assigned) * 100),
        attemptRate:
          assigned === 0 ? 0 : Math.round((attempted / assigned) * 100),
      },
      charts: {
        statusBreakdown: [
          { name: 'Not started', key: 'not_started', count: notStarted },
          { name: 'In progress', key: 'in_progress', count: inProgress },
          { name: 'Completed', key: 'completed', count: completed },
        ],
        skillAverages: [
          { name: 'Reading', skill: 'reading', average: averageReading },
          { name: 'Listening', skill: 'listening', average: averageListening },
          { name: 'Writing', skill: 'writing', average: averageWriting },
          { name: 'Overall', skill: 'overall', average: averageOverall },
        ],
        overallDistribution,
      },
      students,
    };
  }

  /**
   * A start time that has already gone by is not a schedule: the mock would open the moment it is
   * launched, which is a different thing and should be chosen by launching it. Unchanged values are
   * left alone so an old mock can still have its other details edited.
   */
  private assertFutureSchedule(
    dto: { scheduledLaunchAt?: string | null; availableUntil?: string | null },
    existing?: { scheduledLaunchAt: Date | null; availableUntil: Date | null },
  ) {
    const graceMs = 60_000;
    const changed = (next: string | null | undefined, current: Date | null | undefined) =>
      next != null && (current == null || new Date(next).getTime() !== current.getTime());
    if (
      changed(dto.scheduledLaunchAt, existing?.scheduledLaunchAt) &&
      new Date(dto.scheduledLaunchAt as string).getTime() < Date.now() - graceMs
    ) {
      throw new BadRequestException('The start time must be in the future.');
    }
    if (
      changed(dto.availableUntil, existing?.availableUntil) &&
      new Date(dto.availableUntil as string).getTime() <= Date.now()
    ) {
      throw new BadRequestException('The closing time must be in the future.');
    }
  }

  /** Refuses AI marking when no AI evaluator is configured (outside development). */
  private assertAiMarkingPossible(writingMarking: string | undefined) {
    if (writingMarking === 'ai' && !hasRealAiProvider() && !mockAiBandsAllowed()) {
      throw new BadRequestException(
        'AI marking needs an AI provider. Set GEMINI_API_KEY (or OPENAI_API_KEY with AI_PROVIDER=openai) first, or let faculty mark Writing.',
      );
    }
  }

  async create(dto: CreateMockTestDto, actorId: string) {
    this.assertFutureSchedule(dto);
    this.assertAiMarkingPossible(dto.writingMarking);
    return this.prisma.$transaction(async (tx) => {
      await this.validatePapers(tx, dto);
      const studentIds = await this.resolveAudience(
        tx,
        dto.audienceMode,
        dto.studentIds,
      );

      const mockTest = await tx.mockTest.create({
        data: {
          title: dto.title.trim(),
          instructions: dto.instructions,
          readingPaperId: dto.readingPaperId,
          listeningPaperId: dto.listeningPaperId,
          writingPaperId: dto.writingPaperId,
          scheduledLaunchAt: dto.scheduledLaunchAt
            ? new Date(dto.scheduledLaunchAt)
            : undefined,
          availableUntil: dto.availableUntil
            ? new Date(dto.availableUntil)
            : undefined,
          createdById: actorId,
          status: 'draft',
          audienceMode: dto.audienceMode,
          writingMarking: dto.writingMarking,
          assignments: studentIds.length
            ? {
                createMany: {
                  data: studentIds.map((studentId) => ({ studentId })),
                },
              }
            : undefined,
        },
        include: { _count: { select: { assignments: true } } },
      });

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'mock_test.create',
          target: mockTest.id,
          metadata: {
            title: mockTest.title,
            audienceMode: dto.audienceMode,
            assignmentCount: studentIds.length,
          },
        },
      });

      // Students are told when the mock is launched or scheduled, not while it is a draft.
      return mockTest;
    });
  }

  async update(id: string, dto: UpdateMockTestDto, actorId: string) {
    const { mockTest, addedStudentIds } = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.mockTest.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException('Mock test not found');
      }
      if (existing.status === 'completed' || existing.status === 'cancelled') {
        throw new BadRequestException('A finished or cancelled mock test cannot be changed');
      }
      // Once the start time has passed, or anyone has sat a paper, the papers, the students and the
      // times are fixed: changing them under people who are sitting it would be unfair. Only the
      // instructions and a later closing time may change. ("Scheduled" never turns into "live" by
      // itself, so the start time is what counts, not the status.)
      const startedAlready =
        existing.status === 'live' ||
        (existing.scheduledLaunchAt != null && existing.scheduledLaunchAt.getTime() <= Date.now());
      const frozen =
        existing.status !== 'draft' &&
        (startedAlready || (await tx.testAttempt.count({ where: { mockTestId: id } })) > 0);
      if (frozen) {
        const allowed = new Set(['instructions', 'availableUntil']);
        const refused = Object.entries(dto)
          .filter(([key, value]) => value !== undefined && !allowed.has(key))
          .map(([key]) => key);
        if (refused.length) {
          throw new BadRequestException(
            `This mock has started, so ${refused.join(', ')} can no longer be changed. Only the instructions and a later closing time can. Cancel it to start again.`,
          );
        }
        if (
          dto.availableUntil &&
          (new Date(dto.availableUntil).getTime() <= Date.now() ||
            (existing.availableUntil != null &&
              new Date(dto.availableUntil).getTime() < existing.availableUntil.getTime()))
        ) {
          throw new BadRequestException('The closing time can only be moved later, and must be in the future.');
        }
      }
      this.assertFutureSchedule(dto, existing);
      if (dto.writingMarking !== undefined && dto.writingMarking !== existing.writingMarking) {
        this.assertAiMarkingPossible(dto.writingMarking);
      }

      await this.validatePapers(tx, dto);
      const audienceMode =
        dto.audienceMode ?? (dto.studentIds !== undefined ? 'selected' : undefined);
      const studentIds = audienceMode
        ? await this.resolveAudience(tx, audienceMode, dto.studentIds)
        : undefined;

      const launchAt =
        dto.scheduledLaunchAt === undefined ? existing.scheduledLaunchAt : dto.scheduledLaunchAt;
      if (dto.status === 'scheduled' && !launchAt) {
        throw new BadRequestException('A scheduled mock test needs a launch time');
      }

      // Only the students who joined or left are touched, so the assignment (and the link each
      // student was already sent) of everyone who stays is unchanged.
      let addedStudentIds: string[] = [];
      if (studentIds) {
        const current = await tx.mockTestAssignment.findMany({
          where: { mockTestId: id },
          select: { studentId: true },
        });
        const currentIds = new Set(current.map((row) => row.studentId));
        const wanted = new Set(studentIds);
        const removed = [...currentIds].filter((studentId) => !wanted.has(studentId));
        addedStudentIds = studentIds.filter((studentId) => !currentIds.has(studentId));
        if (removed.length) {
          await tx.mockTestAssignment.deleteMany({ where: { mockTestId: id, studentId: { in: removed } } });
        }
        if (addedStudentIds.length) {
          await tx.mockTestAssignment.createMany({
            data: addedStudentIds.map((studentId) => ({ mockTestId: id, studentId })),
          });
        }
      }

      const mockTest = await tx.mockTest.update({
        where: { id },
        data: {
          title: dto.title?.trim(),
          instructions: dto.instructions,
          readingPaperId: dto.readingPaperId,
          listeningPaperId: dto.listeningPaperId,
          writingPaperId: dto.writingPaperId,
          scheduledLaunchAt:
            dto.scheduledLaunchAt === undefined
              ? undefined
              : dto.scheduledLaunchAt === null
                ? null
                : new Date(dto.scheduledLaunchAt),
          availableUntil:
            dto.availableUntil === undefined
              ? undefined
              : dto.availableUntil === null
                ? null
                : new Date(dto.availableUntil),
          status: dto.status as MockTestStatus | undefined,
          writingMarking: dto.writingMarking,
          audienceMode,
        },
        include: { _count: { select: { assignments: true } } },
      });

      // Scheduling goes through the same checks as launching.
      if (dto.status === 'scheduled') {
        const readiness = await this.readiness(id, tx);
        if (!readiness.ready) {
          throw new BadRequestException({
            message: 'Mock test is not ready to be scheduled',
            blockers: readiness.blockers,
          });
        }
      }

      await tx.auditLog.create({
        data: {
          actorId,
          action: 'mock_test.update',
          target: id,
          metadata: {
            changedFields: Object.keys(dto),
            audienceMode: audienceMode ?? null,
            assignmentCount: studentIds?.length ?? null,
          },
        },
      });

      return { mockTest, addedStudentIds };
    });

    // After the commit, so the lookup sees the new assignments. A draft is not announced.
    if (mockTest.status !== 'draft' && addedStudentIds.length > 0) {
      await this.notifyAssignedStudents(mockTest.id, mockTest.title);
    }
    return mockTest;
  }

  /**
   * "Release now": gives every student who has at least one band their result without waiting for
   * the rest of the marking (for example a Writing task still with faculty). Whatever is missing is
   * shown as not given and there is no overall band. Audited per student.
   */
  async releaseNow(id: string) {
    const mock = await this.prisma.mockTest.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!mock) throw new NotFoundException('Mock test not found');
    if (mock.status === 'draft' || mock.status === 'cancelled') {
      throw new BadRequestException('This mock has no results to release.');
    }
    const rows = await this.prisma.mockTestAssignment.findMany({
      where: { mockTestId: id, resultsReleasedAt: null, status: { not: 'not_started' } },
      select: { id: true },
    });
    let released = 0;
    for (const row of rows) {
      if ((await this.release?.evaluate(row.id, { force: true })) === 'released') released += 1;
    }
    return { released, waiting: rows.length - released };
  }

  /** Mails a student their released result again. */
  async resendResult(id: string, assignmentId: string) {
    const row = await this.prisma.mockTestAssignment.findFirst({
      where: { id: assignmentId, mockTestId: id },
      select: { id: true },
    });
    if (!row) throw new NotFoundException('Assignment not found');
    const sent = (await this.release?.resend(assignmentId)) ?? false;
    if (!sent) throw new BadRequestException('This result has not been released yet.');
    return { sent: true };
  }

  async readiness(id: string, db: Prisma.TransactionClient | PrismaService = this.prisma) {
    const mockTest = await db.mockTest.findUnique({
      where: { id },
      include: {
        readingPaper: { select: paperSummarySelect },
        listeningPaper: { select: paperSummarySelect },
        writingPaper: { select: paperSummarySelect },
        _count: { select: { assignments: true } },
      },
    });
    if (!mockTest) {
      throw new NotFoundException('Mock test not found');
    }

    const blockers: ReadinessBlocker[] = [];
    const requiredForLaunch = new Set<SlotField>([
      'readingPaperId',
      'listeningPaperId',
      'writingPaperId',
    ]);

    const slots = slotDefinitions.map((definition) => {
      const paper = mockTest[definition.relation];
      const slotBlockers: ReadinessBlocker[] = [];
      const required = requiredForLaunch.has(definition.field);

      if (!paper) {
        if (required) {
          slotBlockers.push({
            code: 'missing_paper',
            message: `Missing ${definition.skill} paper`,
            slot: definition.field,
          });
        }
      } else {
        if (paper.skill !== definition.skill) {
          slotBlockers.push({
            code: 'paper_skill_mismatch',
            message: `${definition.field} must use a ${definition.skill} paper`,
            slot: definition.field,
          });
        }
        if (paper.status !== 'published') {
          slotBlockers.push({
            code: 'paper_not_published',
            message: `${definition.field} paper is not published`,
            slot: definition.field,
          });
        }
      }

      blockers.push(...slotBlockers);
      return {
        slot: definition.field,
        expectedSkill: definition.skill,
        required,
        paper,
        ready: slotBlockers.length === 0,
        blockers: slotBlockers,
      };
    });

    if (mockTest._count.assignments === 0) {
      blockers.push({
        code: 'no_assignments',
        message: 'At least one student assignment is required',
      });
    }
    if (
      mockTest.scheduledLaunchAt &&
      mockTest.availableUntil &&
      mockTest.availableUntil <= mockTest.scheduledLaunchAt
    ) {
      blockers.push({
        code: 'invalid_availability_dates',
        message: 'availableUntil must be after scheduledLaunchAt',
      });
    }

    return { ready: blockers.length === 0, blockers, slots };
  }

  async launch(id: string) {
    const readiness = await this.readiness(id);
    if (!readiness.ready) {
      throw new BadRequestException({
        message: 'Mock test is not ready to launch',
        blockers: readiness.blockers,
      });
    }

    const existing = await this.prisma.mockTest.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Mock test not found');
    }
    if (existing.status === 'live') {
      return existing;
    }
    if (existing.status === 'cancelled' || existing.status === 'completed') {
      throw new BadRequestException(
        `Cannot launch a ${existing.status} mock test`,
      );
    }

    const scheduledAt = existing.scheduledLaunchAt;
    const nextStatus: MockTestStatus =
      scheduledAt && scheduledAt.getTime() > Date.now() ? 'scheduled' : 'live';

    const mockTest = await this.prisma.mockTest.update({
      where: { id },
      data: { status: nextStatus },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId: mockTest.createdById,
        action: 'mock_test.launch',
        target: id,
        metadata: { status: mockTest.status },
      },
    });

    await this.notifyAssignedStudents(id, mockTest.title);

    return mockTest;
  }

  /**
   * Tells each assigned student about the mock, once: a student who already has this mock's
   * notification is skipped, so launching a scheduled mock again or editing the audience never
   * announces it twice.
   */
  private async notifyAssignedStudents(mockTestId: string, title: string) {
    const mockTest = await this.prisma.mockTest.findUnique({
      where: { id: mockTestId },
      select: { scheduledLaunchAt: true, availableUntil: true },
    });

    const [assignments, already] = await Promise.all([
      this.prisma.mockTestAssignment.findMany({
        where: { mockTestId },
        include: {
          student: { select: { id: true, email: true, fullName: true } },
        },
      }),
      this.prisma.notification.findMany({
        where: {
          type: NotificationType.mock_test_assigned,
          metadata: { path: ['mockTestId'], equals: mockTestId },
        },
        select: { userId: true },
      }),
    ]);
    const notified = new Set(already.map((row) => row.userId));
    const fresh = assignments.filter((row) => !notified.has(row.student.id));
    if (!fresh.length) return;

    const appUrl =
      process.env.WEB_APP_URL ?? 'http://localhost:3000';

    let timeDetails = '';
    if (mockTest?.scheduledLaunchAt) {
      timeDetails += ` Opens: ${new Date(mockTest.scheduledLaunchAt).toLocaleString()}.`;
    }
    if (mockTest?.availableUntil) {
      timeDetails += ` Launch window closes: ${new Date(mockTest.availableUntil).toLocaleString()}.`;
    }

    await this.prisma.notification.createMany({
      data: fresh.map((row) => ({
        userId: row.student.id,
        type: NotificationType.mock_test_assigned,
        title: 'Mock test assigned',
        message: `${title} has been assigned to you.${timeDetails} Reading, Listening, and Writing are required.`,
        linkUrl: `/student/mocks/${row.id}`,
        metadata: { mockTestId, assignmentId: row.id },
      })),
    });

    // A few at a time: a whole cohort at once is a burst the mail server throttles or refuses.
    await mapWithConcurrency(fresh, MAIL_CONCURRENCY, (row) =>
      this.mail.send({
        to: row.student.email,
        subject: `Mock test assigned: ${title}`,
        text: `Hi ${row.student.fullName},\n\n${title} has been assigned to you.${timeDetails}\n\nAccess your mock test portal here:\n${appUrl}/student/mocks/${row.id}\n`,
      }),
    );
  }

  async cancel(id: string, actorId: string) {
    const cancelled = await this.cancelInTransaction(id, actorId);
    await this.notifyCancelled(cancelled.id, cancelled.title);
    return cancelled;
  }

  /** Students who were told about a mock are told it is off (in the app; no email for a cancellation). */
  private async notifyCancelled(mockTestId: string, title: string) {
    const rows = await this.prisma.mockTestAssignment.findMany({
      where: { mockTestId, student: { status: 'active' } },
      select: { studentId: true },
    });
    if (!rows.length) return;
    await this.prisma.notification
      .createMany({
        data: rows.map((row) => ({
          userId: row.studentId,
          type: 'general' as const,
          title: 'Mock cancelled',
          message: `"${title}" has been cancelled. You do not need to sit it, and no result will be released.`,
          linkUrl: '/student/mocks',
        })),
      })
      .catch(() => undefined);
  }

  private async cancelInTransaction(id: string, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.mockTest.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException('Mock test not found');
      }
      if (existing.status !== 'scheduled' && existing.status !== 'live') {
        throw new BadRequestException(
          'Only scheduled or live mock tests can be cancelled',
        );
      }

      const mockTest = await tx.mockTest.update({
        where: { id },
        data: { status: 'cancelled' },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: 'mock_test.cancel',
          target: id,
          metadata: { previousStatus: existing.status },
        },
      });
      return mockTest;
    });
  }

  private async validatePapers(
    tx: Prisma.TransactionClient,
    input: Partial<Record<SlotField, string | null>>,
  ) {
    const requested = slotDefinitions.filter(
      (definition) => input[definition.field] !== undefined &&
        input[definition.field] !== null,
    );
    if (!requested.length) {
      return;
    }

    const ids = requested.map(
      (definition) => input[definition.field] as string,
    );
    const papers = await tx.paper.findMany({
      where: { id: { in: ids } },
      select: { id: true, skill: true, status: true },
    });
    const papersById = new Map(papers.map((paper) => [paper.id, paper]));

    for (const definition of requested) {
      const paperId = input[definition.field] as string;
      const paper = papersById.get(paperId);
      if (!paper) {
        throw new BadRequestException(
          `${definition.field} references a paper that does not exist`,
        );
      }
      if (paper.skill !== definition.skill) {
        throw new BadRequestException(
          `${definition.field} must reference a ${definition.skill} paper`,
        );
      }
      if (paper.status !== 'published') {
        throw new BadRequestException(
          `${definition.field} must reference a published paper`,
        );
      }
    }
  }

  private async resolveAudience(
    tx: Prisma.TransactionClient,
    audienceMode: AudienceMode,
    requestedStudentIds?: string[],
  ) {
    if (audienceMode === 'all') {
      const students = await tx.user.findMany({
        where: { role: 'student', status: 'active' },
        select: { id: true },
      });
      return students.map((student) => student.id);
    }

    const studentIds = requestedStudentIds ?? [];
    const students = await tx.user.findMany({
      where: {
        id: { in: studentIds },
        role: 'student',
        status: 'active',
      },
      select: { id: true },
    });
    if (students.length !== studentIds.length) {
      const validIds = new Set(students.map((student) => student.id));
      const invalidIds = studentIds.filter((id) => !validIds.has(id));
      throw new BadRequestException({
        message: 'Selected audience contains invalid or inactive students',
        studentIds: invalidIds,
      });
    }
    return studentIds;
  }
}
