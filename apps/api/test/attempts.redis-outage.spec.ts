import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AttemptsService } from '../src/attempts/attempts.service';
import { seedReadingPaper, truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md item 2.1. Redis and the job queue only back up the
 * timer; Postgres is the authority. When Redis is down the client queues
 * commands forever, so a request that awaited it used to freeze. These tests
 * give the service a Redis that never answers (and one that throws) and require
 * every exam action to still complete, quickly, with the right result.
 */

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const never = () => new Promise<never>(() => undefined);
const hung = {
  redis: { setAttemptDeadline: never, clearAttemptDeadline: never },
  jobs: { setAutoSubmitHandler: () => undefined, scheduleAutoSubmit: never, cancelAutoSubmit: never },
};
const throwing = {
  redis: {
    setAttemptDeadline: async () => { throw new Error('ECONNREFUSED'); },
    clearAttemptDeadline: async () => { throw new Error('ECONNREFUSED'); },
  },
  jobs: {
    setAutoSubmitHandler: () => undefined,
    scheduleAutoSubmit: async () => { throw new Error('ECONNREFUSED'); },
    cancelAutoSubmit: async () => { throw new Error('ECONNREFUSED'); },
  },
};
const faculty = { createSubmissionsForAttempt: async () => [], notifyReviewers: async () => undefined };

const make = (stubs: typeof hung) =>
  new AttemptsService(prisma as never, stubs.redis as never, stubs.jobs as never, faculty as never);

const savedLimit = process.env.ATTEMPT_REDIS_TIMEOUT_MS;
beforeAll(async () => {
  process.env.ATTEMPT_REDIS_TIMEOUT_MS = '150'; // keep the suite fast; the default is 1500
  await prisma.$connect();
});
afterAll(async () => {
  if (savedLimit === undefined) delete process.env.ATTEMPT_REDIS_TIMEOUT_MS;
  else process.env.ATTEMPT_REDIS_TIMEOUT_MS = savedLimit;
  await prisma.$disconnect();
});
beforeEach(async () => {
  await truncateAll(prisma as never);
});

async function timed<T>(fn: () => Promise<T>) {
  const t0 = Date.now();
  const result = await fn();
  return { result, ms: Date.now() - t0 };
}

describe.each([
  ['Redis never answers', hung],
  ['Redis refuses connections', throwing],
] as const)('%s', (_label, stubs) => {
  const service = make(stubs);

  it('still starts an attempt, and quickly', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);

    const { result, ms } = await timed(() => service.start(studentId, { paperId: readingPaperId }));

    expect(result.status).toBe('in_progress');
    expect(ms).toBeLessThan(3_000);
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: result.id } });
    expect(row.serverDeadline.getTime()).toBeGreaterThan(Date.now());
  }, 10_000);

  it('still saves answers and submits, grading them', async () => {
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await service.autosave(studentId, attempt.id, {
      answers: [
        { questionId: questionIds[0], studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' } },
      ],
    } as never);

    const { result, ms } = await timed(() => service.submit(studentId, attempt.id));

    expect(result.status).toBe('submitted');
    expect(ms).toBeLessThan(3_000);
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(Number(row.rawScore)).toBe(1);
    expect(row.submittedAt).not.toBeNull();
  }, 10_000);

  it('still lets a student leave', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    const { ms } = await timed(() => service.leave(studentId, attempt.id));

    expect(ms).toBeLessThan(3_000);
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.status).toBe('expired');
  }, 10_000);

  it('still starts a new sitting over an abandoned one', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const first = await service.start(studentId, { paperId: readingPaperId });

    const { result, ms } = await timed(() => service.start(studentId, { paperId: readingPaperId }));

    expect(result.id).not.toBe(first.id);
    expect(ms).toBeLessThan(5_000);
  }, 15_000);

  it('still closes an attempt whose deadline passed, via the lazy check', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await prisma.testAttempt.update({
      where: { id: attempt.id },
      data: { serverDeadline: new Date(Date.now() - 30_000) },
    });

    const { ms } = await timed(() => service.remaining(studentId, attempt.id));

    expect(ms).toBeLessThan(3_000);
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.status).toBe('auto_submitted');
  }, 10_000);

  it('still runs the auto-submit job handler', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await prisma.testAttempt.update({
      where: { id: attempt.id },
      data: { serverDeadline: new Date(Date.now() - 30_000) },
    });

    const { ms } = await timed(() => service.autoSubmitExpired(attempt.id));

    expect(ms).toBeLessThan(3_000);
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.status).toBe('auto_submitted');
  }, 10_000);
});
