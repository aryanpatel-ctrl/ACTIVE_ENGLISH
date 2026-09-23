import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FacultyService } from '../src/faculty/faculty.service';
import { ScoreWritingDto } from '../src/faculty/dto/score-writing.dto';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const mail = { send: async () => undefined } as never;
const aiEval = { evaluateSubmission: async () => undefined } as never;
const service = new FacultyService(prisma as never, mail, aiEval);

async function user(role: 'faculty' | 'student') {
  return prisma.user.create({
    data: {
      email: `${role}-${randomUUID()}@test.local`,
      passwordHash: await argon2.hash('Seeded1!'),
      fullName: `A ${role}`,
      role,
      status: 'active',
    },
  });
}

/** A submitted writing attempt waiting for review. */
async function submission() {
  const student = await user('student');
  const paper = await prisma.paper.create({
    data: { skill: 'writing', title: `W ${randomUUID()}`, status: 'published' },
  });
  const attempt = await prisma.testAttempt.create({
    data: {
      studentId: student.id,
      paperId: paper.id,
      durationSeconds: 3600,
      serverDeadline: new Date(Date.now() + 3_600_000),
      status: 'submitted',
      essayText: 'An essay of sufficient length for review.',
      wordCount: 250,
      submittedAt: new Date(),
    },
  });
  const row = await prisma.writingSubmission.create({
    data: {
      attemptId: attempt.id,
      studentId: student.id,
      taskType: 'task2',
      essayText: 'An essay of sufficient length for review.',
      wordCount: 250,
      status: 'pending',
    },
  });
  return { student, attempt, submission: row };
}

function scoreDto(over: Partial<Record<string, number | string>> = {}) {
  const dto = new ScoreWritingDto();
  Object.assign(dto, {
    taskAchievement: 6.5,
    coherenceCohesion: 6,
    lexicalResource: 6.5,
    grammarAccuracy: 6,
    feedbackText: 'Solid task response.',
    ...over,
  });
  return dto;
}

beforeAll(async () => { await prisma.$connect(); });
afterAll(async () => { await prisma.$disconnect(); });
beforeEach(async () => { await truncateAll(prisma as never); });

describe('FacultyService.claim', () => {
  it('claims a pending submission and marks it in review', async () => {
    const f = await user('faculty');
    const { submission: s } = await submission();

    await service.claim(f.id, s.id);

    const row = await prisma.writingSubmission.findUniqueOrThrow({ where: { id: s.id } });
    expect(row.assignedFacultyId).toBe(f.id);
    expect(row.status).toBe('in_review');
  });

  it('stops a second reviewer taking one already in review', async () => {
    const [first, second] = [await user('faculty'), await user('faculty')];
    const { submission: s } = await submission();

    await service.claim(first.id, s.id);

    // Two faculty opening the queue at once must not both own the same essay.
    await expect(service.claim(second.id, s.id)).rejects.toThrow(
      /Another faculty member is reviewing/,
    );

    const row = await prisma.writingSubmission.findUniqueOrThrow({ where: { id: s.id } });
    expect(row.assignedFacultyId).toBe(first.id);
  });

  it('lets the same reviewer re-open their own claim', async () => {
    const f = await user('faculty');
    const { submission: s } = await submission();

    await service.claim(f.id, s.id);
    await expect(service.claim(f.id, s.id)).resolves.toBeTruthy();
  });

  it('refuses to claim something already reviewed', async () => {
    const f = await user('faculty');
    const { submission: s } = await submission();
    await service.claim(f.id, s.id);
    await service.score(f.id, s.id, scoreDto());

    await expect(service.claim(f.id, s.id)).rejects.toThrow(/already reviewed/);
  });
});

describe('FacultyService.score', () => {
  it('averages the four criteria into an IELTS band and writes it back to the attempt', async () => {
    const f = await user('faculty');
    const { submission: s, attempt } = await submission();
    await service.claim(f.id, s.id);

    // 6.5 + 6 + 6.5 + 6 = 25 / 4 = 6.25 -> 6.5 by IELTS rounding
    await service.score(f.id, s.id, scoreDto());

    const score = await prisma.writingScore.findUniqueOrThrow({
      where: { submissionId: s.id },
    });
    expect(Number(score.bandScore)).toBe(6.5);
    expect(score.reviewedById).toBe(f.id);

    const row = await prisma.writingSubmission.findUniqueOrThrow({ where: { id: s.id } });
    expect(row.status).toBe('reviewed');

    // The student's attempt must reflect the reviewed band, not stay blank.
    const updated = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(Number(updated.bandScore)).toBe(6.5);
  });

  it('rejects bands outside 0-9 or off the half-band grid', async () => {
    const f = await user('faculty');
    const { submission: s } = await submission();
    await service.claim(f.id, s.id);

    for (const bad of [{ taskAchievement: 9.5 }, { taskAchievement: -1 }, { taskAchievement: 6.3 }]) {
      await expect(service.score(f.id, s.id, scoreDto(bad))).rejects.toThrow(
        /0–9 band in 0.5 steps/,
      );
    }
  });

  it('refuses a reviewer scoring someone else’s claim', async () => {
    const [owner, other] = [await user('faculty'), await user('faculty')];
    const { submission: s } = await submission();
    await service.claim(owner.id, s.id);

    await expect(service.score(other.id, s.id, scoreDto())).rejects.toThrow(
      /assigned to another faculty member/,
    );
  });

  it('refuses to score the same submission twice', async () => {
    const f = await user('faculty');
    const { submission: s } = await submission();
    await service.claim(f.id, s.id);
    await service.score(f.id, s.id, scoreDto());

    await expect(service.score(f.id, s.id, scoreDto({ taskAchievement: 8 }))).rejects.toThrow(
      /already reviewed/,
    );
  });

  it('can score an unclaimed submission directly', async () => {
    const f = await user('faculty');
    const { submission: s } = await submission();

    await service.score(f.id, s.id, scoreDto());

    const row = await prisma.writingSubmission.findUniqueOrThrow({ where: { id: s.id } });
    expect(row.status).toBe('reviewed');
    expect(row.assignedFacultyId).toBe(f.id);
  });
});
