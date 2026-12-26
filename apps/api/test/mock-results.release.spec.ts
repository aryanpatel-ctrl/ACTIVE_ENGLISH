import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MockReleaseService } from '../src/mock-tests/mock-release.service';
import { MockLifecycleService } from '../src/mock-tests/mock-lifecycle.service';
import { MockTestsService } from '../src/mock-tests/mock-tests.service';
import { StudentService } from '../src/student/student.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * Mock results are held back until marking is complete, then released once and mailed once.
 *  - Reading and Listening are marked at once but hidden;
 *  - Writing is scored by faculty (default) or taken from the AI on a mock set to AI marking;
 *  - a paper the student never sat does not hold the result back once the mock has ended;
 *  - a student sees nothing, not even in the JSON, before release.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const sent: Array<{ to: string; subject: string; text: string }> = [];
const mail = { send: async (m: { to: string; subject: string; text: string }) => void sent.push(m) } as never;
const release = new MockReleaseService(prisma as never, mail);
const mocks = new MockTestsService(prisma as never, mail, release);
const students = new StudentService(prisma as never);

type Ctx = Awaited<ReturnType<typeof setup>>;
const user = async (role: 'admin' | 'student' | 'faculty') =>
  prisma.user.create({
    data: { email: `${role}-${randomUUID()}@test.local`, passwordHash: await argon2.hash('Seeded1!'), fullName: `${role} one`, role, status: 'active' },
  });
const paper = (skill: 'reading' | 'listening' | 'writing') =>
  prisma.paper.create({ data: { skill, title: `${skill} ${randomUUID()}`, status: 'published' } });

async function setup(opts: { marking?: 'faculty' | 'ai'; ended?: boolean } = {}) {
  const [admin, student, faculty] = [await user('admin'), await user('student'), await user('faculty')];
  const [r, l, w] = await Promise.all([paper('reading'), paper('listening'), paper('writing')]);
  const mock = await prisma.mockTest.create({
    data: {
      title: 'Mock',
      status: opts.ended ? 'completed' : 'live',
      createdById: admin.id,
      readingPaperId: r.id,
      listeningPaperId: l.id,
      writingPaperId: w.id,
      writingMarking: opts.marking ?? 'faculty',
      scheduledLaunchAt: new Date(Date.now() - 3_600_000),
      availableUntil: opts.ended ? new Date(Date.now() - 60_000) : new Date(Date.now() + 3_600_000),
    },
  });
  const assignment = await prisma.mockTestAssignment.create({
    data: { mockTestId: mock.id, studentId: student.id, status: 'in_progress' },
  });
  return { admin, student, faculty, r, l, w, mock, assignment };
}

const sit = (c: Ctx, paperId: string, status: 'submitted' | 'auto_submitted' | 'in_progress' = 'submitted') =>
  prisma.testAttempt.create({
    data: {
      studentId: c.student.id,
      paperId,
      mockTestId: c.mock.id,
      durationSeconds: 3600,
      serverDeadline: new Date(Date.now() + 3_600_000),
      status,
      submittedAt: status === 'in_progress' ? null : new Date(),
    },
  });

/** Reading and Listening marked, as the submit does it. */
const markRL = (c: Ctx, reading = 7, listening = 6.5) =>
  prisma.mockTestAssignment.update({
    where: { id: c.assignment.id },
    data: { readingBandScore: reading, listeningBandScore: listening },
  });

async function writingAttempt(c: Ctx, bands?: { faculty?: [number, number]; ai?: [number, number] }) {
  const attempt = await sit(c, c.w.id);
  for (const [i, taskType] of (['task1', 'task2'] as const).entries()) {
    const sub = await prisma.writingSubmission.create({
      data: {
        attemptId: attempt.id,
        studentId: c.student.id,
        taskType,
        essayText: 'text',
        wordCount: 200,
        status: bands?.faculty ? 'reviewed' : 'pending',
        assignedFacultyId: c.faculty.id,
      },
    });
    if (bands?.faculty) {
      await prisma.writingScore.create({
        data: {
          submissionId: sub.id,
          taskAchievement: 6, coherenceCohesion: 6, lexicalResource: 6, grammarAccuracy: 6,
          bandScore: bands.faculty[i],
          reviewedById: c.faculty.id,
        },
      });
    }
    if (bands?.ai) {
      await prisma.aiEvaluation.create({
        data: { submissionId: sub.id, status: 'completed', overallBand: bands.ai[i] },
      });
    }
  }
  return attempt;
}

