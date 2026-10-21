import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterEach, afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AttemptSweeperService } from '../src/attempts/attempt-sweeper.service';
import { AttemptsService } from '../src/attempts/attempts.service';
import { seedMock, seedReadingPaper, truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md item 2.2. The auto-submit queue job lives only in
 * Redis. These tests prove an overdue attempt is closed by a sweep even when no
 * job ever fires, nobody touches the attempt and Redis is gone.
 */

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const never = () => new Promise<never>(() => undefined);
const redisDown = { setAttemptDeadline: never, clearAttemptDeadline: never };
const queueDown = { setAutoSubmitHandler: () => undefined, scheduleAutoSubmit: never, cancelAutoSubmit: never };

let facultyFailsFor: string | null = null;
const writingCalls: string[] = [];
const faculty = {
  createSubmissionsForAttempt: async (id: string) => {
    if (facultyFailsFor === id) throw new Error('reviewer lookup failed');
    writingCalls.push(id);
    return [];
  },
  notifyReviewers: async () => undefined,
};

const make = () =>
  new AttemptsService(prisma as never, redisDown as never, queueDown as never, faculty as never);
const service = make();

const savedLimit = process.env.ATTEMPT_REDIS_TIMEOUT_MS;
beforeAll(async () => {
  process.env.ATTEMPT_REDIS_TIMEOUT_MS = '100';
  await prisma.$connect();
});
afterAll(async () => {
  if (savedLimit === undefined) delete process.env.ATTEMPT_REDIS_TIMEOUT_MS;
  else process.env.ATTEMPT_REDIS_TIMEOUT_MS = savedLimit;
  await prisma.$disconnect();
});
beforeEach(async () => {
  await truncateAll(prisma as never);
  facultyFailsFor = null;
  writingCalls.length = 0;
});

const pastDeadline = (id: string, secondsAgo = 30) =>
  prisma.testAttempt.update({ where: { id }, data: { serverDeadline: new Date(Date.now() - secondsAgo * 1000) } });

const status = async (id: string) =>
  (await prisma.testAttempt.findUniqueOrThrow({ where: { id } })).status;

describe('sweepExpiredAttempts', () => {
  it('closes and grades an overdue attempt that nobody touched', async () => {
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await service.autosave(studentId, attempt.id, {
      answers: [{ questionId: questionIds[0], studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' } }],
    } as never);
    await pastDeadline(attempt.id);

    const handled = await service.sweepExpiredAttempts();

    expect(handled).toBe(1);
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.status).toBe('auto_submitted');
    expect(Number(row.rawScore)).toBe(1); // the saved answer counts
    expect(row.submittedAt).not.toBeNull();
  }, 15_000);

  it('leaves attempts that are still within their time, or already finished', async () => {
    const a = await seedReadingPaper(prisma);
    const b = await seedReadingPaper(prisma);
    const live = await service.start(a.studentId, { paperId: a.readingPaperId });
    const done = await service.start(b.studentId, { paperId: b.readingPaperId });
    await service.submit(b.studentId, done.id);
    await pastDeadline(done.id); // finished attempts are left alone even with an old deadline

    const handled = await service.sweepExpiredAttempts();

    expect(handled).toBe(0);
    expect(await status(live.id)).toBe('in_progress');
    expect(await status(done.id)).toBe('submitted');
  }, 15_000);

  it('sends an overdue writing attempt to faculty even though no job ran', async () => {
    const { studentId } = await seedReadingPaper(prisma);
    const paperId = randomUUID();
    await prisma.paper.create({ data: { id: paperId, skill: 'writing', title: 'W', status: 'published' } });
    const attempt = await service.start(studentId, { paperId });
    await service.autosaveEssay(studentId, attempt.id, { taskType: 'task1', essayText: 'Half-written answer' } as never);
    await pastDeadline(attempt.id);

    await service.sweepExpiredAttempts();

    expect(await status(attempt.id)).toBe('auto_submitted');
    expect(writingCalls).toEqual([attempt.id]);
  }, 15_000);

  it('closes the open attempts of a cancelled mock', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const { mockTestId } = await seedMock(prisma, { readingPaperId, studentId });
    const attempt = await service.start(studentId, { paperId: readingPaperId, mockTestId });
    await prisma.mockTest.update({ where: { id: mockTestId }, data: { status: 'cancelled' } });

    const handled = await service.sweepExpiredAttempts();

    expect(handled).toBe(1);
    expect(await status(attempt.id)).toBe('auto_submitted');
  }, 15_000);

  it('is idempotent: a second sweep finds nothing and adds no audit rows', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await pastDeadline(attempt.id);

    expect(await service.sweepExpiredAttempts()).toBe(1);
    expect(await service.sweepExpiredAttempts()).toBe(0);

    const audits = await prisma.auditLog.count({ where: { target: attempt.id, action: 'attempt.auto_submit' } });
    expect(audits).toBe(1);
  }, 15_000);

  it('is safe when two servers sweep at the same moment: one audit per attempt', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 6; i += 1) {
      const s = await seedReadingPaper(prisma);
      const a = await service.start(s.studentId, { paperId: s.readingPaperId });
      await pastDeadline(a.id);
      ids.push(a.id);
    }

    await Promise.all([make().sweepExpiredAttempts(), make().sweepExpiredAttempts()]);

    for (const id of ids) {
      expect(await status(id)).toBe('auto_submitted');
      const audits = await prisma.auditLog.count({ where: { target: id, action: 'attempt.auto_submit' } });
      expect(audits, id).toBe(1);
    }
  }, 30_000);

  it('works through more attempts than one batch holds', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 9; i += 1) {
      const s = await seedReadingPaper(prisma);
      const a = await service.start(s.studentId, { paperId: s.readingPaperId });
      await pastDeadline(a.id, 40 + i);
      ids.push(a.id);
    }

    const handled = await service.sweepExpiredAttempts({ batchSize: 4 });

    expect(handled).toBe(9);
    for (const id of ids) expect(await status(id)).toBe('auto_submitted');
  }, 30_000);

  it('one attempt that cannot be closed does not stop the others, and is retried next time', async () => {
    const a = await seedReadingPaper(prisma);
    const good = await service.start(a.studentId, { paperId: a.readingPaperId });
    const s = await seedReadingPaper(prisma);
    const paperId = randomUUID();
    await prisma.paper.create({ data: { id: paperId, skill: 'writing', title: 'W', status: 'published' } });
    const broken = await service.start(s.studentId, { paperId });
    await pastDeadline(good.id);
    await pastDeadline(broken.id, 60); // oldest first, so it is tried first
    facultyFailsFor = broken.id;

    const handled = await service.sweepExpiredAttempts();

    expect(handled).toBe(1);
    expect(await status(good.id)).toBe('auto_submitted');
    expect(await status(broken.id)).toBe('in_progress'); // rolled back, still open

    facultyFailsFor = null; // the problem is fixed
    expect(await service.sweepExpiredAttempts()).toBe(1);
    expect(await status(broken.id)).toBe('auto_submitted');
  }, 30_000);
});

