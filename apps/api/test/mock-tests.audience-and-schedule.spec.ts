import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MockTestsService } from '../src/mock-tests/mock-tests.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md 4.7 and 4.8.
 *  - create/update looked up the assignments outside the transaction, before they were committed,
 *    so a new mock notified nobody and an edit re-notified the old audience;
 *  - changing the audience deleted every assignment and recreated it, which changes the link each
 *    student was already sent;
 *  - status "scheduled" could be set with no launch time and without the readiness checks;
 *  - launching mailed every student at once.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const sent: string[] = [];
let inFlight = 0;
let maxInFlight = 0;
const mail = {
  send: async (m: { to: string }) => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((r) => setTimeout(r, 5));
    sent.push(m.to);
    inFlight -= 1;
  },
} as never;
const service = new MockTestsService(prisma as never, mail);

const paper = (skill: 'reading' | 'listening' | 'writing') =>
  prisma.paper.create({ data: { skill, title: `${skill} ${randomUUID()}`, status: 'published' } });
const person = async (role: 'admin' | 'student') =>
  prisma.user.create({ data: { email: `${role}-${randomUUID()}@test.local`, passwordHash: await argon2.hash('Seeded1!'), fullName: role, role, status: 'active' } });

let actor: Awaited<ReturnType<typeof person>>;
let slots: { readingPaperId: string; listeningPaperId: string; writingPaperId: string };

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  sent.length = 0;
  maxInFlight = 0;
  actor = await person('admin');
  const [r, l, w] = await Promise.all([paper('reading'), paper('listening'), paper('writing')]);
  slots = { readingPaperId: r.id, listeningPaperId: l.id, writingPaperId: w.id };
});

const create = (studentIds: string[]) =>
  service.create({ title: 'Mock', ...slots, audienceMode: 'selected', studentIds } as never, actor.id);
const notices = () => prisma.notification.findMany({ where: { type: 'mock_test_assigned' } });

describe('notifications', () => {
  it('a draft is not announced; launching announces it once to each student', async () => {
    const [a, b] = [await person('student'), await person('student')];
    const mock = await create([a.id, b.id]);
    expect(await notices()).toHaveLength(0);
    expect(sent).toHaveLength(0);

    await service.launch(mock.id);
    expect(await notices()).toHaveLength(2);
    expect(sent.sort()).toEqual([a.email, b.email].sort());
  });

  it('launching a scheduled mock again does not announce it twice', async () => {
    const a = await person('student');
    const mock = await create([a.id]);
    await prisma.mockTest.update({ where: { id: mock.id }, data: { scheduledLaunchAt: new Date(Date.now() + 3_600_000) } });
    await service.launch(mock.id); // stays scheduled, announces
    await service.launch(mock.id); // again
    expect(await notices()).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it('adding a student to a scheduled mock announces only to the new student', async () => {
    const [a, b] = [await person('student'), await person('student')];
    const mock = await create([a.id]);
    await prisma.mockTest.update({ where: { id: mock.id }, data: { scheduledLaunchAt: new Date(Date.now() + 3_600_000) } });
    await service.launch(mock.id);
    sent.length = 0;

    await service.update(mock.id, { studentIds: [a.id, b.id] } as never, actor.id);
    expect(sent).toEqual([b.email]);
    expect(await notices()).toHaveLength(2);
  });

  it('mails at most a few students at a time', async () => {
    const students = await Promise.all(Array.from({ length: 25 }, () => person('student')));
    const mock = await create(students.map((s) => s.id));
    await service.launch(mock.id);
    expect(sent).toHaveLength(25);
    expect(maxInFlight).toBeLessThanOrEqual(5);
  });
});

describe('changing the audience', () => {
  it('keeps the assignments of students who stay, drops only those removed, adds only the new', async () => {
    const [a, b, c] = [await person('student'), await person('student'), await person('student')];
    const mock = await create([a.id, b.id]);
    const before = await prisma.mockTestAssignment.findMany({ where: { mockTestId: mock.id } });
    const aBefore = before.find((x) => x.studentId === a.id)!;

    await service.update(mock.id, { studentIds: [a.id, c.id] } as never, actor.id);

    const after = await prisma.mockTestAssignment.findMany({ where: { mockTestId: mock.id } });
    expect(after.map((x) => x.studentId).sort()).toEqual([a.id, c.id].sort());
    expect(after.find((x) => x.studentId === a.id)!.id).toBe(aBefore.id); // same link as before
  });
});

describe('scheduling through update', () => {
  it('refuses status "scheduled" when there is no launch time', async () => {
    const a = await person('student');
    const mock = await create([a.id]);
    await expect(service.update(mock.id, { status: 'scheduled' } as never, actor.id)).rejects.toBeInstanceOf(BadRequestException);
    expect((await prisma.mockTest.findUniqueOrThrow({ where: { id: mock.id } })).status).toBe('draft');
  });

  it('refuses status "scheduled" while the mock is not ready (no students, here)', async () => {
    const mock = await create([]);
    await expect(
      service.update(mock.id, { status: 'scheduled', scheduledLaunchAt: new Date(Date.now() + 3_600_000).toISOString() } as never, actor.id),
    ).rejects.toThrow(/not ready/);
  });

  it('allows it with a launch time once the mock is ready', async () => {
    const a = await person('student');
    const mock = await create([a.id]);
    const out = await service.update(mock.id, { status: 'scheduled', scheduledLaunchAt: new Date(Date.now() + 3_600_000).toISOString() } as never, actor.id);
    expect(out.status).toBe('scheduled');
  });
});