const fresh = (c: Ctx) => prisma.mockTestAssignment.findUniqueOrThrow({ where: { id: c.assignment.id } });

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  sent.length = 0;
});

describe('release rules', () => {
  it('holds the result while Writing is unmarked, then releases once with one mail', async () => {
    const c = await setup();
    await sit(c, c.r.id);
    await sit(c, c.l.id);
    await markRL(c);
    await writingAttempt(c); // submitted, nobody has scored it

    expect(await release.evaluate(c.assignment.id)).toBe('waiting');
    expect((await fresh(c)).resultsReleasedAt).toBeNull();
    expect(sent).toHaveLength(0);

    // Faculty score both tasks: Task 1 6.0, Task 2 7.0 -> (6 + 2 x 7) / 3 = 6.67 -> 6.5
    await prisma.writingSubmission.updateMany({ where: { studentId: c.student.id }, data: { status: 'reviewed' } });
    const subs = await prisma.writingSubmission.findMany({ where: { studentId: c.student.id }, orderBy: { taskType: 'asc' } });
    await prisma.writingScore.createMany({
      data: subs.map((s, i) => ({
        submissionId: s.id, taskAchievement: 6, coherenceCohesion: 6, lexicalResource: 6, grammarAccuracy: 6,
        bandScore: i === 0 ? 6 : 7, reviewedById: c.faculty.id,
      })),
    });

    expect(await release.evaluate(c.assignment.id)).toBe('released');
    const row = await fresh(c);
    expect(row.resultsReleasedAt).not.toBeNull();
    expect(Number(row.writingBandScore)).toBe(6.5);
    expect(row.writingBandSource).toBe('faculty');
    expect(Number(row.overallBandScore)).toBe(6.5); // (7 + 6.5 + 6.5) / 3 = 6.67 -> 6.5
    expect(row.status).toBe('completed');

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe(c.student.email);
    expect(sent[0].text).toContain('Reading: 7.0');
    expect(sent[0].text).toContain('Listening: 6.5');
    expect(sent[0].text).toContain('Writing: 6.5');
    expect(sent[0].text).not.toContain('AI-assessed');
    expect(await prisma.notification.count({ where: { type: 'mock_result_released' } })).toBe(1);

    expect(await release.evaluate(c.assignment.id)).toBe('unchanged');
    expect(sent).toHaveLength(1);
  });

  it('two checks at the same moment release and mail once', async () => {
    const c = await setup();
    await sit(c, c.r.id); await sit(c, c.l.id); await markRL(c);
    await writingAttempt(c, { faculty: [6, 6] });
    const outcomes = await Promise.all([release.evaluate(c.assignment.id), release.evaluate(c.assignment.id)]);
    expect(outcomes.filter((o) => o === 'released')).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it('AI marking releases on the AI band, labels it, and a later faculty score updates it with a second mail', async () => {
    const c = await setup({ marking: 'ai' });
    await sit(c, c.r.id); await sit(c, c.l.id); await markRL(c);
    const attempt = await writingAttempt(c, { ai: [6, 6] });

    expect(await release.evaluate(c.assignment.id)).toBe('released');
    let row = await fresh(c);
    expect(Number(row.writingBandScore)).toBe(6);
    expect(row.writingBandSource).toBe('ai');
    expect(sent[0].text).toContain('Writing: 6.0 (AI-assessed)');

    // Faculty disagree: both tasks 7.
    const subs = await prisma.writingSubmission.findMany({ where: { attemptId: attempt.id } });
    await prisma.writingSubmission.updateMany({ where: { attemptId: attempt.id }, data: { status: 'reviewed' } });
    await prisma.writingScore.createMany({
      data: subs.map((s) => ({ submissionId: s.id, taskAchievement: 7, coherenceCohesion: 7, lexicalResource: 7, grammarAccuracy: 7, bandScore: 7, reviewedById: c.faculty.id })),
    });
    expect(await release.evaluate(c.assignment.id)).toBe('updated');
    row = await fresh(c);
    expect(Number(row.writingBandScore)).toBe(7);
    expect(row.writingBandSource).toBe('faculty');
    expect(sent).toHaveLength(2);
    expect(sent[1].subject).toContain('updated');
  });

  it('AI marking waits when the AI has not finished or failed, and never releases a zero', async () => {
    const c = await setup({ marking: 'ai' });
    await sit(c, c.r.id); await sit(c, c.l.id); await markRL(c);
    const attempt = await writingAttempt(c);
    const subs = await prisma.writingSubmission.findMany({ where: { attemptId: attempt.id } });
    await prisma.aiEvaluation.create({ data: { submissionId: subs[0].id, status: 'completed', overallBand: 6 } });
    await prisma.aiEvaluation.create({ data: { submissionId: subs[1].id, status: 'failed', overallBand: 0 } });
    expect(await release.evaluate(c.assignment.id)).toBe('waiting');
    expect(sent).toHaveLength(0);
  });

  it('a skipped Writing paper does not hold the result once the mock has ended; no overall band', async () => {
    const c = await setup({ ended: true });
    await sit(c, c.r.id); await sit(c, c.l.id); await markRL(c);
    expect(await release.evaluate(c.assignment.id)).toBe('released');
    const row = await fresh(c);
    expect(row.overallBandScore).toBeNull();
    expect(row.writingBandScore).toBeNull();
    expect(sent[0].text).toContain('Writing: not given');
    expect(sent[0].text).toContain('Overall: not given');
  });

  it('while the mock is still running a paper not yet sat holds the result', async () => {
    const c = await setup();
    await sit(c, c.r.id); await sit(c, c.l.id); await markRL(c);
    expect(await release.evaluate(c.assignment.id)).toBe('waiting');
  });

  it('a paper still being sat after the mock ended holds the result until it is closed', async () => {
    const c = await setup({ ended: true });
    await sit(c, c.r.id); await markRL(c, 7, 6);
    await sit(c, c.l.id, 'in_progress');
    expect(await release.evaluate(c.assignment.id)).toBe('waiting');
  });

  it('a student who sat nothing gets nothing, and a cancelled mock releases nothing', async () => {
    const c = await setup({ ended: true });
    expect(await release.evaluate(c.assignment.id)).toBe('waiting');
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'cancelled' } });
    await sit(c, c.r.id); await markRL(c);
    expect(await release.evaluate(c.assignment.id)).toBe('unchanged');
  });

  it('"release now" gives a student what exists, records it, and can be mailed again', async () => {
    const c = await setup();
    await sit(c, c.r.id); await markRL(c, 7, 6);
    const out = await mocks.releaseNow(c.mock.id);
    expect(out).toEqual({ released: 1, waiting: 0 });
    expect(sent[0].text).toContain('Writing: not given');
    expect(await prisma.auditLog.count({ where: { action: 'mock_test.release_forced' } })).toBe(1);
    await mocks.resendResult(c.mock.id, c.assignment.id);
    expect(sent).toHaveLength(2);
  });

  it('sweep releases an AI-marked result that became ready without a request', async () => {
    const c = await setup({ marking: 'ai' });
    await sit(c, c.r.id); await sit(c, c.l.id); await markRL(c);
    await writingAttempt(c, { ai: [6.5, 6.5] });
    expect(await release.sweep()).toBe(1);
    expect(sent).toHaveLength(1);
  });
});

