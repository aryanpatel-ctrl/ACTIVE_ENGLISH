import { PrismaClient } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { CmsService } from '../src/cms/cms.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md 4.3 and 4.4. Publishing used a millisecond timestamp as the paper's
 * unique key, let a double click create two papers, turned a bad authored block into a 500, and
 * inserted every question with its own statement.
 */
const inserts: string[] = [];
const prisma = new PrismaClient({
  datasources: { db: { url: resolveTestDatabaseUrl() } },
  log: [{ emit: 'event', level: 'query' }],
});
(prisma as any).$on('query', (e: { query: string }) => { if (/^\s*INSERT/i.test(e.query)) inserts.push(e.query); });
const service = new CmsService(prisma as never);

let actorId: string;
beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  await prisma.cmsPassage.deleteMany();
  await prisma.cmsListeningPart.deleteMany();
  actorId = randomUUID();
  await prisma.user.create({ data: { id: actorId, email: `admin-${actorId}@test.local`, passwordHash: 'x', fullName: 'Admin', role: 'admin', status: 'active' } });
  inserts.length = 0;
});
afterEach(() => vi.useRealTimers());

const opts = ['A', 'B', 'C', 'D'].map((id) => ({ id, text: `Option ${id}` }));
const mcBlock = (n: number, answer = 'C') => ({
  id: randomUUID(), type: 'MultipleChoice',
  config: { instruction: 'Choose.', questions: Array.from({ length: n }, (_, i) => ({ id: `m${i}`, number: i + 1, prompt: `Question ${i + 1}`, options: opts, correctAnswer: answer })) },
});
const passage = (title: string, blocks: unknown[]) => prisma.cmsPassage.create({ data: { title, htmlContent: '<p>text</p>', blocks: blocks as never } });
const three = async (badAnswer?: string) => [
  await passage('P1', [mcBlock(13, badAnswer)]),
  await passage('P2', [mcBlock(13)]),
  await passage('P3', [mcBlock(14)]),
];

describe('publish', () => {
  it('two papers published in the same millisecond do not collide', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-22T10:00:00Z'));
    const ps = await three();
    const a = await service.publishPaper({ title: 'First paper', passageIds: ps.map((p) => p.id) } as never, actorId);
    const b = await service.publishPaper({ title: 'Another paper', passageIds: ps.map((p) => p.id) } as never, actorId);
    expect(a.paperId).not.toBe(b.paperId);
    const keys = (await prisma.paper.findMany({ select: { sourceKey: true } })).map((p) => p.sourceKey);
    expect(new Set(keys).size).toBe(2);
  }, 30_000);

  it('a double click returns the paper just published instead of creating a second one', async () => {
    const ps = await three();
    const dto = { title: 'Clicked twice', passageIds: ps.map((p) => p.id) } as never;
    const [x, y] = await Promise.all([service.publishPaper(dto, actorId), service.publishPaper(dto, actorId)]);
    expect(x.paperId).toBe(y.paperId);
    expect(await prisma.paper.count()).toBe(1);
  }, 30_000);

  it('the same title and passages again after the window is a deliberate re-publish', async () => {
    const ps = await three();
    const dto = { title: 'Again', passageIds: ps.map((p) => p.id) } as never;
    await service.publishPaper(dto, actorId);
    await prisma.paper.updateMany({ data: { createdAt: new Date(Date.now() - 5 * 60_000) } });
    await service.publishPaper(dto, actorId);
    expect(await prisma.paper.count()).toBe(2);
  }, 30_000);

  it('an answer that is not one of the options is a 400 naming the problem, not a 500', async () => {
    const ps = await three('Z');
    await expect(service.publishPaper({ title: 'Bad block', passageIds: ps.map((p) => p.id) } as never, actorId)).rejects.toBeInstanceOf(BadRequestException);
    expect(await prisma.paper.count()).toBe(0);
  }, 30_000);

  it('inserts the 40 questions in a handful of statements, not one per question', async () => {
    const ps = await three();
    await service.publishPaper({ title: 'Bulk', passageIds: ps.map((p) => p.id) } as never, actorId);
    expect(await prisma.paperQuestion.count()).toBe(40);
    expect(inserts.length).toBeLessThanOrEqual(8);
  }, 30_000);
});
