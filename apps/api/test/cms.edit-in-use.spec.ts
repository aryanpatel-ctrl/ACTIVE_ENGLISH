import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CmsService } from '../src/cms/cms.service';
import { blockSkeleton } from '../src/cms/block-shape';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * A published paper's exam is drawn from its passage's live blocks. Wording may be corrected at any
 * time; adding, removing, reordering or retyping questions (or swapping the audio) under students
 * who may be sitting it is refused until the paper is archived.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const service = new CmsService(prisma as never);

const opts = ['A', 'B', 'C'].map((id) => ({ id, text: `Option ${id}` }));
const mc = (numbers: number[], prompt = 'Question') => ({
  id: 'block-1',
  type: 'MultipleChoice',
  config: { instruction: 'Choose.', questions: numbers.map((n) => ({ id: `q${n}`, number: n, prompt: `${prompt} ${n}`, options: opts, correctAnswer: 'B' })) },
});

async function publishedPaperOn(link: { cmsPassageId?: string; cmsListeningPartId?: string }, status: 'published' | 'archived' = 'published') {
  const paper = await prisma.paper.create({ data: { skill: link.cmsPassageId ? 'reading' : 'listening', title: `P ${randomUUID()}`, status } });
  await prisma.section.create({ data: { paperId: paper.id, sectionType: link.cmsPassageId ? 'reading_passage' : 'listening_audio', orderIndex: 1, title: 'S1', ...link } });
  return paper;
}

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  await prisma.cmsPassage.deleteMany();
  await prisma.cmsListeningPart.deleteMany();
});

describe('skeleton of blocks', () => {
  it('ignores wording but sees ids, numbers, types and order', () => {
    expect(blockSkeleton([mc([1, 2])])).toBe(blockSkeleton([mc([1, 2], 'Reworded')]));
    expect(blockSkeleton([mc([1, 2])])).not.toBe(blockSkeleton([mc([1, 2, 3])]));
    expect(blockSkeleton([mc([1, 2])])).not.toBe(blockSkeleton([mc([2, 1])]));
    expect(blockSkeleton([mc([1])])).not.toBe(blockSkeleton([{ ...mc([1]), type: 'YesNoNotGiven' }]));
  });
});

describe('skeleton ignores key order', () => {
  it('is the same for blocks written in a different key order', () => {
    const a = [{ id: 'b', type: 'MatchingTable', config: { statements: [{ id: 's1', number: 1 }], options: [{ id: 'A' }, { id: 'B' }] } }];
    const b = [{ type: 'MatchingTable', id: 'b', config: { options: [{ id: 'A' }, { id: 'B' }], statements: [{ number: 1, id: 's1' }] } }];
    expect(blockSkeleton(a)).toBe(blockSkeleton(b));
  });

  it('survives a trip through the database (jsonb reorders keys), so a wording fix is not mistaken for a change', async () => {
    const written = [{
      id: 'b1', type: 'MatchingTable',
      config: { instruction: 'Match.', statements: [{ id: 's1', number: 1, text: 'one' }, { id: 's2', number: 2, text: 'two' }], options: [{ id: 'A', text: 'a' }, { id: 'B', text: 'b' }] },
    }];
    const passage = await prisma.cmsPassage.create({ data: { title: 'T', htmlContent: '<p>x</p>', blocks: written as never, createdBy: null } });
    await publishedPaperOn({ cmsPassageId: passage.id });
    // The stored copy may come back with its keys in another order than they were written in.
    const stored = await prisma.cmsPassage.findUniqueOrThrow({ where: { id: passage.id } });
    expect(blockSkeleton(stored.blocks)).toBe(blockSkeleton(written));

    const reworded = JSON.parse(JSON.stringify(written));
    reworded[0].config.statements[0].text = 'one, reworded';
    reworded[0].config.instruction = 'Match each statement.';
    await expect(
      service.updatePassage(passage.id, { title: 'T', htmlContent: '<p>x</p>', blocks: reworded } as never),
    ).resolves.toBeTruthy();
  });
});

describe('editing a passage that a published paper uses', () => {
  const dto = (blocks: unknown[], html = '<p>Text</p>') => ({ title: 'T', htmlContent: html, blocks }) as never;

  it('allows a wording fix, refuses a change of questions, and refuses deletion', async () => {
    const passage = await prisma.cmsPassage.create({ data: { title: 'T', htmlContent: '<p>Old</p>', blocks: [mc([1, 2])] as never, createdBy: null } });
    await publishedPaperOn({ cmsPassageId: passage.id });

    const fixed: any = await service.updatePassage(passage.id, dto([mc([1, 2], 'Better wording')], '<p>Corrected typo</p>'));
    expect(fixed.htmlContent).toContain('Corrected typo');

    await expect(service.updatePassage(passage.id, dto([mc([1, 2, 3])]))).rejects.toThrow(/published paper/);
    await expect(service.updatePassage(passage.id, dto([]))).rejects.toThrow(/published paper/);
    await expect(service.deletePassage(passage.id)).rejects.toThrow(/published paper/);
  });

  it('is free once the paper is archived, and free if no paper uses it', async () => {
    const passage = await prisma.cmsPassage.create({ data: { title: 'T', htmlContent: '<p>Old</p>', blocks: [mc([1, 2])] as never, createdBy: null } });
    const paper = await publishedPaperOn({ cmsPassageId: passage.id });
    await prisma.paper.update({ where: { id: paper.id }, data: { status: 'archived' } });
    await service.updatePassage(passage.id, dto([mc([1, 2, 3])]));

    const lone = await prisma.cmsPassage.create({ data: { title: 'Lone', htmlContent: '<p>x</p>', blocks: [] as never, createdBy: null } });
    await service.updatePassage(lone.id, dto([mc([1])]));
    await service.deletePassage(lone.id);
  });
});

describe('editing a listening part that a published paper uses', () => {
  const dto = (blocks: unknown[], audioUrl = 'https://x.test/a.mp3') => ({ title: 'T', audioUrl, blocks }) as never;

  it('allows wording, refuses new questions and a swapped recording', async () => {
    const part = await prisma.cmsListeningPart.create({ data: { title: 'T', audioUrl: 'https://x.test/a.mp3', blocks: [mc([1, 2])] as never, createdBy: null } });
    await publishedPaperOn({ cmsListeningPartId: part.id });

    await service.updateListeningPart(part.id, dto([mc([1, 2], 'Reworded')]));
    await expect(service.updateListeningPart(part.id, dto([mc([1, 2, 3])]))).rejects.toThrow(/audio cannot be replaced/);
    await expect(service.updateListeningPart(part.id, dto([mc([1, 2])], 'https://x.test/other.mp3'))).rejects.toThrow(/published paper/);
    await expect(service.deleteListeningPart(part.id)).rejects.toThrow(/published paper/);
  });
});
