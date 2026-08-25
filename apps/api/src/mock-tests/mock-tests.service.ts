import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  MockAssignmentStatus,
  MockTestStatus,
  PaperSkill,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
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
  { field: 'writing1PaperId', relation: 'writing1Paper', skill: 'writing_task1' },
  { field: 'writing2PaperId', relation: 'writing2Paper', skill: 'writing_task2' },
] as const;

type SlotField = (typeof slotDefinitions)[number]['field'];
type SlotRelation = (typeof slotDefinitions)[number]['relation'];

export type ReadinessBlocker = {
  code: string;
  message: string;
  slot?: SlotField;
};

@Injectable()
export class MockTestsService {
  constructor(private readonly prisma: PrismaService) {}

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
          writing1Paper: { select: paperSummarySelect },
          writing2Paper: { select: paperSummarySelect },
          createdBy: {
            select: { id: true, fullName: true, email: true },
          },
          assignments: { select: { studentId: true } },
          _count: { select: { assignments: true } },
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
        readingPaper: { select: paperSummarySelect },
        listeningPaper: { select: paperSummarySelect },
        writingPaper: { select: paperSummarySelect },
        writing1Paper: { select: paperSummarySelect },
        writing2Paper: { select: paperSummarySelect },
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

    const toNumber = (value: Prisma.Decimal | number | null | undefined) =>
      value == null ? null : Number(value);

    const students = assignments.map((assignment) => ({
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
      submittedAt: assignment.submittedAt,
    }));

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

  async create(dto: CreateMockTestDto, actorId: string) {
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
          writing1PaperId: dto.writing1PaperId,
          writing2PaperId: dto.writing2PaperId,
          scheduledLaunchAt: dto.scheduledLaunchAt
            ? new Date(dto.scheduledLaunchAt)
            : undefined,
          availableUntil: dto.availableUntil
            ? new Date(dto.availableUntil)
            : undefined,
          createdById: actorId,
          status: 'draft',
          audienceMode: dto.audienceMode,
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
      return mockTest;
    });
  }

  async update(id: string, dto: UpdateMockTestDto, actorId: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.mockTest.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundException('Mock test not found');
      }
      if (existing.status !== 'draft' && existing.status !== 'scheduled') {
        throw new BadRequestException(
          'Only draft or scheduled mock tests can be updated',
        );
      }

      await this.validatePapers(tx, dto);
      const audienceMode =
        dto.audienceMode ?? (dto.studentIds !== undefined ? 'selected' : undefined);
      const studentIds = audienceMode
        ? await this.resolveAudience(tx, audienceMode, dto.studentIds)
        : undefined;

      const mockTest = await tx.mockTest.update({
        where: { id },
        data: {
          title: dto.title?.trim(),
          instructions: dto.instructions,
          readingPaperId: dto.readingPaperId,
          listeningPaperId: dto.listeningPaperId,
          writingPaperId: dto.writingPaperId,
          writing1PaperId: dto.writing1PaperId,
          writing2PaperId: dto.writing2PaperId,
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
          audienceMode,
          ...(studentIds
            ? {
                assignments: {
                  deleteMany: {},
                  ...(studentIds.length
                    ? {
                        createMany: {
                          data: studentIds.map((studentId) => ({ studentId })),
                        },
                      }
                    : {}),
                },
              }
            : {}),
        },
        include: { _count: { select: { assignments: true } } },
      });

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
      return mockTest;
    });
  }

  async readiness(id: string) {
    const mockTest = await this.prisma.mockTest.findUnique({
      where: { id },
      include: {
        readingPaper: { select: paperSummarySelect },
        listeningPaper: { select: paperSummarySelect },
        writingPaper: { select: paperSummarySelect },
        writing1Paper: { select: paperSummarySelect },
        writing2Paper: { select: paperSummarySelect },
        _count: { select: { assignments: true } },
      },
    });
    if (!mockTest) {
      throw new NotFoundException('Mock test not found');
    }

    const blockers: ReadinessBlocker[] = [];
    // Writing is optional until Phase 4. Reading/Listening are required for launch.
    const requiredForLaunch = new Set<SlotField>([
      'readingPaperId',
      'listeningPaperId',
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

    return mockTest;
  }

  async cancel(id: string, actorId: string) {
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
