import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AttemptsService } from '../src/attempts/attempts.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md 5.2 - 5.5. The exam's hot paths, counted in SQL statements. A 40-question
 * paper: autosave, heartbeat, submit and the attempt page used to run dozens of statements each
 * (one per answer, repeated reads of the same paper). Each has a budget now. The results are checked
 * as well, so a cheaper path cannot quietly change an answer.
 */
const statements: string[] = [];
const prisma = new PrismaClient({
  datasources: { db: { url: resolveTestDatabaseUrl() } },
  log: [{ emit: 'event', level: 'query' }],
});
(prisma as any).$on('query', (e: { query: string }) => {
  if (/^\s*(SELECT|INSERT|UPDATE|DELETE|WITH)/i.test(e.query)) statements.push(e.query);
});
const count = () => statements.length;
const countMatching = (re: RegExp) => statements.filter((s) => re.test(s)).length;

const noop = async () => undefined;
const service = new AttemptsService(
  prisma as never,
  { setAttemptDeadline: noop, clearAttemptDeadline: noop } as never,
  { setAutoSubmitHandler: noop, scheduleAutoSubmit: noop, cancelAutoSubmit: noop } as never,
  { createSubmissionsForAttempt: async () => [], notifyReviewers: noop } as never,
);

let studentId: string;
let paperId: string;
let questionIds: string[];

async function seed40() {
  studentId = randomUUID();
  paperId = randomUUID();
  await prisma.user.create({ data: { id: studentId, email: `s-${studentId}@test.local`, passwordHash: 'x', fullName: 'S', role: 'student', status: 'active' } });
  await prisma.paper.create({ data: { id: paperId, skill: 'reading', title: 'Forty', status: 'published' } });
  const section = await prisma.section.create({ data: { paperId, sectionType: 'reading_passage', orderIndex: 1, title: 'P1', passageText: '<p>x</p>' } });
  questionIds = [];
  for (let i = 1; i <= 40; i += 1) {
    const radio = i <= 28;
    const payload = radio
      ? { primitive: 'radio_select', prompt: `Q${i}`, options: ['A', 'B', 'C', 'D'].map((id) => ({ id, label: id })), correct_answer: 'B' }
      : { primitive: 'text_blank', prompt: `Q${i} ___`, blanks: [{ id: String(i), correct_answers: ['granite'] }], word_limit: 2 };
    const q = await prisma.question.create({ data: { skill: 'reading', questionType: radio ? 'multiple_choice_one' : 'sentence_completion', payload: payload as never, marks: 1 } });
    await prisma.paperQuestion.create({ data: { paperId, questionId: q.id, orderIndex: i, sectionId: section.id } });
    questionIds.push(q.id);
  }
}

const answerFor = (i: number) =>
  i < 28
    ? { primitive: 'radio_select', selected_option_id: i % 3 === 0 ? 'A' : 'B' }
    : { primitive: 'text_blank', blanks: { [String(i + 1)]: i % 2 ? 'granite' : 'wrong' } };
const batch = (from: number, n: number) =>
  Array.from({ length: n }, (_, k) => ({ questionId: questionIds[from + k], studentAnswer: answerFor(from + k) }));

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  await seed40();
  statements.length = 0;
});

