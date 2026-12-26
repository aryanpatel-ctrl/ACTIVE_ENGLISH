import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UsersService } from '../src/users/users.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const forcedLogouts: string[] = [];
const sessionEvents = {
  forceLogout: async (userId: string) => {
    forcedLogouts.push(userId);
  },
} as never;

const service = new UsersService(prisma as never, sessionEvents);

async function seedUser(role: 'admin' | 'faculty' | 'student', over: Record<string, unknown> = {}) {
  return prisma.user.create({
    data: {
      email: `${role}-${randomUUID()}@test.local`,
      passwordHash: await argon2.hash('Seeded1!'),
      fullName: `Seeded ${role}`,
      role,
      status: 'active',
      ...over,
    },
  });
}

beforeAll(async () => {
  await prisma.$connect();
});
afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await truncateAll(prisma as never);
  forcedLogouts.length = 0;
});

describe('UsersService.create', () => {
  it('provisions a user, hashes the password and never returns it', async () => {
    const admin = await seedUser('admin');

    const created = await service.create(
      {
        email: 'New.Student@Test.Local',
        fullName: 'New Student',
        role: 'student',
        password: 'Provision1!',
      } as never,
      admin.id,
    );

    expect(created.email).toBe('new.student@test.local'); // normalised
    expect(JSON.stringify(created)).not.toContain('Provision1!');
    expect(JSON.stringify(created)).not.toContain('passwordHash');

    const row = await prisma.user.findUniqueOrThrow({
      where: { email: 'new.student@test.local' },
    });
    expect(row.passwordHash).not.toBe('Provision1!');
    expect(await argon2.verify(row.passwordHash, 'Provision1!')).toBe(true);
  });

  it('records who provisioned the account', async () => {
    const admin = await seedUser('admin');
    const created = await service.create(
      { email: 'audited@test.local', fullName: 'Audited', role: 'student', password: 'Provision1!' } as never,
      admin.id,
    );

    const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'user.create' } });
    expect(log.actorId).toBe(admin.id);
    expect(log.target).toBe(created.id);
  });

  it('rejects a duplicate address regardless of case', async () => {
    const admin = await seedUser('admin');
    await service.create(
      { email: 'dupe@test.local', fullName: 'First', role: 'student', password: 'Provision1!' } as never,
      admin.id,
    );

    await expect(
      service.create(
        { email: 'DUPE@test.local', fullName: 'Second', role: 'student', password: 'Provision1!' } as never,
        admin.id,
      ),
    ).rejects.toThrow(/already in use/);
  });
});

describe('UsersService.updateStatus', () => {
  it('deactivating revokes sessions and kicks open tabs', async () => {
    const admin = await seedUser('admin');
    const student = await seedUser('student');

    await prisma.refreshToken.createMany({
      data: [
        { userId: student.id, tokenHash: 'a'.repeat(64), expiresAt: new Date(Date.now() + 86_400_000) },
        { userId: student.id, tokenHash: 'b'.repeat(64), expiresAt: new Date(Date.now() + 86_400_000) },
      ],
    });

    await service.updateStatus(student.id, { status: 'inactive' } as never, admin.id);

    const live = await prisma.refreshToken.count({
      where: { userId: student.id, revokedAt: null },
    });
    expect(live).toBe(0);
    // Revoking alone would leave an open tab working until its access token
    // expired; the push is what actually ends the session.
    expect(forcedLogouts).toEqual([student.id]);
  });

  it('reactivating does not revoke anything', async () => {
    const admin = await seedUser('admin');
    const student = await seedUser('student', { status: 'inactive' });

    await service.updateStatus(student.id, { status: 'active' } as never, admin.id);

    expect(forcedLogouts).toEqual([]);
    const row = await prisma.user.findUniqueOrThrow({ where: { id: student.id } });
    expect(row.status).toBe('active');
  });

  it('refuses to let an admin lock themselves out', async () => {
    const admin = await seedUser('admin');
    await expect(
      service.updateStatus(admin.id, { status: 'inactive' } as never, admin.id),
    ).rejects.toThrow(/your own status/);
  });

  it('refuses to deactivate another admin here', async () => {
    const admin = await seedUser('admin');
    const other = await seedUser('admin');
    await expect(
      service.updateStatus(other.id, { status: 'inactive' } as never, admin.id),
    ).rejects.toThrow(/Admin accounts cannot be deactivated/);
  });

  it('404s on an unknown user', async () => {
    const admin = await seedUser('admin');
    await expect(
      service.updateStatus(randomUUID(), { status: 'inactive' } as never, admin.id),
    ).rejects.toThrow(/not found/i);
  });
});

