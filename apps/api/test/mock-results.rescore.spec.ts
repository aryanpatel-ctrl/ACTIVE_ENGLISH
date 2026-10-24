import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FacultyService } from '../src/faculty/faculty.service';
import { ScoreWritingDto } from '../src/faculty/dto/score-writing.dto';
import { MockReleaseService } from '../src/mock-tests/mock-release.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * Through the real FacultyService.score: when faculty score Writing after a mock result has been
 * released (an AI band, or "release now" with Writing unmarked), the student is told the result
 * was updated. The stored band used to be overwritten before the release check ran, so it saw no
 * change and said nothing.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const sent: Array<{ to: string; subject: string; text: string }> = [];
const mail = { send: async (m: { to: string; subject: string; text: string }) => void sent.push(m) } as never;
const release = new MockReleaseService(prisma as never, mail);
const faculty = new FacultyService(prisma as never, mail, { evaluateSubmission: async () => undefined } as never, release);

const person = async (role: 'admin' | 'student' | 'faculty') =>
  prisma.user.create({ data: { email: `${role}-${randomUUID()}@test.local`, passwordHash: await argon2.hash('Seeded1!'), fullName: `${role} one`, role, status: 'active' } });
const paper = (skill: 'reading' | 'listening' | 'writing') =>
  prisma.paper.create({ data: { skill, title: `${skill} ${randomUUID()}`, status: 'published' } });
const dto = (band: number) =>
  Object.assign(new ScoreWritingDto(), { taskAchievement: band, coherenceCohesion: band, lexicalResource: band, grammarAccuracy: band, feedbackText: '' });

async function setup() {
  const [admin, student, teacher] = [await person('admin'), await person('student'), await person('faculty')];
  const [r, w] = await Promise.all([paper('reading'), paper('writing')]);
  const mock = await prisma.mockTest.create({
    data: { title: 'Mock', status: 'live', createdById: admin.id, readingPaperId: r.id, writingPaperId: w.id, writingMarking: 'ai', scheduledLaunchAt: new Date(Date.now() - 3_600_000), availableUntil: new Date(Date.now() + 3_600_000) },
  });
  const assignment = await prisma.mockTestAssignment.create({
    data: { mockTestId: mock.id, studentId: student.id, status: 'in_progress', readingBandScore: 7 },
  });
  const sit = (paperId: string) =>
    prisma.testAttempt.create({ data: { studentId: student.id, paperId, mockTestId: mock.id, durationSeconds: 3600, serverDeadline: new Date(Date.now() + 3_600_000), status: 'submitted', submittedAt: new Date() } });
  await sit(r.id);
  const writing = await sit(w.id);
  const submissions = [];
  for (const taskType of ['task1', 'task2'] as const) {
    submissions.push(
      await prisma.writingSubmission.create({
        data: { attemptId: writing.id, studentId: student.id, taskType, essayText: 'essay', wordCount: 200, assignedFacultyId: teacher.id, aiEvaluation: { create: { status: 'completed', overallBand: 6 } } },
      }),
    );
  }
  return { student, teacher, mock, assignment, submissions };
}

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  sent.length = 0;
});

describe('faculty score after a mock result was released', () => {
  it('an AI-released Writing band is replaced, and the student is told it was updated', async () => {
    const c = await setup();
    expect(await release.evaluate(c.assignment.id)).toBe('released');
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain('Writing: 6.0 (AI-assessed)');

    await faculty.score(c.teacher.id, c.submissions[0].id, dto(7));
    await faculty.score(c.teacher.id, c.submissions[1].id, dto(7));

    const row = await prisma.mockTestAssignment.findUniqueOrThrow({ where: { id: c.assignment.id } });
    expect(Number(row.writingBandScore)).toBe(7);
    expect(row.writingBandSource).toBe('faculty');
    expect(Number(row.overallBandScore)).toBe(7);
    const updates = sent.filter((m) => m.subject.includes('updated'));
    expect(updates).toHaveLength(1);
    expect(updates[0].text).toContain('Writing: 7.0');
    expect(updates[0].text).not.toContain('AI-assessed');
    // The per-part "Writing reviewed" mails are not sent for a mock.
    expect(sent.some((m) => /Writing Part \d reviewed/.test(m.subject))).toBe(false);
  });

  it('a result released early with Writing unmarked gets a mail when faculty finish', async () => {
    const c = await setup();
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { writingMarking: 'faculty' } });
    await prisma.aiEvaluation.deleteMany({});
    expect(await release.evaluate(c.assignment.id, { force: true })).toBe('released');
    expect(sent[0].text).toContain('Writing: not given');

    await faculty.score(c.teacher.id, c.submissions[0].id, dto(6));
    await faculty.score(c.teacher.id, c.submissions[1].id, dto(6));

    const row = await prisma.mockTestAssignment.findUniqueOrThrow({ where: { id: c.assignment.id } });
    expect(Number(row.writingBandScore)).toBe(6);
    expect(Number(row.overallBandScore)).toBe(6.5);
    expect(sent.filter((m) => m.subject.includes('updated'))).toHaveLength(1);
  });

  it('scoring before any release still releases once, with one mail', async () => {
    const c = await setup();
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { writingMarking: 'faculty' } });
    await prisma.aiEvaluation.deleteMany({});
    await faculty.score(c.teacher.id, c.submissions[0].id, dto(6));
    expect(sent).toHaveLength(0);
    await faculty.score(c.teacher.id, c.submissions[1].id, dto(6));
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toContain('is ready');
  });
});