describe('autosave', () => {
  it('saves ten answers in a few statements and stores each one', async () => {
    const attempt = await service.start(studentId, { paperId });
    await service.autosave(studentId, attempt.id, { answers: batch(0, 10) } as never); // warm anything cached
    statements.length = 0;

    await service.autosave(studentId, attempt.id, { answers: batch(10, 10) } as never);
    expect(count()).toBeLessThanOrEqual(5);
    expect(countMatching(/INSERT INTO "(public"\.")?answers"/i)).toBeLessThanOrEqual(1);
    expect(await prisma.answer.count({ where: { attemptId: attempt.id } })).toBe(20);
  });

  it('a second save of the same question replaces the first', async () => {
    const attempt = await service.start(studentId, { paperId });
    await service.autosave(studentId, attempt.id, { answers: [{ questionId: questionIds[0], studentAnswer: { primitive: 'radio_select', selected_option_id: 'A' } }] } as never);
    await service.autosave(studentId, attempt.id, { answers: [{ questionId: questionIds[0], studentAnswer: { primitive: 'radio_select', selected_option_id: 'C' } }] } as never);
    const rows = await prisma.answer.findMany({ where: { attemptId: attempt.id } });
    expect(rows).toHaveLength(1);
    expect((rows[0].studentAnswer as any).selected_option_id).toBe('C');
  });

  it('still reports a question that is not on the paper, and still saves the rest', async () => {
    const attempt = await service.start(studentId, { paperId });
    const stranger = randomUUID();
    const out: any = await service.autosave(studentId, attempt.id, {
      answers: [...batch(0, 2), { questionId: stranger, studentAnswer: { primitive: 'radio_select', selected_option_id: 'A' } }],
    } as never);
    expect(out.ignoredQuestionIds).toEqual([stranger]);
    expect(await prisma.answer.count({ where: { attemptId: attempt.id } })).toBe(2);
  });

  it('refuses a save after the attempt is closed', async () => {
    const attempt = await service.start(studentId, { paperId });
    await service.submit(studentId, attempt.id);
    await expect(service.autosave(studentId, attempt.id, { answers: batch(0, 1) } as never)).rejects.toThrow(/no longer open/i);
  });
});

describe('heartbeat', () => {
  it('is one or two statements, and still answers with the remaining time', async () => {
    const attempt = await service.start(studentId, { paperId });
    statements.length = 0;
    const out: any = await service.heartbeat(studentId, attempt.id);
    expect(count()).toBeLessThanOrEqual(2);
    expect(out.ok).toBe(true);
    expect(out.remainingSeconds).toBeGreaterThan(3500);
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.lastHeartbeatAt).not.toBeNull();
  });

  it('refuses someone else’s attempt', async () => {
    const attempt = await service.start(studentId, { paperId });
    await expect(service.heartbeat(randomUUID(), attempt.id)).rejects.toThrow();
  });

  it('closes an attempt that is past its deadline instead of recording a heartbeat', async () => {
    const attempt = await service.start(studentId, { paperId });
    await prisma.testAttempt.update({ where: { id: attempt.id }, data: { serverDeadline: new Date(Date.now() - 60_000) } });
    await expect(service.heartbeat(studentId, attempt.id)).rejects.toThrow();
    expect((await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } })).status).toBe('auto_submitted');
  });
});

describe('submit', () => {
  it('grades 40 questions with one update for all the answers', async () => {
    const attempt = await service.start(studentId, { paperId });
    await service.autosave(studentId, attempt.id, { answers: [...batch(0, 20), ...batch(20, 20)] } as never);
    statements.length = 0;

    await service.submit(studentId, attempt.id);

    expect(countMatching(/UPDATE "(public"\.")?answers"/i)).toBeLessThanOrEqual(1);
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    // radio: i<28, correct 'B' unless i%3===0 -> 'A'. text: i>=28 correct when (i+1)%2 -> granite.
    let expected = 0;
    for (let i = 0; i < 40; i += 1) {
      if (i < 28) expected += i % 3 === 0 ? 0 : 1;
      else expected += i % 2 ? 1 : 0;
    }
    expect(Number(row.rawScore)).toBe(expected);
    expect(Number(row.maxScore)).toBe(40);
    const graded = await prisma.answer.findMany({ where: { attemptId: attempt.id } });
    expect(graded.every((a) => a.isCorrect !== null && a.marksAwarded !== null)).toBe(true);
    expect(graded.filter((a) => a.isCorrect).length).toBe(expected);
  });
});

describe('the attempt page', () => {
  it('reads the paper once for many students sitting it', async () => {
    const attempt = await service.start(studentId, { paperId });
    await service.getForStudent(studentId, attempt.id); // fills the cache
    statements.length = 0;

    const again: any = await service.getForStudent(studentId, attempt.id);
    expect(countMatching(/FROM "(public"\.")?(sections|paper_questions|questions|papers)"/i)).toBe(0);
    expect(again.paper.paperQuestions).toHaveLength(40);
  });

  it('never hands out answer keys mid-sitting, and does after submitting', async () => {
    const attempt = await service.start(studentId, { paperId });
    const live: any = await service.getForStudent(studentId, attempt.id);
    expect(JSON.stringify(live.paper.paperQuestions[0].question.payload)).not.toContain('correct_answer');
    await service.submit(studentId, attempt.id);
    const done: any = await service.getForStudent(studentId, attempt.id);
    expect(JSON.stringify(done.paper.paperQuestions[0].question.payload)).toContain('correct_answer');
  });
});