describe('what a student sees', () => {
  it('no band of any kind before release, the real ones after', async () => {
    const c = await setup();
    await sit(c, c.r.id); await sit(c, c.l.id); await markRL(c);
    await prisma.mockTestAssignment.update({ where: { id: c.assignment.id }, data: { overallBandScore: 6.5, writingBandScore: 6 } });

    const before = (await students.getAssignment(c.student.id, c.assignment.id)) as any;
    expect(before.resultsReleased).toBe(false);
    expect([before.readingBandScore, before.listeningBandScore, before.writingBandScore, before.overallBandScore]).toEqual([null, null, null, null]);

    const progress = (await students.getProgress(c.student.id)) as any;
    expect(progress.history).toHaveLength(0); // the sittings behind the mock are left out too
    expect(progress.averages.overall).toBeNull();
    expect(progress.averages.reading).toBeNull();
    expect(JSON.stringify(progress)).not.toMatch(/"(reading|listening|overall)BandScore":\s*[1-9]/);

    await prisma.mockTestAssignment.update({ where: { id: c.assignment.id }, data: { resultsReleasedAt: new Date() } });
    const after = (await students.getAssignment(c.student.id, c.assignment.id)) as any;
    expect(after.resultsReleased).toBe(true);
    expect(after.readingBandScore).toBe(7);
    expect(after.overallBandScore).toBe(6.5);
  });
});

