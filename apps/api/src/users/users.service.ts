import {
  ConflictException,
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { UserRole as PrismaUserRole, UserStatus } from '@prisma/client';
import { isUserRole } from '@ielts/shared';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { BulkImportStudentsDto } from './dto/bulk-import-students.dto';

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
  constructor(private readonly prisma: PrismaService) {}

  async list(role?: string) {
    if (role && !isUserRole(role)) {
      throw new BadRequestException('Invalid role filter');
    }

    return this.prisma.user.findMany({
      where: role ? { role: role as PrismaUserRole } : undefined,
      orderBy: { createdAt: 'desc' },
      select: userSelect,
    });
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

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: dto.status === 'inactive' ? 'user.deactivate' : 'user.activate',
        target: userId,
        metadata: { email: updated.email, status: updated.status },
      },
    });

    return updated;
  }

  async bulkImportStudents(dto: BulkImportStudentsDto, actorId: string) {
    const created: Array<{ id: string; email: string; fullName: string }> = [];
    const skipped: Array<{ email: string; reason: string }> = [];

    for (const row of dto.students) {
      const email = row.email.toLowerCase().trim();
      const existing = await this.prisma.user.findUnique({ where: { email } });
      if (existing) {
        skipped.push({ email, reason: 'Email already exists' });
        continue;
      }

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
