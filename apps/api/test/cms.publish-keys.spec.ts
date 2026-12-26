import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CmsService } from '../src/cms/cms.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md item 3.4. Every published Listening paper turned out to
 * have no answer keys, because publishing quietly stored "_" for a typed blank and
 * the first option for a choice question. Publishing now refuses a paper with an
 * unanswered question and names the questions.
 */

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });
const service = new CmsService(prisma as never);

let actorId: string;
beforeAll(async () => { await prisma.$connect(); });
afterAll(async () => { await prisma.$disconnect(); });
beforeEach(async () => {
  await truncateAll(prisma as never);
  await prisma.cmsPassage.deleteMany();
  await prisma.cmsListeningPart.deleteMany();
  actorId = randomUUID();
  await prisma.user.create({
    data: { id: actorId, email: `admin-${actorId}@test.local`, passwordHash: 'x', fullName: 'Admin', role: 'admin', status: 'active' },
  });
});

const opts = ['A', 'B', 'C', 'D'].map((id) => ({ id, text: `Option ${id}` }));

/** n typed blanks; `answered` of them (from the start) get a real answer. */
const blanksBlock = (n: number, answered = n, firstId = 1) => {
  const ids = Array.from({ length: n }, (_, i) => `q${firstId + i}`);
  return {
    id: randomUUID(),
    type: 'FillInTheBlanks',
    config: {
      instruction: 'Write ONE WORD.',
      templates: [ids.map((id) => `Item {{${id}}}`).join('. ')],
      correctAnswers: Object.fromEntries(ids.map((id, i) => [id, i < answered ? `word${i}` : ''])),
    },
  };
};
const mcBlock = (n: number, withAnswer: boolean) => ({
  id: randomUUID(),
  type: 'MultipleChoice',
  config: {
    instruction: 'Choose the correct letter.',
    questions: Array.from({ length: n }, (_, i) => ({
      id: `m${i}`, number: i + 1, prompt: `Question ${i + 1}`, options: opts,
      ...(withAnswer ? { correctAnswer: 'C' } : {}),
    })),
  },
});

const passage = (title: string, blocks: unknown[]) =>
  prisma.cmsPassage.create({ data: { title, htmlContent: '<p>Passage text</p>', blocks: blocks as never } });
const part = (title: string, blocks: unknown[]) =>
  prisma.cmsListeningPart.create({ data: { title, audioUrl: 'https://cdn.test/a.mp3', blocks: blocks as never } });

describe('publishing a Reading paper', () => {
  it('publishes when every question has an answer', async () => {
    const a = await passage('P1', [mcBlock(13, true)]);
    const b = await passage('P2', [mcBlock(13, true)]);
    const c = await passage('P3', [blanksBlock(14)]);

    const paper = await service.publishPaper({ title: 'Complete', passageIds: [a.id, b.id, c.id] } as never, actorId);

    expect(paper).toBeTruthy();
    expect(await prisma.paper.count({ where: { status: 'published' } })).toBe(1);
    expect(await prisma.paperQuestion.count()).toBeGreaterThan(0);
  }, 30_000);

  it('refuses when typed blanks have no answer, and names them', async () => {
    const a = await passage('P1', [mcBlock(13, true)]);
    const b = await passage('P2', [mcBlock(13, true)]);
    const c = await passage('P3', [blanksBlock(14, 10)]); // the last four have no answer

    await expect(
      service.publishPaper({ title: 'Incomplete', passageIds: [a.id, b.id, c.id] } as never, actorId),
    ).rejects.toThrow(/4 question\(s\) have no answer key.*Passage 3 \(P3\): Q37, Q38, Q39, Q40/);
    expect(await prisma.paper.count()).toBe(0);
    expect(await prisma.question.count()).toBe(0);
  }, 30_000);

  it('refuses a multiple-choice question with no answer (it would silently be scored as option A)', async () => {
    const a = await passage('P1', [mcBlock(13, false)]);
    const b = await passage('P2', [mcBlock(13, true)]);
    const c = await passage('P3', [blanksBlock(14)]);

    await expect(
      service.publishPaper({ title: 'No MC keys', passageIds: [a.id, b.id, c.id] } as never, actorId),
    ).rejects.toThrow(/13 question\(s\) have no answer key/);
    expect(await prisma.paper.count()).toBe(0);
  }, 30_000);

  it('lists the problems of every passage at once', async () => {
    const a = await passage('First', [mcBlock(13, false)]);
    const b = await passage('Second', [mcBlock(13, false)]);
    const c = await passage('Third', [blanksBlock(14, 0)]);

    const attempt = service.publishPaper({ title: 'All bad', passageIds: [a.id, b.id, c.id] } as never, actorId);

    await expect(attempt).rejects.toThrow(/Passage 1 \(First\).*Passage 2 \(Second\).*Passage 3 \(Third\)/);
  }, 30_000);
});

