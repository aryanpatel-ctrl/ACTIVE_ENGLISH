import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FacultyService } from '../src/faculty/faculty.service';
import { ScoreWritingDto } from '../src/faculty/dto/score-writing.dto';
import { withDelayedReads } from './delayed-prisma';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * Phase 0 safety net for docs/IMPROVEMENT_PLAN.md item 1.9 (faculty review).
 * "[KNOWN BUG -> plan X.Y]" tests use `it.fails`: they pass while the bug exists
 * and turn red once it is fixed — then switch them to plain `it`.
 */

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const mail = { send: async () => undefined } as never;
const aiEval = { evaluateSubmission: async () => undefined } as never;
const service = new FacultyService(prisma as never, mail, aiEval);

/** Both callers read the submission before either writes. */
const slowService = () =>
  new FacultyService(
    withDelayedReads(prisma, [
      { model: 'writingSubmission', method: 'findUnique', ms: 200 },
    ]) as never,
    mail,
    aiEval,
  );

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

async function submission(assignedFacultyId?: string, status: 'pending' | 'in_review' = 'pending') {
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
      status,
      assignedFacultyId: assignedFacultyId ?? null,
    },
  });
  return { student, attempt, submission: row };
}

function scoreDto() {
  const dto = new ScoreWritingDto();
  Object.assign(dto, {
    taskAchievement: 6.5,
    coherenceCohesion: 6,
    lexicalResource: 6.5,
    grammarAccuracy: 6,
    feedbackText: 'Solid task response.',
  });
  return dto;
}

beforeAll(async () => { await prisma.$connect(); });
afterAll(async () => { await prisma.$disconnect(); });
beforeEach(async () => { await truncateAll(prisma as never); });

describe('FacultyService.claim under concurrency', () => {
  it.fails('[KNOWN BUG -> plan 1.9] only one of two simultaneous claims wins', async () => {
    const [a, b] = [await user('faculty'), await user('faculty')];
    const { submission: s } = await submission();
    const slow = slowService();

    const results = await Promise.allSettled([slow.claim(a.id, s.id), slow.claim(b.id, s.id)]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  // KNOWN ISSUE -> plan 1.9: auto-assigned (pending) work can be taken over by
  // any other faculty member; the ownership check only guards in_review.
  it('KNOWN ISSUE: a different faculty member can claim a pending submission assigned to someone else', async () => {
    const [owner, other] = [await user('faculty'), await user('faculty')];
    const { submission: s } = await submission(owner.id, 'pending');

    await service.claim(other.id, s.id);

    const row = await prisma.writingSubmission.findUniqueOrThrow({ where: { id: s.id } });
    expect(row.assignedFacultyId).toBe(other.id);
  });

  it('refuses to claim a submission another reviewer already has in review', async () => {
    const [owner, other] = [await user('faculty'), await user('faculty')];
    const { submission: s } = await submission(owner.id, 'in_review');

    await expect(service.claim(other.id, s.id)).rejects.toThrow(/Another faculty member/);
  });
});

describe('FacultyService.score under concurrency', () => {
  it('scores a submission once and records the band', async () => {
    const f = await user('faculty');
    const { submission: s } = await submission(f.id, 'in_review');

    await service.score(f.id, s.id, scoreDto());

    const row = await prisma.writingSubmission.findUniqueOrThrow({
      where: { id: s.id },
      include: { score: true },
    });
    expect(row.status).toBe('reviewed');
    expect(Number(row.score?.bandScore)).toBe(6.5);
  });

  it('refuses a second score after the first completed', async () => {
    const f = await user('faculty');
    const { submission: s } = await submission(f.id, 'in_review');
    await service.score(f.id, s.id, scoreDto());

    await expect(service.score(f.id, s.id, scoreDto())).rejects.toThrow(/already reviewed/i);
  });

  it.fails('[KNOWN BUG -> plan 1.9] a double-clicked score notifies the student once', async () => {
    const f = await user('faculty');
    const { submission: s, student } = await submission(f.id, 'in_review');
    const slow = slowService();

    await Promise.allSettled([
      slow.score(f.id, s.id, scoreDto()),
      slow.score(f.id, s.id, scoreDto()),
    ]);

    const notifications = await prisma.notification.count({ where: { userId: student.id } });
    expect(notifications).toBe(1);
  });
});
