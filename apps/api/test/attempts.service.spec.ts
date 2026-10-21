import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AttemptsService } from '../src/attempts/attempts.service';
import { seedMock, seedReadingPaper, truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

// The service only reaches Redis/BullMQ/faculty to fan out side effects. Record
// the calls so we can assert on them; none of them need a live backend.
const calls = {
  setDeadline: [] as Array<[string, Date]>,
  clearDeadline: [] as string[],
  scheduled: [] as string[],
  cancelled: [] as string[],
  writingSubmissions: [] as string[],
};

const redis = {
  setAttemptDeadline: async (id: string, d: Date) => {
    calls.setDeadline.push([id, d]);
  },
  clearAttemptDeadline: async (id: string) => {
    calls.clearDeadline.push(id);
  },
};
const jobs = {
  setAutoSubmitHandler: () => undefined,
  scheduleAutoSubmit: async (id: string) => {
    calls.scheduled.push(id);
  },
  cancelAutoSubmit: async (id: string) => {
    calls.cancelled.push(id);
  },
};
const faculty = {
  createSubmissionsForAttempt: async (id: string, _tx?: unknown) => {
    calls.writingSubmissions.push(id);
    return [];
  },
  notifyReviewers: async () => undefined,
};

const service = new AttemptsService(
  prisma as never,
  redis as never,
  jobs as never,
  faculty as never,
);

beforeAll(async () => {
  await prisma.$connect();
});
afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await truncateAll(prisma as never);
  for (const key of Object.keys(calls) as Array<keyof typeof calls>) {
    calls[key].length = 0;
  }
});

describe('AttemptsService.start', () => {
  it('creates a live attempt with a server-side deadline', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);

    const before = Date.now();
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    const after = Date.now();

    expect(attempt.status).toBe('in_progress');

    const row = await prisma.testAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
    });
    // Reading is one hour, and the deadline must come from the server clock.
    expect(row.durationSeconds).toBe(3600);
    expect(row.serverDeadline.getTime()).toBeGreaterThanOrEqual(before + 3600_000 - 2000);
    expect(row.serverDeadline.getTime()).toBeLessThanOrEqual(after + 3600_000 + 2000);

    expect(calls.setDeadline).toHaveLength(1);
    expect(calls.scheduled).toEqual([attempt.id]);
  });

  it('does not resume: starting again expires the previous attempt', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);

    const first = await service.start(studentId, { paperId: readingPaperId });
    const second = await service.start(studentId, { paperId: readingPaperId });

    expect(second.id).not.toBe(first.id);

    const rows = await prisma.testAttempt.findMany({
      where: { studentId, paperId: readingPaperId },
      orderBy: { startedAt: 'asc' },
    });
    expect(rows).toHaveLength(2);
    expect(rows[0].status).toBe('expired');
    expect(rows[1].status).toBe('in_progress');
  });

  // Regression: the lookup used to filter on mockTestId, so a live PRACTICE
  // attempt on the same paper was invisible when starting a mock. The insert
  // then hit test_attempts_one_active_per_paper and surfaced as a 500, locking
  // the student out of a scheduled mock until the practice attempt went stale.
  it('starts a mock when a live practice attempt exists on the same paper', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const { mockTestId } = await seedMock(prisma, { readingPaperId, studentId });

    const practice = await service.start(studentId, { paperId: readingPaperId });
    expect(practice.status).toBe('in_progress');

    const mockAttempt = await service.start(studentId, {
      paperId: readingPaperId,
      mockTestId,
    });

    expect(mockAttempt.id).not.toBe(practice.id);
    expect(mockAttempt.status).toBe('in_progress');

    const practiceRow = await prisma.testAttempt.findUniqueOrThrow({
      where: { id: practice.id },
    });
    expect(practiceRow.status).toBe('expired');

    // The DB constraint must still hold: exactly one live attempt on this paper.
    const live = await prisma.testAttempt.count({
      where: { studentId, paperId: readingPaperId, status: 'in_progress' },
    });
    expect(live).toBe(1);
  });

  it('refuses an unpublished paper', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    await prisma.paper.update({
      where: { id: readingPaperId },
      data: { status: 'draft' },
    });

    await expect(
      service.start(studentId, { paperId: readingPaperId }),
    ).rejects.toThrow(/Published paper not found/);
  });

  it('refuses a mock the student is not assigned to', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const { mockTestId } = await seedMock(prisma, { readingPaperId, studentId });
    await prisma.mockTestAssignment.deleteMany({ where: { mockTestId } });

    await expect(
      service.start(studentId, { paperId: readingPaperId, mockTestId }),
    ).rejects.toThrow(/not assigned/);
  });
});