describe('a choose-N question with too many correct letters', () => {
  const multiBlock = (correct: string[]) => ({
    id: randomUUID(),
    type: 'CheckboxMultipleChoice',
    config: {
      instruction: 'Choose TWO letters.',
      questions: [{ id: 'm1', number: 1, numbers: [1, 2], limit: 2, statement: 'Which TWO?', options: ['A', 'B', 'C', 'D', 'E'].map((id) => ({ id, text: id })), correctAnswers: correct }],
    },
  });

  it('is refused at publish, naming the question: no student could ever score it', async () => {
    const a = await passage('P1', [multiBlock(['A', 'C', 'D']), mcBlock(11, true)]);
    const b = await passage('P2', [mcBlock(13, true)]);
    const c = await passage('P3', [blanksBlock(14)]);
    await expect(
      service.publishPaper({ title: 'Overfull', passageIds: [a.id, b.id, c.id] } as never, actorId),
    ).rejects.toThrow(/more correct letters than N.*Passage 1 \(P1\): Q1 has 3 correct letters but students choose 2/);
    expect(await prisma.paper.count()).toBe(0);
  }, 30_000);

  it('publishes when the number of correct letters matches', async () => {
    const a = await passage('P1', [multiBlock(['A', 'C']), mcBlock(11, true)]);
    const b = await passage('P2', [mcBlock(13, true)]);
    const c = await passage('P3', [blanksBlock(14)]);
    await expect(service.publishPaper({ title: 'Fits', passageIds: [a.id, b.id, c.id] } as never, actorId)).resolves.toBeTruthy();
  }, 30_000);
});

describe('publishing a Listening paper', () => {
  it('publishes when every question has an answer', async () => {
    const parts = [];
    for (let i = 0; i < 4; i += 1) parts.push(await part(`Part ${i + 1}`, [blanksBlock(10, 10, i * 10 + 1)]));

    const paper = await service.publishListeningPaper(
      { title: 'Complete listening', partIds: parts.map((p) => p.id) } as never,
      actorId,
    );

    expect(paper).toBeTruthy();
    expect(await prisma.paper.count({ where: { skill: 'listening', status: 'published' } })).toBe(1);
  }, 30_000);

  it('refuses the way every existing Listening paper was published: slots present, answers empty', async () => {
    const parts = [];
    for (let i = 0; i < 4; i += 1) parts.push(await part(`Part ${i + 1}`, [blanksBlock(10, 0, i * 10 + 1)]));

    await expect(
      service.publishListeningPaper({ title: 'No keys', partIds: parts.map((p) => p.id) } as never, actorId),
    ).rejects.toThrow(/40 question\(s\) have no answer key.*Part 1 \(Part 1\): Q1, Q2/);
    expect(await prisma.paper.count()).toBe(0);
  }, 30_000);

  it('refuses a paper where only some parts are answered', async () => {
    const parts = [];
    for (let i = 0; i < 4; i += 1) parts.push(await part(`Part ${i + 1}`, [blanksBlock(10, i < 3 ? 10 : 6, i * 10 + 1)]));

    await expect(
      service.publishListeningPaper({ title: 'Partial', partIds: parts.map((p) => p.id) } as never, actorId),
    ).rejects.toThrow(/4 question\(s\) have no answer key.*Part 4 \(Part 4\): Q37, Q38, Q39, Q40/);
  }, 30_000);
});