describe('what a student can find out about a mock', () => {
  it('a draft or cancelled mock does not appear on the dashboard or by direct link', async () => {
    const c = await setup();
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'draft' } });
    expect(((await students.getProgress(c.student.id)) as any).mocks.counts.assigned).toBe(0);
    expect(((await students.getProgress(c.student.id)) as any).mocks.counts.assigned).toBe(0);
    await expect(students.getAssignment(c.student.id, c.assignment.id)).rejects.toThrow(/not found/i);
    expect(((await students.listAssignments(c.student.id)) as any).total).toBe(0);

    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'live' } });
    expect(((await students.getProgress(c.student.id)) as any).mocks.counts.assigned).toBe(1);
    await expect(students.getAssignment(c.student.id, c.assignment.id)).resolves.toMatchObject({ id: c.assignment.id });

    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'cancelled' } });
    await expect(students.getAssignment(c.student.id, c.assignment.id)).rejects.toThrow(/not found/i);
  });
});

describe('a released result that changes afterwards', () => {
  it('a regrade of Reading after release (a late sync) updates the bands and tells the student once', async () => {
    const c = await setup();
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { writingPaperId: null } });
    const reading = await sit(c, c.r.id);
    await sit(c, c.l.id);
    await prisma.testAttempt.update({ where: { id: reading.id }, data: { bandScore: 5 } });
    await prisma.testAttempt.updateMany({ where: { paperId: c.l.id }, data: { bandScore: 6 } });
    await markRL(c, 5, 6);
    expect(await release.evaluate(c.assignment.id)).toBe('released');
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toContain('Reading: 5.0');

    // The late sync regrades the Reading sitting; it no longer writes the assignment itself.
    await prisma.testAttempt.update({ where: { id: reading.id }, data: { bandScore: 7 } });
    const outcomes = await Promise.all([release.evaluate(c.assignment.id), release.evaluate(c.assignment.id)]);
    expect(outcomes.filter((o) => o === 'updated')).toHaveLength(1); // two checks at once: one change, one mail
    const row = await fresh(c);
    expect(Number(row.readingBandScore)).toBe(7);
    expect(Number(row.overallBandScore)).toBe(6.5);
    expect(sent).toHaveLength(2);
    expect(sent[1].subject).toContain('updated');
    expect(sent[1].text).toContain('Reading: 7.0');
    expect(await release.evaluate(c.assignment.id)).toBe('unchanged');
  });

  it('the sweep picks up a faculty score whose release check failed at the time', async () => {
    const c = await setup({ marking: 'ai' });
    await sit(c, c.r.id); await sit(c, c.l.id); await markRL(c);
    const attempt = await writingAttempt(c, { ai: [6, 6] });
    expect(await release.evaluate(c.assignment.id)).toBe('released');
    // Faculty score both tasks, but nobody ran the release check (it failed and was only logged).
    const subs = await prisma.writingSubmission.findMany({ where: { attemptId: attempt.id } });
    await prisma.writingSubmission.updateMany({ where: { attemptId: attempt.id }, data: { status: 'reviewed' } });
    await prisma.writingScore.createMany({
      data: subs.map((s) => ({ submissionId: s.id, taskAchievement: 7, coherenceCohesion: 7, lexicalResource: 7, grammarAccuracy: 7, bandScore: 7, reviewedById: c.faculty.id })),
    });
    await release.sweep();
    expect(Number((await fresh(c)).writingBandScore)).toBe(7);
    expect(sent.filter((m) => m.subject.includes('updated'))).toHaveLength(1);
  });
});

describe('sittings of a mock the student may not see', () => {
  it('a cancelled mock that was never released adds nothing to practice counts, averages or history', async () => {
    const c = await setup();
    await sit(c, c.r.id); await markRL(c);
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'cancelled' } });
    const progress = (await students.getProgress(c.student.id)) as any;
    expect(progress.history).toHaveLength(0);
    expect(progress.practice.counts).toEqual({ reading: 0, listening: 0, writing: 0 });
    expect(progress.averages.reading).toBeNull();
  });

  it('a released mock still shows its sittings, and practice sittings are untouched', async () => {
    const c = await setup();
    const sat = await sit(c, c.r.id);
    await prisma.testAttempt.update({ where: { id: sat.id }, data: { bandScore: 7 } });
    await markRL(c);
    await prisma.mockTestAssignment.update({ where: { id: c.assignment.id }, data: { resultsReleasedAt: new Date() } });
    const practice = await prisma.testAttempt.create({
      data: { studentId: c.student.id, paperId: c.l.id, durationSeconds: 3600, serverDeadline: new Date(), status: 'submitted', submittedAt: new Date(), bandScore: 6 },
    });
    const progress = (await students.getProgress(c.student.id)) as any;
    expect(progress.history.map((h: any) => h.id).sort()).toEqual([sat.id, practice.id].sort());
  });
});

