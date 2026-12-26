import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AttemptsService } from '../src/attempts/attempts.service';
import { MockReleaseService } from '../src/mock-tests/mock-release.service';
import { seedMock, seedReadingPaper, truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * A student who sits a paper on a mock is told it is submitted, and nothing else: no score, band,
 * answer key or transcript, on submit or when the attempt is opened again. The same paper sat as
 * practice still shows them. After the mock's result is released it arrives on the mock's page.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const sent: string[] = [];
const release = new MockReleaseService(prisma as never, { send: async (m: { to: string }) => void sent.push(m.to) } as never);
const redis = { setAttemptDeadline: async () => undefined, clearAttemptDeadline: async () => undefined };
const jobs = { setAutoSubmitHandler: () => undefined, scheduleAutoSubmit: async () => undefined, cancelAutoSubmit: async () => undefined };
const faculty = { createSubmissionsForAttempt: async () => [], notifyReviewers: async () => undefined };
const service = new AttemptsService(prisma as never, redis as never, jobs as never, faculty as never, release);

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  sent.length = 0;
});

describe('a mock sitting', () => {
  it('shows no score, band or answer key on submit or afterwards, but practice does', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const { mockTestId } = await seedMock(prisma, { readingPaperId, studentId });

    const started = await service.start(studentId, { paperId: readingPaperId, mockTestId });
    const submitted = (await service.submit(studentId, started.id)) as any;

    expect(submitted.status).toBe('submitted');
    expect(submitted.resultsHidden).toBe(true);
    expect([submitted.rawScore, submitted.maxScore, submitted.bandScore]).toEqual([null, null, null]);
    expect(JSON.stringify(submitted.paper)).not.toMatch(/correct_answer/);

    const reopened = (await service.getForStudent(studentId, started.id)) as any;
    expect(reopened.bandScore).toBeNull();
    expect(JSON.stringify(reopened.paper)).not.toMatch(/correct_answer/);

    // The marks exist; the student just does not get them. The mock only has a Reading paper, so
    // its result is released the moment that paper is marked, and the one mail goes out.
    const stored = await prisma.testAttempt.findUniqueOrThrow({ where: { id: started.id } });
    expect(stored.bandScore).not.toBeNull();
    const assignment = await prisma.mockTestAssignment.findFirstOrThrow({ where: { mockTestId, studentId } });
    expect(assignment.resultsReleasedAt).not.toBeNull();
    expect(sent).toHaveLength(1);
  });

  it('the same paper sat as practice still shows the result and the answers', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const started = await service.start(studentId, { paperId: readingPaperId });
    const submitted = (await service.submit(studentId, started.id)) as any;
    expect(submitted.resultsHidden).toBe(false);
    expect(submitted.bandScore).not.toBeNull();
    expect(JSON.stringify(submitted.paper)).toMatch(/correct_answer/);
  });
});

describe('a mock result released before an offline sitting reached the server', () => {
  it('the late sync updates the bands and the student is told, once', async () => {
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    const { mockTestId } = await seedMock(prisma, { readingPaperId, studentId });
    await prisma.user.update({ where: { id: studentId }, data: { email: `late-${studentId}@test.local` } });

    // The connection dropped; the timer closed the sitting with nothing answered, and the result
    // (a Reading-only mock) was released at once.
    const started = await service.start(studentId, { paperId: readingPaperId, mockTestId });
    const deadline = new Date(Date.now() - 60_000);
    await prisma.testAttempt.update({
      where: { id: started.id },
      data: { serverDeadline: deadline, lastHeartbeatAt: new Date(deadline.getTime() - 600_000) },
    });
    await service.autoSubmitExpired(started.id);
    const before = await prisma.mockTestAssignment.findFirstOrThrow({ where: { mockTestId, studentId } });
    expect(before.resultsReleasedAt).not.toBeNull();
    expect(Number(before.readingBandScore)).toBeLessThan(2);
    expect(sent).toHaveLength(1);

    // The connection returns: what the student wrote offline arrives and is regraded.
    const at = new Date(deadline.getTime() - 30_000).toISOString();
    await service.lateSync(studentId, started.id, {
      answers: [
        { questionId: questionIds[0], studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' }, capturedAt: at },
        { questionId: questionIds[1], studentAnswer: { primitive: 'radio_select', selected_option_id: 'NOT_GIVEN' }, capturedAt: at },
        { questionId: questionIds[2], studentAnswer: { primitive: 'text_blank', blanks: { b1: 'granite' } }, capturedAt: at },
      ],
    } as never);

    const after = await prisma.mockTestAssignment.findFirstOrThrow({ where: { mockTestId, studentId } });
    expect(Number(after.readingBandScore)).toBeGreaterThan(Number(before.readingBandScore));
    expect(Number(after.overallBandScore)).toBe(Number(after.readingBandScore));
    expect(sent).toHaveLength(2); // the second is the "updated" mail
  });
});