describe('integrity events (5.7)', () => {
  const ev = (eventType: string, metadata?: Record<string, unknown>) => ({ eventType, metadata }) as never;

  it('costs a few statements, writes no audit-log row, and reports the leave count', async () => {
    const attempt = await service.start(studentId, { paperId });
    statements.length = 0;
    const out: any = await service.logIntegrityEvent(studentId, attempt.id, ev('visibility_hidden'));
    expect(count()).toBeLessThanOrEqual(4);
    expect(out).toMatchObject({ ok: true, leaveCount: 1 });
    expect(await prisma.auditLog.count({ where: { action: 'attempt.integrity' } })).toBe(0);
    expect(await prisma.attemptIntegrityEvent.count({ where: { attemptId: attempt.id } })).toBe(1);
  });

  it('counts a repeat of the same event inside a second only once', async () => {
    const attempt = await service.start(studentId, { paperId });
    await service.logIntegrityEvent(studentId, attempt.id, ev('window_blur'));
    const again: any = await service.logIntegrityEvent(studentId, attempt.id, ev('window_blur'));
    expect(again.ok).toBe(true);
    expect(again.leaveCount).toBe(1);
    expect(await prisma.attemptIntegrityEvent.count({ where: { attemptId: attempt.id } })).toBe(1);
    await service.logIntegrityEvent(studentId, attempt.id, ev('copy_attempt')); // another type is its own event
    expect(await prisma.attemptIntegrityEvent.count({ where: { attemptId: attempt.id } })).toBe(2);
  });

  it('keeps small metadata and replaces a huge blob', async () => {
    const attempt = await service.start(studentId, { paperId });
    await service.logIntegrityEvent(studentId, attempt.id, ev('copy_attempt', { length: 12 }));
    await service.logIntegrityEvent(studentId, attempt.id, ev('paste_attempt', { junk: 'x'.repeat(50_000) }));
    const rows = await prisma.attemptIntegrityEvent.findMany({ where: { attemptId: attempt.id }, orderBy: { createdAt: 'asc' } });
    expect(rows[0].metadata).toEqual({ length: 12 });
    expect(JSON.stringify(rows[1].metadata).length).toBeLessThan(500);
    expect(rows[1].metadata).toMatchObject({ truncated: true });
  });

  it('stops storing events after 1000 for one attempt', async () => {
    const attempt = await service.start(studentId, { paperId });
    await prisma.attemptIntegrityEvent.createMany({ data: Array.from({ length: 1000 }, () => ({ attemptId: attempt.id, eventType: 'window_focus', metadata: {} })) });
    const out: any = await service.logIntegrityEvent(studentId, attempt.id, ev('copy_attempt'));
    expect(out.ok).toBe(true);
    expect(await prisma.attemptIntegrityEvent.count({ where: { attemptId: attempt.id } })).toBe(1000);
  });

  it('events replayed after an offline stretch are each kept, not collapsed as a flicker', async () => {
    const attempt = await service.start(studentId, { paperId });
    for (let i = 0; i < 3; i += 1) {
      await service.logIntegrityEvent(studentId, attempt.id, ev('visibility_hidden', { offline: true, occurredAt: '2026-10-24T10:00:0' + i + '.000Z' }));
    }
    expect(await prisma.attemptIntegrityEvent.count({ where: { attemptId: attempt.id, eventType: 'visibility_hidden' } })).toBe(3);
    await service.logIntegrityEvent(studentId, attempt.id, ev('visibility_hidden'));
    const flicker: any = await service.logIntegrityEvent(studentId, attempt.id, ev('visibility_hidden'));
    expect(flicker.leaveCount).toBe(4); // three replayed, one live; a live flicker straight after is still collapsed
  });
});

