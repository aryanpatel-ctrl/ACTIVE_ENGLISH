import { Injectable } from '@nestjs/common';
import { MockTestStatus, PaperSkill } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminOverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const [
      userGroups,
      paperGroups,
      mockGroups,
      recentAuditEvents,
      assignmentStats,
      pendingWriting,
      liveMocks,
    ] = await Promise.all([
      this.prisma.user.groupBy({
        by: ['role', 'status'],
        _count: { _all: true },
      }),
      this.prisma.paper.groupBy({
        by: ['skill', 'status'],
        _count: { _all: true },
      }),
      this.prisma.mockTest.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: {
          actor: {
            select: { id: true, email: true, fullName: true, role: true },
          },
        },
      }),
      this.prisma.mockTestAssignment.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.mockTestAssignment.count({
        where: { writingReviewStatus: 'pending' },
      }),
      this.prisma.mockTest.findMany({
        where: { status: { in: ['live', 'completed', 'scheduled'] } },
        orderBy: { updatedAt: 'desc' },
        take: 6,
        select: {
          id: true,
          title: true,
          status: true,
          scheduledLaunchAt: true,
          updatedAt: true,
          _count: { select: { assignments: true } },
          assignments: {
            select: {
              status: true,
              readingBandScore: true,
              listeningBandScore: true,
              writingBandScore: true,
              overallBandScore: true,
              writingReviewStatus: true,
            },
          },
        },
      }),
    ]);

    const userCount = (role?: 'student' | 'faculty', status?: 'active') =>
      userGroups
        .filter(
          (group) =>
            (role === undefined || group.role === role) &&
            (status === undefined || group.status === status),
        )
        .reduce((sum, group) => sum + group._count._all, 0);

    const paperCount = (skill?: PaperSkill, publishedOnly = false) =>
      paperGroups
        .filter(
          (group) =>
            (skill === undefined || group.skill === skill) &&
            (!publishedOnly || group.status === 'published'),
        )
        .reduce((sum, group) => sum + group._count._all, 0);

    const mockCounts = Object.fromEntries(
      Object.values(MockTestStatus).map((status) => [status, 0]),
    ) as Record<MockTestStatus, number>;
    for (const group of mockGroups) {
      mockCounts[group.status] = group._count._all;
    }
    const skillCounts = (skill: PaperSkill) => ({
      total: paperCount(skill),
      published: paperCount(skill, true),
    });

    const assignmentTotals = {
      not_started: 0,
      in_progress: 0,
      completed: 0,
      total: 0,
    };
    for (const group of assignmentStats) {
      assignmentTotals[group.status] = group._count._all;
      assignmentTotals.total += group._count._all;
    }

    const avg = (values: number[]) =>
      values.length
        ? Math.round(
            (values.reduce((sum, value) => sum + value, 0) / values.length) * 10,
          ) / 10
        : null;

    const mockAnalytics = liveMocks.map((mock) => {
      const assignments = mock.assignments;
      const completed = assignments.filter((row) => row.status === 'completed').length;
      const assigned = assignments.length;
      const pendingReviews = assignments.filter(
        (row) => row.writingReviewStatus === 'pending',
      ).length;
      return {
        id: mock.id,
        title: mock.title,
        status: mock.status,
        scheduledLaunchAt: mock.scheduledLaunchAt,
        updatedAt: mock.updatedAt,
        assigned,
        completed,
        completionRate: assigned === 0 ? 0 : Math.round((completed / assigned) * 100),
        pendingWritingReviews: pendingReviews,
        averageOverall: avg(
          assignments
            .map((row) =>
              row.overallBandScore == null ? null : Number(row.overallBandScore),
            )
            .filter((score): score is number => score != null),
        ),
        averageReading: avg(
          assignments
            .map((row) =>
              row.readingBandScore == null ? null : Number(row.readingBandScore),
            )
            .filter((score): score is number => score != null),
        ),
        averageListening: avg(
          assignments
            .map((row) =>
              row.listeningBandScore == null
                ? null
                : Number(row.listeningBandScore),
            )
            .filter((score): score is number => score != null),
        ),
        averageWriting: avg(
          assignments
            .map((row) =>
              row.writingBandScore == null ? null : Number(row.writingBandScore),
            )
            .filter((score): score is number => score != null),
        ),
      };
    });

    return {
      users: {
        total: userCount(),
        active: userCount(undefined, 'active'),
        students: userCount('student'),
        faculty: userCount('faculty'),
      },
      papers: {
        total: paperCount(),
        published: paperCount(undefined, true),
        bySkill: {
          reading: skillCounts('reading'),
          listening: skillCounts('listening'),
          writing: skillCounts('writing'),
          writing_task1: skillCounts('writing_task1'),
          writing_task2: skillCounts('writing_task2'),
        },
      },
      mocks: mockCounts,
      analytics: {
        assignments: assignmentTotals,
        pendingWritingReviews: pendingWriting,
        completionRate:
          assignmentTotals.total === 0
            ? 0
            : Math.round(
                (assignmentTotals.completed / assignmentTotals.total) * 100,
              ),
        recentMocks: mockAnalytics,
      },
      recentActivity: recentAuditEvents,
    };
  }

  async listAuditLogs(query: {
    page?: number;
    pageSize?: number;
    action?: string;
  }) {
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 30));
    const action = query.action?.trim();
    const where = action
      ? { action: { contains: action, mode: 'insensitive' as const } }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          actor: {
            select: { id: true, fullName: true, email: true, role: true },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      meta: {
        page,
        pageSize,
        total,
        pageCount: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  }
}
