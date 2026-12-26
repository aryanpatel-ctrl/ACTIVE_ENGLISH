import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AttemptsService } from '../src/attempts/attempts.service';
import { FacultyService } from '../src/faculty/faculty.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md 2.3. A student whose connection drops keeps sitting the exam: the browser
 * keeps their answers and sends them when the connection returns. If that happens after the deadline,
 * the server accepts what was captured before the deadline for a short time, once, and only when the
 * attempt really went quiet before the deadline. These tests cover the server's side.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const noop = async () => undefined;
const faculty = new FacultyService(prisma as never, { send: noop } as never, { evaluateSubmission: noop } as never);
const service = new AttemptsService(
  prisma as never,
  { setAttemptDeadline: noop, clearAttemptDeadline: noop } as never,
  { setAutoSubmitHandler: noop, scheduleAutoSubmit: noop, cancelAutoSubmit: noop } as never,
  faculty as never,
);

let studentId: string;
let paperId: string;
let questionIds: string[];

async function seedReading() {
  studentId = randomUUID();
  paperId = randomUUID();
  await prisma.user.create({ data: { id: studentId, email: `s-${studentId}@test.local`, passwordHash: 'x', fullName: 'S', role: 'student', status: 'active' } });
  await prisma.paper.create({ data: { id: paperId, skill: 'reading', title: 'Ten', status: 'published' } });
  const section = await prisma.section.create({ data: { paperId, sectionType: 'reading_passage', orderIndex: 1, title: 'P1', passageText: '<p>x</p>' } });
  questionIds = [];
  for (let i = 1; i <= 10; i += 1) {
    const q = await prisma.question.create({
      data: { skill: 'reading', questionType: 'multiple_choice_one', marks: 1, payload: { primitive: 'radio_select', prompt: `Q${i}`, options: ['A', 'B'].map((id) => ({ id, label: id })), correct_answer: 'B' } as never },
    });
    await prisma.paperQuestion.create({ data: { paperId, questionId: q.id, orderIndex: i, sectionId: section.id } });
    questionIds.push(q.id);
  }
}
const right = (i: number, at: Date) => ({ questionId: questionIds[i], studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' }, capturedAt: at.toISOString() });
const wrong = (i: number, at: Date) => ({ questionId: questionIds[i], studentAnswer: { primitive: 'radio_select', selected_option_id: 'A' }, capturedAt: at.toISOString() });

/** An attempt that went quiet 10 minutes in, whose deadline passed `ago` ms ago and was closed by the server. */
async function closedAfterDrop(opts: { agoMs?: number; lastContactMsBeforeDeadline?: number } = {}) {
  const { agoMs = 60_000, lastContactMsBeforeDeadline = 600_000 } = opts;
  const attempt = await service.start(studentId, { paperId });
  const deadline = new Date(Date.now() - agoMs);
  await prisma.testAttempt.update({
    where: { id: attempt.id },
    data: { serverDeadline: deadline, lastHeartbeatAt: new Date(deadline.getTime() - lastContactMsBeforeDeadline) },
  });
  await service.autoSubmitExpired(attempt.id);
  const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
  expect(row.status).toBe('auto_submitted');
  return { attemptId: attempt.id, deadline };
}

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => { await truncateAll(prisma as never); await seedReading(); });
afterEach(() => vi.unstubAllEnvs());

describe('a connection drop does not end the sitting', () => {
  it('the progress poll no longer expires an attempt that has been quiet for ten minutes', async () => {
    const attempt = await service.start(studentId, { paperId });
    await prisma.testAttempt.update({ where: { id: attempt.id }, data: { lastHeartbeatAt: new Date(Date.now() - 10 * 60_000) } });
    const out: any = await service.remaining(studentId, attempt.id);
    expect(out.status).toBe('in_progress');
    await expect(service.heartbeat(studentId, attempt.id)).resolves.toMatchObject({ ok: true });
    await expect(service.autosave(studentId, attempt.id, { answers: [right(0, new Date())] } as never)).resolves.toMatchObject({ ok: true });
  });

  it('opening the page afresh after a long silence still ends the old sitting (refresh rule unchanged)', async () => {
    const attempt = await service.start(studentId, { paperId });
    await prisma.testAttempt.update({ where: { id: attempt.id }, data: { lastHeartbeatAt: new Date(Date.now() - 10 * 60_000), startedAt: new Date(Date.now() - 20 * 60_000) } });
    const out: any = await service.getForStudent(studentId, attempt.id);
    expect(out.status).toBe('expired');
  });
});

describe('late sync after the deadline', () => {
  it('accepts answers captured before the deadline, regrades, and flags the attempt', async () => {
    const { attemptId, deadline } = await closedAfterDrop();
    expect(Number((await prisma.testAttempt.findUniqueOrThrow({ where: { id: attemptId } })).rawScore)).toBe(0);
    const before = new Date(deadline.getTime() - 30_000);
    const out: any = await service.lateSync(studentId, attemptId, { answers: [right(0, before), right(1, before), wrong(2, before)] } as never);
    expect(out).toMatchObject({ ok: true, accepted: 3, ignored: 0 });
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attemptId } });
    expect(Number(row.rawScore)).toBe(2);
    expect(Number(row.maxScore)).toBe(10);
    expect(row.lateSyncedAt).not.toBeNull();
    expect(await prisma.auditLog.count({ where: { action: 'attempt.late_sync', target: attemptId } })).toBe(1);
  });

  it('replaces an answer that was already saved online when the offline change is newer, and keeps the server copy when it is newer', async () => {
    // Q0 and Q1 were saved online as wrong answers ("A") early on; then the connection dropped.
    const attempt = await service.start(studentId, { paperId });
    await service.autosave(studentId, attempt.id, { answers: [
      { questionId: questionIds[0], studentAnswer: { primitive: 'radio_select', selected_option_id: 'A' } },
      { questionId: questionIds[1], studentAnswer: { primitive: 'radio_select', selected_option_id: 'A' } },
    ] } as never);
    const deadline = new Date(Date.now() - 60_000);
    await prisma.testAttempt.update({
      where: { id: attempt.id },
      data: { serverDeadline: deadline, lastHeartbeatAt: new Date(deadline.getTime() - 600_000) },
    });
    // The server's copy of Q0 is old (20 minutes before the deadline); Q1's is recent (10 s before).
    await prisma.$executeRaw`UPDATE answers SET updated_at = ${new Date(deadline.getTime() - 1_200_000)} WHERE question_id = ${questionIds[0]}::uuid`;
    await prisma.$executeRaw`UPDATE answers SET updated_at = ${new Date(deadline.getTime() - 10_000)} WHERE question_id = ${questionIds[1]}::uuid`;
    await service.autoSubmitExpired(attempt.id); // grading must not make these look newer than they are

    const captured = new Date(deadline.getTime() - 30_000);
    const out: any = await service.lateSync(studentId, attempt.id, { answers: [right(0, captured), right(1, captured)] } as never);
    expect(out.ok).toBe(true);
    const stored = await prisma.answer.findMany({ where: { attemptId: attempt.id } });
    const byQuestion = Object.fromEntries(stored.map((row) => [row.questionId, (row.studentAnswer as any).selected_option_id]));
    expect(byQuestion[questionIds[0]]).toBe('B'); // the offline change won
    expect(byQuestion[questionIds[1]]).toBe('A'); // a save newer than the capture is not overwritten
    expect(Number((await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } })).rawScore)).toBe(1);
  });

  it('ignores answers captured after the deadline', async () => {
    const { attemptId, deadline } = await closedAfterDrop();
    const out: any = await service.lateSync(studentId, attemptId, {
      answers: [right(0, new Date(deadline.getTime() - 5_000)), right(1, new Date(deadline.getTime() + 30_000))],
    } as never);
    expect(out).toMatchObject({ accepted: 1, ignored: 1 });
    expect(Number((await prisma.testAttempt.findUniqueOrThrow({ where: { id: attemptId } })).rawScore)).toBe(1);
  });

  it('is safe to repeat: a retry after a lost reply changes nothing', async () => {
    const { attemptId, deadline } = await closedAfterDrop();
    const body = { answers: [right(0, new Date(deadline.getTime() - 5_000))] } as never;
    await service.lateSync(studentId, attemptId, body);
    const again: any = await service.lateSync(studentId, attemptId, body);
    expect(again).toMatchObject({ ok: true, alreadySynced: true });
    expect(await prisma.auditLog.count({ where: { action: 'attempt.late_sync' } })).toBe(1);
  });

  it('refuses when the attempt was in contact right up to the deadline (no drop happened)', async () => {
    const { attemptId, deadline } = await closedAfterDrop({ lastContactMsBeforeDeadline: 10_000 });
    await expect(service.lateSync(studentId, attemptId, { answers: [right(0, new Date(deadline.getTime() - 3_000))] } as never)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses after the window has passed, and the window is 10 minutes unless set otherwise', async () => {
    const { attemptId, deadline } = await closedAfterDrop({ agoMs: 11 * 60_000 });
    await expect(service.lateSync(studentId, attemptId, { answers: [right(0, new Date(deadline.getTime() - 3_000))] } as never)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts a sync just inside the default window', async () => {
    const { attemptId, deadline } = await closedAfterDrop({ agoMs: 9 * 60_000 });
    await expect(service.lateSync(studentId, attemptId, { answers: [right(0, new Date(deadline.getTime() - 3_000))] } as never)).resolves.toMatchObject({ ok: true, accepted: 1 });
  });

  it('the window can be set longer', async () => {
    vi.stubEnv('OFFLINE_SYNC_WINDOW_MINUTES', '15');
    const { attemptId, deadline } = await closedAfterDrop({ agoMs: 12 * 60_000 });
    await expect(service.lateSync(studentId, attemptId, { answers: [right(0, new Date(deadline.getTime() - 3_000))] } as never)).resolves.toMatchObject({ ok: true });
  });

  it('can be switched off', async () => {
    vi.stubEnv('OFFLINE_SYNC_WINDOW_MINUTES', '0');
    const { attemptId, deadline } = await closedAfterDrop();
    await expect(service.lateSync(studentId, attemptId, { answers: [right(0, new Date(deadline.getTime() - 3_000))] } as never)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuses an attempt the student submitted or left, and someone else’s attempt', async () => {
    const submitted = await service.start(studentId, { paperId });
    await service.submit(studentId, submitted.id);
    await expect(service.lateSync(studentId, submitted.id, { answers: [] } as never)).rejects.toBeInstanceOf(BadRequestException);

    const { attemptId, deadline } = await closedAfterDrop();
    await expect(service.lateSync(randomUUID(), attemptId, { answers: [right(0, new Date(deadline.getTime() - 3_000))] } as never)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('only keeps answers for questions that belong to the paper', async () => {
    const { attemptId, deadline } = await closedAfterDrop();
    const out: any = await service.lateSync(studentId, attemptId, {
      answers: [right(0, new Date(deadline.getTime() - 5_000)), { questionId: randomUUID(), studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' }, capturedAt: new Date(deadline.getTime() - 5_000).toISOString() }],
    } as never);
    expect(out).toMatchObject({ accepted: 1, ignored: 1 });
  });
});

describe('late sync of a writing attempt', () => {
  it('replaces the essay a faculty member has not started on, and refuses once review has begun', async () => {
    const wPaper = await prisma.paper.create({ data: { skill: 'writing', title: 'W', status: 'published' } });
    await prisma.writingPrompt.createMany({ data: [{ paperId: wPaper.id, taskType: 'task1', promptText: 'p1', minWordCount: 150 }, { paperId: wPaper.id, taskType: 'task2', promptText: 'p2', minWordCount: 250 }] });
    const attempt = await service.start(studentId, { paperId: wPaper.id });
    await service.autosaveEssay(studentId, attempt.id, { taskType: 'task1', essayText: 'old task one', wordCount: 3 } as never);
    const deadline = new Date(Date.now() - 60_000);
    await prisma.testAttempt.update({ where: { id: attempt.id }, data: { serverDeadline: deadline, lastHeartbeatAt: new Date(deadline.getTime() - 600_000) } });
    await service.autoSubmitExpired(attempt.id);

    const before = new Date(deadline.getTime() - 30_000).toISOString();
    const out: any = await service.lateSync(studentId, attempt.id, { essays: { task1: { essayText: 'the full task one essay typed offline', capturedAt: before }, task2: { essayText: 'and the whole task two essay', capturedAt: before } } } as never);
    expect(out).toMatchObject({ ok: true, accepted: 2 });
    const subs = await prisma.writingSubmission.findMany({ where: { attemptId: attempt.id }, orderBy: { taskType: 'asc' } });
    expect(subs.map((s) => s.essayText)).toEqual(['the full task one essay typed offline', 'and the whole task two essay']);

    // A second attempt where review has started: the late text is refused.
    const other = await service.start(studentId, { paperId: wPaper.id });
    const d2 = new Date(Date.now() - 60_000);
    await prisma.testAttempt.update({ where: { id: other.id }, data: { serverDeadline: d2, lastHeartbeatAt: new Date(d2.getTime() - 600_000) } });
    await service.autoSubmitExpired(other.id);
    await prisma.writingSubmission.updateMany({ where: { attemptId: other.id, taskType: 'task1' }, data: { status: 'in_review' } });
    await expect(service.lateSync(studentId, other.id, { essays: { task1: { essayText: 'late', capturedAt: new Date(d2.getTime() - 5_000).toISOString() } } } as never)).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('staff can see that answers arrived late', () => {
  it('the admin attempt view carries the mark, and it is empty for a normal attempt', async () => {
    const normal = await service.start(studentId, { paperId });
    expect((await service.getForStaff(normal.id) as any).lateSyncedAt).toBeNull();

    const { attemptId, deadline } = await closedAfterDrop();
    await service.lateSync(studentId, attemptId, { answers: [right(0, new Date(deadline.getTime() - 5_000))] } as never);
    const out: any = await service.getForStaff(attemptId);
    expect(out.lateSyncedAt).not.toBeNull();
  });

  it('the faculty review of an essay carries the mark too', async () => {
    const admin = randomUUID();
    await prisma.user.create({ data: { id: admin, email: `f-${admin}@test.local`, passwordHash: 'x', fullName: 'F', role: 'faculty', status: 'active' } });
    const wPaper = await prisma.paper.create({ data: { skill: 'writing_task2', title: 'T2', status: 'published' } });
    await prisma.writingPrompt.create({ data: { paperId: wPaper.id, taskType: 'task2', promptText: 'p', minWordCount: 250 } });
    const attempt = await service.start(studentId, { paperId: wPaper.id });
    const deadline = new Date(Date.now() - 60_000);
    await prisma.testAttempt.update({ where: { id: attempt.id }, data: { serverDeadline: deadline, lastHeartbeatAt: new Date(deadline.getTime() - 600_000) } });
    await service.autoSubmitExpired(attempt.id);
    await service.lateSync(studentId, attempt.id, { essays: { task2: { essayText: 'an essay written offline', capturedAt: new Date(deadline.getTime() - 5_000).toISOString() } } } as never);
    const sub = await prisma.writingSubmission.findFirstOrThrow({ where: { attemptId: attempt.id } });
    const view: any = await faculty.getSubmission(admin, sub.id);
    expect(view.attemptLateSyncedAt).not.toBeNull();
  });
});