describe('clock-driven life of a mock', () => {
  const lifecycle = () => new MockLifecycleService(prisma as never, mail, release);

  it('opens a scheduled mock at its start time and closes it at its end time', async () => {
    const c = await setup();
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'scheduled', scheduledLaunchAt: new Date(Date.now() + 60_000), availableUntil: new Date(Date.now() + 3_600_000) } });
    const svc = lifecycle();
    await svc.tick();
    expect((await prisma.mockTest.findUniqueOrThrow({ where: { id: c.mock.id } })).status).toBe('scheduled');
    await svc.tick(new Date(Date.now() + 120_000));
    expect((await prisma.mockTest.findUniqueOrThrow({ where: { id: c.mock.id } })).status).toBe('live');
    await svc.tick(new Date(Date.now() + 2 * 3_600_000));
    expect((await prisma.mockTest.findUniqueOrThrow({ where: { id: c.mock.id } })).status).toBe('completed');
  });

  it('sends the 24-hour and 15-minute reminders once each, and not to a student who already finished', async () => {
    const c = await setup();
    const other = await user('student');
    await prisma.mockTestAssignment.create({ data: { mockTestId: c.mock.id, studentId: other.id, status: 'completed' } });
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'scheduled', scheduledLaunchAt: new Date(Date.now() + 20 * 3_600_000), availableUntil: new Date(Date.now() + 30 * 3_600_000) } });
    const svc = lifecycle();
    await svc.tick();
    await svc.tick();
    expect(sent.map((m) => m.to)).toEqual([c.student.email]);
    expect(sent[0].subject).toContain('tomorrow');

    await svc.tick(new Date(Date.now() + 20 * 3_600_000 - 10 * 60_000));
    expect(sent).toHaveLength(2);
    expect(sent[1].subject).toContain('15 minutes');
    await svc.tick(new Date(Date.now() + 20 * 3_600_000 - 5 * 60_000));
    expect(sent).toHaveLength(2);
    expect(await prisma.notification.count({ where: { type: 'mock_reminder' } })).toBe(2);
  });

  it('skips the 24-hour mail for a mock that starts within the hour', async () => {
    const c = await setup();
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'scheduled', scheduledLaunchAt: new Date(Date.now() + 30 * 60_000) } });
    await lifecycle().tick();
    expect(sent).toHaveLength(0);
  });
});

describe('cancelling a mock', () => {
  it('tells the assigned students, hides it from them, and releases nothing', async () => {
    const c = await setup();
    const other = await user('student');
    await prisma.mockTestAssignment.create({ data: { mockTestId: c.mock.id, studentId: other.id, status: 'not_started' } });
    await sit(c, c.r.id); await markRL(c);

    await mocks.cancel(c.mock.id, c.admin.id);

    const notices = await prisma.notification.findMany({ where: { title: 'Mock cancelled' } });
    expect(notices.map((n) => n.userId).sort()).toEqual([c.student.id, other.id].sort());
    expect(notices[0].message).toContain('has been cancelled');
    await expect(students.getAssignment(c.student.id, c.assignment.id)).rejects.toThrow(/not found/i);
    expect(await release.evaluate(c.assignment.id)).toBe('unchanged');
    expect(sent).toHaveLength(0);
    await expect(mocks.cancel(c.mock.id, c.admin.id)).rejects.toThrow(/Only scheduled or live/);
  });

  it('a draft cannot be cancelled (there is nothing to cancel), and no notice goes out', async () => {
    const c = await setup();
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'draft' } });
    await expect(mocks.cancel(c.mock.id, c.admin.id)).rejects.toThrow(/Only scheduled or live/);
    expect(await prisma.notification.count({ where: { title: 'Mock cancelled' } })).toBe(0);
  });
});