describe('AttemptsService.submit', () => {
  it('grades saved answers and derives a band score', async () => {
    const { studentId, readingPaperId, questionIds } =
      await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    // Two right (radio + text blank on an accepted alternative), one wrong.
    await service.autosave(studentId, attempt.id, {
      answers: [
        {
          questionId: questionIds[0],
          studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' },
        },
        {
          questionId: questionIds[1],
          studentAnswer: { primitive: 'radio_select', selected_option_id: 'FALSE' },
        },
        {
          questionId: questionIds[2],
          studentAnswer: { primitive: 'text_blank', blanks: { b1: 'grey granite' } },
        },
      ],
    } as never);

    await service.submit(studentId, attempt.id);

    const row = await prisma.testAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
    });
    expect(row.status).toBe('submitted');
    expect(Number(row.rawScore)).toBe(2);
    expect(Number(row.maxScore)).toBe(3);
    expect(row.submittedAt).not.toBeNull();
    expect(row.bandScore).not.toBeNull();

    const answers = await prisma.answer.findMany({
      where: { attemptId: attempt.id },
    });
    const byQuestion = new Map(answers.map((a) => [a.questionId, a]));
    expect(byQuestion.get(questionIds[0])?.isCorrect).toBe(true);
    expect(byQuestion.get(questionIds[1])?.isCorrect).toBe(false);
    expect(byQuestion.get(questionIds[2])?.isCorrect).toBe(true);

    // Submitting must release the timer machinery.
    expect(calls.clearDeadline).toContain(attempt.id);
    expect(calls.cancelled).toContain(attempt.id);
  });

  it('scores an untouched paper as zero rather than failing', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    await service.submit(studentId, attempt.id);

    const row = await prisma.testAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
    });
    expect(Number(row.rawScore)).toBe(0);
    expect(Number(row.maxScore)).toBe(3);
  });

  it('is not resubmittable', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await service.submit(studentId, attempt.id);

    const row = await prisma.testAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
    });
    const firstSubmittedAt = row.submittedAt;

    // A second submit is refused outright rather than silently re-grading.
    await expect(service.submit(studentId, attempt.id)).rejects.toThrow(
      /no longer open for answers/,
    );

    const after = await prisma.testAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
    });
    expect(after.submittedAt).toEqual(firstSubmittedAt);
    expect(after.status).toBe('submitted');
    expect(Number(after.rawScore)).toBe(0);
  });
});

describe('AttemptsService deadline enforcement', () => {
  it('auto-submits and grades an attempt whose deadline has passed', async () => {
    const { studentId, readingPaperId, questionIds } =
      await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    await service.autosave(studentId, attempt.id, {
      answers: [
        {
          questionId: questionIds[0],
          studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' },
        },
      ],
    } as never);

    // Wind the server clock past the deadline.
    await prisma.testAttempt.update({
      where: { id: attempt.id },
      data: { serverDeadline: new Date(Date.now() - 30_000) },
    });

    await service.autoSubmitExpired(attempt.id);

    const row = await prisma.testAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
    });
    expect(row.status).toBe('auto_submitted');
    // Work done before the bell still counts.
    expect(Number(row.rawScore)).toBe(1);
    expect(Number(row.maxScore)).toBe(3);
  });

  it('rejects answers saved after the deadline', async () => {
    const { studentId, readingPaperId, questionIds } =
      await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    await prisma.testAttempt.update({
      where: { id: attempt.id },
      data: { serverDeadline: new Date(Date.now() - 30_000) },
    });

    await expect(
      service.autosave(studentId, attempt.id, {
        answers: [
          {
            questionId: questionIds[0],
            studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' },
          },
        ],
      } as never),
    ).rejects.toThrow();
  });

  it('reports remaining time from the server, not the client', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    await prisma.testAttempt.update({
      where: { id: attempt.id },
      data: { serverDeadline: new Date(Date.now() + 120_000) },
    });

    const remaining = await service.remaining(studentId, attempt.id);
    expect(remaining.remainingSeconds).toBeGreaterThan(110);
    expect(remaining.remainingSeconds).toBeLessThanOrEqual(120);
  });
});

describe('AttemptsService ownership', () => {
  it('refuses to load another student’s attempt', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const other = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    await expect(
      service.getForStudent(other.studentId, attempt.id),
    ).rejects.toThrow(/does not belong to you/);
  });
});
