import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CmsService } from '../src/cms/cms.service';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md 5.8. The CMS lists sent every passage with its whole text and every block
 * (about 8.6 MB for the current 957 passages) each time a list or the assembler opened. Lists now
 * carry a summary; the full item is fetched when one is opened.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const service = new CmsService(prisma as never);

const mc = (n: number) => ({
  id: `b${n}`, type: 'MultipleChoice',
  config: { questions: Array.from({ length: n }, (_, i) => ({ id: `m${i}`, number: i + 1, prompt: 'Q', options: [{ id: 'A', text: 'a' }, { id: 'B', text: 'b' }], correctAnswer: 'A' })) },
});

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await prisma.cmsPassage.deleteMany();
  await prisma.cmsListeningPart.deleteMany();
});

describe('passage list', () => {
  it('is a summary: no text, no blocks, with the counts the screens show', async () => {
    const made = await prisma.cmsPassage.create({ data: { title: 'Bees', htmlContent: '<p>' + 'long text '.repeat(500) + '</p>', blocks: [mc(5), mc(8)] as never } });
    const list = (await service.listPassages()) as any[];
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: made.id, title: 'Bees', questionCount: 13, blockCount: 2 });
    expect(list[0]).not.toHaveProperty('blocks');
    expect(list[0]).not.toHaveProperty('htmlContent');
    expect(JSON.stringify(list).length).toBeLessThan(1000);
  });

  it('is newest first and keeps the number of papers using each passage', async () => {
    await prisma.cmsPassage.create({ data: { title: 'Old', htmlContent: '', blocks: [] as never, createdAt: new Date('2026-01-01') } });
    await prisma.cmsPassage.create({ data: { title: 'New', htmlContent: '', blocks: [] as never, createdAt: new Date('2026-06-01') } });
    const list = (await service.listPassages()) as any[];
    expect(list.map((p) => p.title)).toEqual(['New', 'Old']);
    expect(list[0]._count).toEqual({ sections: 0 });
  });

  it('the full passage is still available by id', async () => {
    const made = await prisma.cmsPassage.create({ data: { title: 'Bees', htmlContent: '<p>x</p>', blocks: [mc(2)] as never } });
    const full: any = await service.getPassage(made.id);
    expect(full.htmlContent).toBe('<p>x</p>');
    expect(full.blocks).toHaveLength(1);
  });
});

describe('listening part list', () => {
  it('is a summary with the audio link and the counts, without the blocks', async () => {
    const made = await prisma.cmsListeningPart.create({ data: { title: 'Part 1', audioUrl: 'https://cdn.test/a.mp3', blocks: [mc(10)] as never } });
    const list = (await service.listListeningParts()) as any[];
    expect(list[0]).toMatchObject({ id: made.id, title: 'Part 1', audioUrl: 'https://cdn.test/a.mp3', questionCount: 10, blockCount: 1 });
    expect(list[0]).not.toHaveProperty('blocks');
  });
});
