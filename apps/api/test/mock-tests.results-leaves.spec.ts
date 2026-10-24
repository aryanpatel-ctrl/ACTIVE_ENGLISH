import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MockTestsService } from '../src/mock-tests/mock-tests.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md 5.8. The mock results page used to load every leave-event row of the class
 * to count them; the count is now taken in the database. The numbers the page shows must not change.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const service = new MockTestsService(prisma as never, { send: async () => undefined } as never);

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(() => truncateAll(prisma as never));

describe('mock results leave counts', () => {
  it('counts tab-hidden and window-blur events per attempt and per student, and nothing else', async () => {
    const admin = await prisma.user.create({ data: { email: `a-${randomUUID()}@t.local`, passwordHash: await argon2.hash('Seeded1!'), fullName: 'A', role: 'admin', status: 'active' } });
    const student = await prisma.user.create({ data: { email: `s-${randomUUID()}@t.local`, passwordHash: await argon2.hash('Seeded1!'), fullName: 'S', role: 'student', status: 'active' } });
    const mk = (skill: 'reading' | 'listening' | 'writing') =>
      prisma.paper.create({ data: { skill, title: `${skill} ${randomUUID()}`, status: 'published' } });
    const [r, l, w] = await Promise.all([mk('reading'), mk('listening'), mk('writing')]);
    const mock = await service.create(
      { title: 'Mock', readingPaperId: r.id, listeningPaperId: l.id, writingPaperId: w.id, audienceMode: 'selected', studentIds: [student.id] } as never,
      admin.id,
    );
    const attempt = (paperId: string) =>
      prisma.testAttempt.create({
        data: { studentId: student.id, paperId, mockTestId: mock.id, durationSeconds: 3600, serverDeadline: new Date(Date.now() + 3_600_000), status: 'submitted' },
      });
    const [ra, la] = [await attempt(r.id), await attempt(l.id)];
    const events = (attemptId: string, types: string[]) =>
      prisma.attemptIntegrityEvent.createMany({ data: types.map((eventType) => ({ attemptId, eventType })) });
    await events(ra.id, ['visibility_hidden', 'window_blur', 'window_blur', 'copy_attempt']);
    await events(la.id, ['visibility_hidden', 'paste_attempt']);

    const result = (await service.getResults(mock.id)) as any;
    const row = result.students[0];
    expect(row.attempts.reading.leaveCount).toBe(3);
    expect(row.attempts.listening.leaveCount).toBe(1);
    expect(row.attempts.writing).toBeNull();
    expect(row.integrity.leaveCount).toBe(4);
  });
});
