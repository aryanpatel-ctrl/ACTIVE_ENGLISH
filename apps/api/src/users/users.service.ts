import {
  ConflictException,
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { Prisma, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SessionEventsService } from '../auth/session-events.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { BulkImportStudentsDto } from './dto/bulk-import-students.dto';
import { ListUsersQueryDto } from './dto/list-users-query.dto';

const userSelect = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  status: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionEvents: SessionEventsService,
  ) {}

  async list(query: ListUsersQueryDto) {
    const search = query.search?.trim();
    const roleWhere: Prisma.UserWhereInput = { role: query.role };
    const where: Prisma.UserWhereInput = {
      ...roleWhere,
      status: query.status,
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [items, total, all, active, inactive] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { [query.sortBy]: query.sortOrder },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: userSelect,
      }),
      this.prisma.user.count({ where }),
      this.prisma.user.count({ where: roleWhere }),
      this.prisma.user.count({ where: { ...roleWhere, status: 'active' } }),
      this.prisma.user.count({ where: { ...roleWhere, status: 'inactive' } }),
    ]);

    return {
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
      pageCount: Math.ceil(total / query.pageSize),
      counts: { all, active, inactive },
    };
  }

  async getById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { ...userSelect, updatedAt: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  async create(dto: CreateUserDto, actorId: string) {
    const email = dto.email.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('Email already in use');
    }

    const passwordHash = await argon2.hash(dto.password);
    const user = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName,
        role: dto.role,
        passwordHash,
      },
      select: userSelect,
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'user.create',
        target: user.id,
        metadata: { email: user.email, role: user.role },
      },
    });

    return user;
  }

  /** Nobody is assigned a pooled essay, so the remaining faculty are told it is waiting for them. */
  private async tellFacultyAboutQueue(deactivatedId: string, count: number) {
    const faculty = await this.prisma.user.findMany({
      where: { role: 'faculty', status: 'active', id: { not: deactivatedId } },
      select: { id: true },
      take: 200,
    });
    if (!faculty.length) return;
    await this.prisma.notification
      .createMany({
        data: faculty.map((row) => ({
          userId: row.id,
          type: 'general' as const,
          title: 'Essays waiting in the shared queue',
          message: `${count} essay${count === 1 ? ' was' : 's were'} returned to the shared queue because a reviewer was deactivated. Any faculty member can pick them up.`,
          linkUrl: '/faculty/reviews',
        })),
      })
      .catch(() => undefined);
  }

  async updateStatus(userId: string, dto: UpdateUserStatusDto, actorId: string) {
    if (userId === actorId) {
      throw new ForbiddenException('You cannot change your own status');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.role === 'admin') {
      throw new ForbiddenException('Admin accounts cannot be deactivated here');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { status: dto.status as UserStatus },
      select: userSelect,
    });

    // Kick active sessions immediately: revoke refresh tokens + push logout
    // to any open browser tab via Redis → SSE (no polling).
    if (dto.status === 'inactive') {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.sessionEvents.forceLogout(userId);
    }

    // A reviewer who can no longer sign in must not keep essays that only they could score: every
    // task assigned to them that is still open goes back to the shared queue, where any active
    // faculty member can pick it up. (Scored essays keep their reviewer.) Without this the
    // student's Writing result, and the mock result with it, would wait for ever.
    // Done AFTER the sessions are dropped: their cached sign-in lasts a few seconds, and until it is
    // forgotten they could still claim an essay that was just put back.
    let returnedToQueue = 0;
    if (dto.status === 'inactive' && user.role === 'faculty') {
      const open = await this.prisma.writingSubmission.updateMany({
        where: { assignedFacultyId: userId, status: { in: ['pending', 'in_review'] } },
        data: { assignedFacultyId: null, status: 'pending' },
      });
      returnedToQueue = open.count;
      if (returnedToQueue > 0) await this.tellFacultyAboutQueue(userId, returnedToQueue);
    }

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: dto.status === 'inactive' ? 'user.deactivate' : 'user.activate',
        target: userId,
        metadata: {
          email: updated.email,
          status: updated.status,
          sessionsRevoked: dto.status === 'inactive',
          essaysReturnedToQueue: returnedToQueue,
        },
      },
    });

    return updated;
  }

  async bulkImportStudents(dto: BulkImportStudentsDto, actorId: string) {
    const created: Array<{ id: string; email: string; fullName: string }> = [];
    const skipped: Array<{ email: string; reason: string }> = [];

    const seen = new Set<string>();
    for (const row of dto.students) {
      const email = row.email.toLowerCase().trim();
      // The same address twice in one file, or one that already has an account, is skipped and
      // reported, never an error that stops the rest of the file.
      if (seen.has(email)) {
        skipped.push({ email, reason: 'Listed more than once in this file' });
        continue;
      }
      seen.add(email);
      const existing = await this.prisma.user.findUnique({ where: { email } });
      if (existing) {
        skipped.push({ email, reason: 'Email already exists' });
        continue;
      }

      try {
        const passwordHash = await argon2.hash(row.password);
        const user = await this.prisma.user.create({
          data: {
            email,
            fullName: row.fullName.trim(),
            role: 'student',
            passwordHash,
          },
          select: { id: true, email: true, fullName: true },
        });
        created.push(user);
      } catch (err) {
        // Someone else created the same address between the check and the insert.
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          skipped.push({ email, reason: 'Email already exists' });
          continue;
        }
        throw err;
      }
    }

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: 'user.bulk_import_students',
        target: null,
        metadata: {
          createdCount: created.length,
          skippedCount: skipped.length,
          createdEmails: created.map((u) => u.email),
        },
      },
    });

    return { created, skipped };
  }
}