describe('scheduling rules', () => {
  const base = async () => {
    const c = await setup();
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'scheduled', scheduledLaunchAt: new Date(Date.now() + 3_600_000), availableUntil: new Date(Date.now() + 5 * 3_600_000) } });
    return c;
  };

  it('refuses a start time in the past, on create and on update', async () => {
    const c = await setup();
    await expect(
      mocks.create({ title: 'Mock', audienceMode: 'all', scheduledLaunchAt: new Date(Date.now() - 3_600_000).toISOString() } as never, c.admin.id),
    ).rejects.toThrow(/future/);
    const draft = await prisma.mockTest.update({ where: { id: c.mock.id }, data: { status: 'draft' } });
    await expect(
      mocks.update(draft.id, { scheduledLaunchAt: new Date(Date.now() - 3_600_000).toISOString() } as never, c.admin.id),
    ).rejects.toThrow(/future/);
  });

  it('a scheduled mock can be edited until its start time, not after', async () => {
    const c = await base();
    await mocks.update(c.mock.id, { title: 'Renamed' } as never, c.admin.id);
    await prisma.mockTest.update({ where: { id: c.mock.id }, data: { scheduledLaunchAt: new Date(Date.now() - 1000) } });
    await expect(mocks.update(c.mock.id, { title: 'Again' } as never, c.admin.id)).rejects.toThrow(/started/);
    await expect(mocks.update(c.mock.id, { readingPaperId: c.r.id } as never, c.admin.id)).rejects.toThrow(/started/);
    await expect(mocks.update(c.mock.id, { studentIds: [] } as never, c.admin.id)).rejects.toThrow(/started/);
  });

  it('once anyone has sat a paper the mock is frozen, but the closing time may move later', async () => {
    const c = await base();
    await sit(c, c.r.id, 'in_progress');
    await expect(mocks.update(c.mock.id, { writingPaperId: c.w.id } as never, c.admin.id)).rejects.toThrow(/started/);
    const later = new Date(Date.now() + 8 * 3_600_000).toISOString();
    await mocks.update(c.mock.id, { availableUntil: later, instructions: 'Bring ID' } as never, c.admin.id);
    expect((await prisma.mockTest.findUniqueOrThrow({ where: { id: c.mock.id } })).instructions).toBe('Bring ID');
    await expect(
      mocks.update(c.mock.id, { availableUntil: new Date(Date.now() + 2 * 3_600_000).toISOString() } as never, c.admin.id),
    ).rejects.toThrow(/later/);
  });
});

describe('AI marking needs a real AI provider in production', () => {
  it('ignores a band that came from the mock provider in production, and uses it in development', async () => {
    const c = await setup({ marking: 'ai' });
    await sit(c, c.r.id); await sit(c, c.l.id); await markRL(c);
    const attempt = await writingAttempt(c);
    const subs = await prisma.writingSubmission.findMany({ where: { attemptId: attempt.id } });
    for (const sub of subs) {
      await prisma.aiEvaluation.create({ data: { submissionId: sub.id, status: 'completed', overallBand: 5, provider: 'mock' } });
    }
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      expect(await release.evaluate(c.assignment.id)).toBe('waiting');
      expect(sent).toHaveLength(0);
    } finally {
      process.env.NODE_ENV = before;
    }
    expect(await release.evaluate(c.assignment.id)).toBe('released');
  });

  it('refuses to save a mock set to AI marking in production without a provider key', async () => {
    const c = await setup();
    const keys = ['GEMINI_API_KEY', 'OPENAI_API_KEY'] as const;
    const saved = { NODE_ENV: process.env.NODE_ENV, GEMINI_API_KEY: process.env.GEMINI_API_KEY, OPENAI_API_KEY: process.env.OPENAI_API_KEY };
    process.env.NODE_ENV = 'production';
    for (const key of keys) delete process.env[key];
    try {
      await expect(
        mocks.create({ title: 'AI mock', audienceMode: 'all', writingMarking: 'ai' } as never, c.admin.id),
      ).rejects.toThrow(/AI provider/);
      await mocks.create({ title: 'Faculty mock', audienceMode: 'all', writingMarking: 'faculty' } as never, c.admin.id);
      process.env.GEMINI_API_KEY = 'configured';
      await mocks.create({ title: 'AI mock', audienceMode: 'all', writingMarking: 'ai' } as never, c.admin.id);
    } finally {
      process.env.NODE_ENV = saved.NODE_ENV;
      for (const key of keys) {
        if (saved[key] === undefined) delete process.env[key];
        else process.env[key] = saved[key];
      }
    }
  });
});
