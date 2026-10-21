import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AttemptsService } from '../src/attempts/attempts.service';
import { seedReadingPaper, truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md item 2.4. The browser submits at the deadline and
 * its last debounced save travels at the same moment, so both arrive a little
 * late. The server accepts them for a short grace period (default 5s) and only
 * then closes the attempt. The student's timer is unchanged.
 */

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const scheduled: Array<{ id: string; at: Date }> = [];
const noop = async () => undefined;
const redis = { setAttemptDeadline: noop, clearAttemptDeadline: noop };
const jobs = {
  setAutoSubmitHandler: () => undefined,
  scheduleAutoSubmit: async (id: string, at: Date) => { scheduled.push({ id, at }); },
  cancelAutoSubmit: noop,
};
const faculty = { createSubmissionsForAttempt: async () => [], notifyReviewers: noop };
const service = new AttemptsService(prisma as never, redis as never, jobs as never, faculty as never);

const radio = (questionId: string, id: string) => ({
  questionId,
  studentAnswer: { primitive: 'radio_select', selected_option_id: id },
});

/** Put the deadline `seconds` in the past. */
const deadlineAgo = (id: string, seconds: number) =>
  prisma.testAttempt.update({ where: { id }, data: { serverDeadline: new Date(Date.now() - seconds * 1000) } });
const statusOf = async (id: string) => (await prisma.testAttempt.findUniqueOrThrow({ where: { id } })).status;

beforeAll(async () => { await prisma.$connect(); });
afterAll(async () => { await prisma.$disconnect(); });
beforeEach(async () => {
  await truncateAll(prisma as never);
  scheduled.length = 0;
  delete process.env.ATTEMPT_GRACE_SECONDS;
});
afterEach(() => { delete process.env.ATTEMPT_GRACE_SECONDS; });

describe('inside the grace window (deadline passed 2s ago)', () => {
  it('still accepts a save, and the answer is graded when the attempt is submitted', async () => {
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await deadlineAgo(attempt.id, 2);

    await service.autosave(studentId, attempt.id, { answers: [radio(questionIds[0], 'B')] } as never);
    const done = await service.submit(studentId, attempt.id);

    expect(done.status).toBe('submitted'); // a normal submit, not an auto-submit
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(Number(row.rawScore)).toBe(1);
  }, 15_000);

  it('still accepts an essay save', async () => {
    const { studentId } = await seedReadingPaper(prisma);
    const paperId = randomUUID();
    await prisma.paper.create({ data: { id: paperId, skill: 'writing', title: 'W', status: 'published' } });
    const attempt = await service.start(studentId, { paperId });
    await deadlineAgo(attempt.id, 2);

    await service.autosaveEssay(studentId, attempt.id, { taskType: 'task1', essayText: 'Last words typed' } as never);

    const view = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(view.essayText).toContain('Last words typed');
  }, 15_000);

  it('is not closed by a status poll, a heartbeat or the sweeper', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await deadlineAgo(attempt.id, 2);

    const remaining = await service.remaining(studentId, attempt.id);
    await service.heartbeat(studentId, attempt.id);
    const swept = await service.sweepExpiredAttempts();

    expect(remaining.remainingSeconds).toBe(0); // the timer itself has ended
    expect(swept).toBe(0);
    expect(await statusOf(attempt.id)).toBe('in_progress');
  }, 15_000);

  it('does not let the auto-submit job close it early; it asks to run later instead', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await deadlineAgo(attempt.id, 2);
    scheduled.length = 0;

    await service.autoSubmitExpired(attempt.id);

    expect(await statusOf(attempt.id)).toBe('in_progress');
    expect(scheduled).toHaveLength(1);
    const wait = scheduled[0].at.getTime() - Date.now();
    expect(wait).toBeGreaterThan(1_500);
    expect(wait).toBeLessThanOrEqual(3_100); // about 3s of the 5s grace left
  }, 15_000);
});

describe('after the grace window (deadline passed 10s ago)', () => {
  it('refuses a save and closes the attempt with what was saved', async () => {
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await service.autosave(studentId, attempt.id, { answers: [radio(questionIds[0], 'B')] } as never);
    await deadlineAgo(attempt.id, 10);

    await expect(
      service.autosave(studentId, attempt.id, { answers: [radio(questionIds[1], 'TRUE')] } as never),
    ).rejects.toThrow(/no longer open|deadline has passed/i);

    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.status).toBe('auto_submitted');
    expect(Number(row.rawScore)).toBe(1); // the earlier save counts, the late one does not
  }, 15_000);

  it('is closed by the sweeper', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await deadlineAgo(attempt.id, 10);

    expect(await service.sweepExpiredAttempts()).toBe(1);
    expect(await statusOf(attempt.id)).toBe('auto_submitted');
  }, 15_000);
});

describe('scheduling and configuration', () => {
  it('schedules the auto-submit job for the deadline plus the grace', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);

    const attempt = await service.start(studentId, { paperId: readingPaperId });

    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    const job = scheduled.find((s) => s.id === attempt.id)!;
    expect(job.at.getTime() - row.serverDeadline.getTime()).toBe(5_000);
  }, 15_000);

  it('ATTEMPT_GRACE_SECONDS=0 restores the strict behaviour', async () => {
    process.env.ATTEMPT_GRACE_SECONDS = '0';
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await deadlineAgo(attempt.id, 1);

    await expect(
      service.autosave(studentId, attempt.id, { answers: [radio(questionIds[0], 'B')] } as never),
    ).rejects.toThrow(/no longer open|deadline has passed/i);
    expect(await statusOf(attempt.id)).toBe('auto_submitted');
  }, 15_000);

  it('a custom grace is honoured', async () => {
    process.env.ATTEMPT_GRACE_SECONDS = '20';
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await deadlineAgo(attempt.id, 10);

    await service.autosave(studentId, attempt.id, { answers: [radio(questionIds[0], 'B')] } as never);

    expect(await statusOf(attempt.id)).toBe('in_progress');
  }, 15_000);
});
