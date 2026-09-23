import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MockTestsService } from '../src/mock-tests/mock-tests.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const sent: Array<{ to: string }> = [];
const mail = { send: async (m: { to: string }) => { sent.push(m); } } as never;
const service = new MockTestsService(prisma as never, mail);

type Skill = 'reading' | 'listening' | 'writing';

async function paper(skill: Skill, status: 'draft' | 'published' = 'published') {
  return prisma.paper.create({
    data: { skill: skill as never, title: `${skill} ${randomUUID()}`, status: status as never },
  });
}

async function admin() {
  return prisma.user.create({
    data: {
      email: `admin-${randomUUID()}@test.local`,
      passwordHash: await argon2.hash('Seeded1!'),
      fullName: 'Admin',
      role: 'admin',
      status: 'active',
    },
  });
}

async function student() {
  return prisma.user.create({
    data: {
      email: `student-${randomUUID()}@test.local`,
      passwordHash: await argon2.hash('Seeded1!'),
      fullName: 'Student',
      role: 'student',
      status: 'active',
    },
  });
}

/** A mock with every slot filled and one assignment — the launchable baseline. */
async function readyMock(over: Record<string, unknown> = {}) {
  const [a, s, r, l, w] = await Promise.all([
    admin(), student(), paper('reading'), paper('listening'), paper('writing'),
  ]);
  const mock = await prisma.mockTest.create({
    data: {
      title: 'Ready Mock',
      status: 'draft',
      createdById: a.id,
      readingPaperId: r.id,
      listeningPaperId: l.id,
      writingPaperId: w.id,
      audienceMode: 'all',
      ...over,
    },
  });
  await prisma.mockTestAssignment.create({
    data: { mockTestId: mock.id, studentId: s.id, status: 'not_started' },
  });
  return { mock, admin: a, student: s, reading: r, listening: l, writing: w };
}

const codes = (b: Array<{ code: string }>) => b.map((x) => x.code).sort();

beforeAll(async () => { await prisma.$connect(); });
afterAll(async () => { await prisma.$disconnect(); });
beforeEach(async () => {
  await truncateAll(prisma as never);
  sent.length = 0;
});

describe('MockTestsService.readiness', () => {
  it('is ready when all three skills are published and someone is assigned', async () => {
    const { mock } = await readyMock();
    const out = await service.readiness(mock.id);
    expect(out.blockers).toEqual([]);
    expect(out.ready).toBe(true);
  });

  // The product rule: a mock is all three skills or it is not a mock.
  it.each([
    ['readingPaperId', 'reading'],
    ['listeningPaperId', 'listening'],
    ['writingPaperId', 'writing'],
  ])('blocks when the %s slot is empty', async (field) => {
    const { mock } = await readyMock();
    await prisma.mockTest.update({ where: { id: mock.id }, data: { [field]: null } });

    const out = await service.readiness(mock.id);
    expect(out.ready).toBe(false);
    expect(codes(out.blockers)).toContain('missing_paper');
  });

  it('blocks an unpublished paper', async () => {
    const { mock, reading } = await readyMock();
    await prisma.paper.update({ where: { id: reading.id }, data: { status: 'draft' } });

    const out = await service.readiness(mock.id);
    expect(out.ready).toBe(false);
    expect(codes(out.blockers)).toContain('paper_not_published');
  });

  it('blocks a paper in the wrong slot', async () => {
    const { mock } = await readyMock();
    const anotherReading = await paper('reading');
    await prisma.mockTest.update({
      where: { id: mock.id },
      data: { listeningPaperId: anotherReading.id },
    });

    const out = await service.readiness(mock.id);
    expect(out.ready).toBe(false);
    expect(codes(out.blockers)).toContain('paper_skill_mismatch');
  });

  it('blocks a mock nobody is assigned to', async () => {
    const { mock } = await readyMock();
    await prisma.mockTestAssignment.deleteMany({ where: { mockTestId: mock.id } });

    const out = await service.readiness(mock.id);
    expect(out.ready).toBe(false);
    expect(codes(out.blockers)).toContain('no_assignments');
  });

  it('blocks a window that closes before it opens', async () => {
    const now = Date.now();
    const { mock } = await readyMock({
      scheduledLaunchAt: new Date(now + 3_600_000),
      availableUntil: new Date(now + 60_000),
    });

    const out = await service.readiness(mock.id);
    expect(out.ready).toBe(false);
    expect(codes(out.blockers)).toContain('invalid_availability_dates');
  });

  it('reports every blocker at once, not just the first', async () => {
    const { mock, reading } = await readyMock();
    await prisma.mockTest.update({ where: { id: mock.id }, data: { listeningPaperId: null } });
    await prisma.paper.update({ where: { id: reading.id }, data: { status: 'draft' } });
    await prisma.mockTestAssignment.deleteMany({ where: { mockTestId: mock.id } });

    const out = await service.readiness(mock.id);
    expect(codes(out.blockers)).toEqual(
      ['missing_paper', 'no_assignments', 'paper_not_published'].sort(),
    );
  });
});

describe('MockTestsService.launch', () => {
  it('goes live and notifies the assigned students', async () => {
    const { mock } = await readyMock();
    const out = await service.launch(mock.id);

    expect(out.status).toBe('live');
    expect(sent.length).toBeGreaterThanOrEqual(1);

    const log = await prisma.auditLog.findFirst({ where: { action: 'mock_test.launch' } });
    expect(log?.target).toBe(mock.id);
  });

  it('stays scheduled when the launch time is still ahead', async () => {
    const { mock } = await readyMock({
      scheduledLaunchAt: new Date(Date.now() + 3_600_000),
    });
    const out = await service.launch(mock.id);
    expect(out.status).toBe('scheduled');
  });

  it('refuses to launch while a blocker stands', async () => {
    const { mock } = await readyMock();
    await prisma.mockTest.update({ where: { id: mock.id }, data: { writingPaperId: null } });

    await expect(service.launch(mock.id)).rejects.toThrow(/not ready to launch/);

    const row = await prisma.mockTest.findUniqueOrThrow({ where: { id: mock.id } });
    expect(row.status).toBe('draft');
    expect(sent).toHaveLength(0);
  });

  it('is idempotent once live', async () => {
    const { mock } = await readyMock();
    await service.launch(mock.id);
    sent.length = 0;

    const again = await service.launch(mock.id);
    expect(again.status).toBe('live');
    // Students must not be emailed twice for one launch.
    expect(sent).toHaveLength(0);
  });

  it('refuses to relaunch a cancelled mock', async () => {
    const { mock, admin: a } = await readyMock();
    // cancel() only accepts a scheduled or live mock, so launch it first.
    await service.launch(mock.id);
    await service.cancel(mock.id, a.id);

    await expect(service.launch(mock.id)).rejects.toThrow(/Cannot launch a cancelled/);
  });
});
