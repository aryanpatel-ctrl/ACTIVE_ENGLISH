import { Injectable } from '@nestjs/common';
import { MockTestStatus, PaperSkill } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminOverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const [userGroups, paperGroups, mockGroups, recentAuditEvents] =
      await Promise.all([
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
          writing_task1: skillCounts('writing_task1'),
          writing_task2: skillCounts('writing_task2'),
        },
      },
      mocks: mockCounts,
      recentActivity: recentAuditEvents,
    };
  }
}