describe('AttemptSweeperService scheduler', () => {
  const saved = { ...process.env };
  afterEach(() => {
    vi.useRealTimers();
    process.env = { ...saved };
  });

  it('runs a sweep on start and then on every interval', async () => {
    vi.useFakeTimers();
    process.env.ATTEMPT_SWEEP_INTERVAL_MS = '1000';
    const sweep = vi.fn().mockResolvedValue(0);
    const sweeper = new AttemptSweeperService({ sweepExpiredAttempts: sweep } as never);

    sweeper.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(0);
    expect(sweep).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(3_000);
    expect(sweep).toHaveBeenCalledTimes(4);
    sweeper.onModuleDestroy();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(sweep).toHaveBeenCalledTimes(4);
  });

  it('never overlaps a sweep that is still running', async () => {
    let release!: () => void;
    const sweep = vi.fn(() => new Promise<number>((r) => { release = () => r(0); }));
    const sweeper = new AttemptSweeperService({ sweepExpiredAttempts: sweep } as never);

    const first = sweeper.tick();
    await sweeper.tick(); // returns immediately while the first is running
    expect(sweep).toHaveBeenCalledTimes(1);
    release();
    await first;
    sweep.mockImplementation(() => Promise.resolve(0)); // later sweeps finish at once
    await sweeper.tick();
    expect(sweep).toHaveBeenCalledTimes(2);
  });

  it('survives a failing sweep and keeps going', async () => {
    const sweep = vi.fn().mockRejectedValueOnce(new Error('db down')).mockResolvedValue(2);
    const sweeper = new AttemptSweeperService({ sweepExpiredAttempts: sweep } as never);

    expect(await sweeper.tick()).toBe(0);
    expect(await sweeper.tick()).toBe(2);
  });

  it('can be switched off', () => {
    vi.useFakeTimers();
    process.env.ATTEMPT_SWEEPER = 'off';
    const sweep = vi.fn().mockResolvedValue(0);
    const sweeper = new AttemptSweeperService({ sweepExpiredAttempts: sweep } as never);

    sweeper.onApplicationBootstrap();
    vi.advanceTimersByTime(120_000);

    expect(sweep).not.toHaveBeenCalled();
  });
});
