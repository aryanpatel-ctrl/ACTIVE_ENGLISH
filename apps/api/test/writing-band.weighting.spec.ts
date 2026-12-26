import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FacultyService } from '../src/faculty/faculty.service';
import { ScoreWritingDto } from '../src/faculty/dto/score-writing.dto';
import { StudentService } from '../src/student/student.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * The Writing band: Task 1 counts for one third (out of 3), Task 2 for two thirds (out of 6), so
 * (Task 1 + 2 x Task 2) / 3 to the nearest half band, and only once every task has been reviewed
 * by faculty. An AI estimate is never turned into the official band.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const faculty = new FacultyService(prisma as never, { send: async () => undefined } as never, { evaluateSubmission: async () => undefined } as never);
const students = new StudentService(prisma as never);

const person = async (role: 'faculty' | 'student') =>
  prisma.user.create({ data: { email: `${role}-${randomUUID()}@test.local`, passwordHash: await argon2.hash('Seeded1!'), fullName: role, role, status: 'active' } });

const dto = (band: number) => Object.assign(new ScoreWritingDto(), { taskAchievement: band, coherenceCohesion: band, lexicalResource: band, grammarAccuracy: band, feedbackText: 'ok' });

async function twoTaskAttempt(extra: Record<string, unknown> = {}) {
  const student = await person('student');
  const paper = await prisma.paper.create({ data: { skill: 'writing', title: `W ${randomUUID()}`, status: 'published' } });
  const attempt = await prisma.testAttempt.create({
    data: { studentId: student.id, paperId: paper.id, durationSeconds: 3600, serverDeadline: new Date(Date.now() + 3_600_000), status: 'submitted', submittedAt: new Date(), ...extra },
  });
  const sub = (taskType: 'task1' | 'task2') =>
    prisma.writingSubmission.create({ data: { attemptId: attempt.id, studentId: student.id, taskType, essayText: 'An essay long enough for review.', wordCount: 250, status: 'pending' } });
  return { student, attempt, task1: await sub('task1'), task2: await sub('task2') };
}

const review = async (facultyId: string, submissionId: string, band: number) => {
  await faculty.claim(facultyId, submissionId);
  await faculty.score(facultyId, submissionId, dto(band));
};
const attemptBand = async (id: string) => {
  const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id } });
  return row.bandScore == null ? null : Number(row.bandScore);
};

let f: Awaited<ReturnType<typeof person>>;
beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  f = await person('faculty');
});

describe('attempt Writing band', () => {
  it('weights Task 2 twice: Task 1 band 5 and Task 2 band 7 is 6.5, not the plain average 6', async () => {
    const { attempt, task1, task2 } = await twoTaskAttempt();
    await review(f.id, task1.id, 5);
    await review(f.id, task2.id, 7);
    expect(await attemptBand(attempt.id)).toBe(6.5);
  });

  it('does not depend on which task is reviewed first', async () => {
    const { attempt, task1, task2 } = await twoTaskAttempt();
    await review(f.id, task2.id, 7);
    await review(f.id, task1.id, 5);
    expect(await attemptBand(attempt.id)).toBe(6.5);
  });

  it('writes no band while a task is still unreviewed', async () => {
    const { attempt, task1 } = await twoTaskAttempt();
    await review(f.id, task1.id, 7);
    expect(await attemptBand(attempt.id)).toBeNull();
  });

  it('never turns an AI estimate into the band', async () => {
    const { attempt, task1, task2 } = await twoTaskAttempt();
    await prisma.aiEvaluation.create({ data: { submissionId: task2.id, status: 'completed', overallBand: 8 } });
    await review(f.id, task1.id, 6);
    expect(await attemptBand(attempt.id)).toBeNull(); // Task 2 has only the AI estimate
  });

  it('a one-task paper takes that task’s band', async () => {
    const student = await person('student');
    const paper = await prisma.paper.create({ data: { skill: 'writing_task2', title: `T2 ${randomUUID()}`, status: 'published' } });
    const attempt = await prisma.testAttempt.create({ data: { studentId: student.id, paperId: paper.id, durationSeconds: 2400, serverDeadline: new Date(Date.now() + 2_400_000), status: 'submitted', submittedAt: new Date() } });
    const only = await prisma.writingSubmission.create({ data: { attemptId: attempt.id, studentId: student.id, taskType: 'task2', essayText: 'An essay long enough for review.', wordCount: 250, status: 'pending' } });
    await review(f.id, only.id, 7.5);
    expect(await attemptBand(attempt.id)).toBe(7.5);
  });
});

describe('mock overall band', () => {
  it('uses the weighted Writing band and waits for both tasks', async () => {
    const admin = await person('faculty');
    const [r, l, w] = await Promise.all(['reading', 'listening', 'writing'].map((skill) => prisma.paper.create({ data: { skill: skill as never, title: `${skill} ${randomUUID()}`, status: 'published' } })));
    const { student, attempt, task1, task2 } = await twoTaskAttempt();
    const mock = await prisma.mockTest.create({ data: { title: 'M', status: 'live', createdById: admin.id, readingPaperId: r.id, listeningPaperId: l.id, writingPaperId: w.id, audienceMode: 'all' } });
    await prisma.mockTestAssignment.create({ data: { mockTestId: mock.id, studentId: student.id, status: 'in_progress', readingBandScore: 6, listeningBandScore: 7 } });
    await prisma.testAttempt.update({ where: { id: attempt.id }, data: { mockTestId: mock.id } });

    await review(f.id, task1.id, 5);
    let a = await prisma.mockTestAssignment.findFirstOrThrow({ where: { mockTestId: mock.id } });
    expect(a.writingBandScore).toBeNull();
    expect(a.overallBandScore).toBeNull();

    await review(f.id, task2.id, 7);
    a = await prisma.mockTestAssignment.findFirstOrThrow({ where: { mockTestId: mock.id } });
    expect(Number(a.writingBandScore)).toBe(6.5);
    expect(Number(a.overallBandScore)).toBe(6.5); // (6 + 7 + 6.5) / 3 = 6.5
  });
});

describe('what the student sees', () => {
  it('shows no Writing band in the history until every task is reviewed, and never an AI estimate as the band', async () => {
    const { student, task1, task2 } = await twoTaskAttempt();
    await prisma.aiEvaluation.create({ data: { submissionId: task2.id, status: 'completed', overallBand: 8 } });
    await review(f.id, task1.id, 6);
    const progress = await students.getProgress(student.id);
    expect(progress.history[0].bandScore).toBeNull();
  });
});