describe('UsersService.bulkImportStudents', () => {
  it('creates new students and skips ones that already exist', async () => {
    const admin = await seedUser('admin');
    await service.create(
      { email: 'taken@test.local', fullName: 'Taken', role: 'student', password: 'Provision1!' } as never,
      admin.id,
    );

    const out = await service.bulkImportStudents(
      {
        students: [
          { email: '  Fresh@Test.Local ', fullName: '  Fresh Student  ', password: 'Import1!' },
          { email: 'taken@test.local', fullName: 'Duplicate', password: 'Import1!' },
        ],
      } as never,
      admin.id,
    );

    expect(out.created).toHaveLength(1);
    expect(out.created[0].email).toBe('fresh@test.local');
    expect(out.created[0].fullName).toBe('Fresh Student'); // trimmed
    expect(out.skipped).toEqual([
      { email: 'taken@test.local', reason: 'Email already exists' },
    ]);
  });

  it('always imports as student, never a privileged role', async () => {
    const admin = await seedUser('admin');
    await service.bulkImportStudents(
      {
        students: [
          // A role smuggled into the payload must be ignored.
          { email: 'sneaky@test.local', fullName: 'Sneaky', password: 'Import1!', role: 'admin' },
        ],
      } as never,
      admin.id,
    );

    const row = await prisma.user.findUniqueOrThrow({ where: { email: 'sneaky@test.local' } });
    expect(row.role).toBe('student');
  });

  it('one bad row does not abort the rest of the import', async () => {
    const admin = await seedUser('admin');
    await service.create(
      { email: 'exists@test.local', fullName: 'Exists', role: 'student', password: 'Provision1!' } as never,
      admin.id,
    );

    const out = await service.bulkImportStudents(
      {
        students: [
          { email: 'one@test.local', fullName: 'One', password: 'Import1!' },
          { email: 'exists@test.local', fullName: 'Clash', password: 'Import1!' },
          { email: 'two@test.local', fullName: 'Two', password: 'Import1!' },
        ],
      } as never,
      admin.id,
    );

    expect(out.created.map((c) => c.email)).toEqual(['one@test.local', 'two@test.local']);
    expect(out.skipped).toHaveLength(1);
  });
});

describe('UsersService.list', () => {
  it('filters by role and never leaks password hashes', async () => {
    await seedUser('admin');
    await seedUser('faculty');
    await seedUser('student');

    const out = await service.list({
      role: 'student',
      page: 1,
      pageSize: 20,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    } as never);

    const serialised = JSON.stringify(out);
    expect(serialised).not.toContain('passwordHash');
    expect(serialised).not.toContain('$argon2');
  });

  it('paginates', async () => {
    for (let i = 0; i < 5; i++) await seedUser('student');

    const page1 = await service.list({
      role: 'student', page: 1, pageSize: 2, sortBy: 'createdAt', sortOrder: 'asc',
    } as never);
    const page2 = await service.list({
      role: 'student', page: 2, pageSize: 2, sortBy: 'createdAt', sortOrder: 'asc',
    } as never);

    const ids1 = (page1 as { items: Array<{ id: string }> }).items.map((u) => u.id);
    const ids2 = (page2 as { items: Array<{ id: string }> }).items.map((u) => u.id);

    expect(ids1).toHaveLength(2);
    expect(ids2).toHaveLength(2);
    expect(ids1.some((id) => ids2.includes(id))).toBe(false);
  });
});

describe('deactivating a faculty member', () => {
  it('puts their open essays back in the shared queue, and keeps the ones already scored', async () => {
    const admin = await seedUser('admin');
    const teacher = await seedUser('faculty');
    const student = await seedUser('student');
    const paper = await prisma.paper.create({ data: { skill: 'writing', title: 'W', status: 'published' } });
    const attempt = await prisma.testAttempt.create({
      data: { studentId: student.id, paperId: paper.id, durationSeconds: 3600, serverDeadline: new Date(), status: 'submitted' },
    });
    const make = (taskType: 'task1' | 'task2', status: 'pending' | 'in_review' | 'reviewed') =>
      prisma.writingSubmission.create({
        data: { attemptId: attempt.id, studentId: student.id, taskType, essayText: 'x', wordCount: 1, status, assignedFacultyId: teacher.id },
      });
    const pending = await make('task1', 'pending');
    const reviewing = await make('task2', 'in_review');
    const otherAttempt = await prisma.testAttempt.create({
      data: { studentId: student.id, paperId: paper.id, durationSeconds: 3600, serverDeadline: new Date(), status: 'submitted' },
    });
    const done = await prisma.writingSubmission.create({
      data: { attemptId: otherAttempt.id, studentId: student.id, taskType: 'task1', essayText: 'x', wordCount: 1, status: 'reviewed', assignedFacultyId: teacher.id },
    });

    await service.updateStatus(teacher.id, { status: 'inactive' } as never, admin.id);

    const rows = await prisma.writingSubmission.findMany({ where: { id: { in: [pending.id, reviewing.id, done.id] } } });
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    expect(byId[pending.id]).toMatchObject({ assignedFacultyId: null, status: 'pending' });
    expect(byId[reviewing.id]).toMatchObject({ assignedFacultyId: null, status: 'pending' });
    expect(byId[done.id]).toMatchObject({ assignedFacultyId: teacher.id, status: 'reviewed' });
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'user.deactivate', target: teacher.id } });
    expect((audit.metadata as any).essaysReturnedToQueue).toBe(2);
  });

  it('tells the other faculty the essays are waiting, and does not return them before the session is dropped', async () => {
    const admin = await seedUser('admin');
    const teacher = await seedUser('faculty');
    const colleague = await seedUser('faculty');
    const student = await seedUser('student');
    const paper = await prisma.paper.create({ data: { skill: 'writing', title: 'W', status: 'published' } });
    const attempt = await prisma.testAttempt.create({
      data: { studentId: student.id, paperId: paper.id, durationSeconds: 3600, serverDeadline: new Date(), status: 'submitted' },
    });
    const sub = await prisma.writingSubmission.create({
      data: { attemptId: attempt.id, studentId: student.id, taskType: 'task1', essayText: 'x', wordCount: 1, status: 'pending', assignedFacultyId: teacher.id },
    });
    // At the moment the session is dropped, the essay must still be assigned: it is returned after.
    let assignedWhenSessionDropped: string | null | undefined;
    const spy = new UsersService(prisma as never, {
      forceLogout: async () => {
        assignedWhenSessionDropped = (await prisma.writingSubmission.findUniqueOrThrow({ where: { id: sub.id } })).assignedFacultyId;
      },
    } as never);
    await spy.updateStatus(teacher.id, { status: 'inactive' } as never, admin.id);
    expect(assignedWhenSessionDropped).toBe(teacher.id);
    expect((await prisma.writingSubmission.findUniqueOrThrow({ where: { id: sub.id } })).assignedFacultyId).toBeNull();

    const notices = await prisma.notification.findMany({ where: { title: 'Essays waiting in the shared queue' } });
    expect(notices.map((n) => n.userId)).toEqual([colleague.id]);
    expect(notices[0].message).toContain('1 essay was returned');
  });

  it('a student deactivation touches no essays', async () => {
    const admin = await seedUser('admin');
    const student = await seedUser('student');
    await service.updateStatus(student.id, { status: 'inactive' } as never, admin.id);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'user.deactivate', target: student.id } });
    expect((audit.metadata as any).essaysReturnedToQueue).toBe(0);
  });
});

describe('bulk import of students', () => {
  it('adds the new ones, skips an existing account and an address listed twice, and records it', async () => {
    const admin = await seedUser('admin');
    const existing = await seedUser('student');
    const result = await service.bulkImportStudents(
      {
        students: [
          { fullName: 'New One', email: 'import-one@test.local', password: 'Import-Pass-1!' },
          { fullName: 'Old One', email: existing.email.toUpperCase(), password: 'Import-Pass-2!' },
          { fullName: 'New One Again', email: 'IMPORT-ONE@test.local', password: 'Import-Pass-3!' },
          { fullName: 'New Two', email: 'import-two@test.local', password: 'Import-Pass-4!' },
        ],
      } as never,
      admin.id,
    );
    expect(result.created.map((u) => u.email).sort()).toEqual(['import-one@test.local', 'import-two@test.local']);
    expect(result.skipped.map((s) => s.reason)).toEqual(['Email already exists', 'Listed more than once in this file']);
    expect(await prisma.user.count({ where: { email: { startsWith: 'import-' } } })).toBe(2);
    const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'user.bulk_import_students' } });
    expect(audit.metadata).toMatchObject({ createdCount: 2, skippedCount: 2 });
  });
});

