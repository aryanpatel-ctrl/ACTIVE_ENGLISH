import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CmsService } from '../src/cms/cms.service';
import { PapersService } from '../src/papers/papers.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * A published paper's exam is drawn from its passage, but the questions it is graded on were stored
 * when it was published. Archiving is when a passage may be edited freely, so putting the paper back
 * on sale must check the two still agree. Otherwise the exam shows one question and grades another.
 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const cms = new CmsService(prisma as never);
const papers = new PapersService(prisma as never);

let actorId: string;
const opts = ['A', 'B', 'C', 'D'].map((id) => ({ id, text: `Option ${id}` }));
const mc = (count: number, from = 1, word = 'Question') => ({
  id: randomUUID(),
  type: 'MultipleChoice',
  config: {
    instruction: 'Choose.',
    questions: Array.from({ length: count }, (_, i) => ({ id: `q${from + i}`, number: from + i, prompt: `${word} ${from + i}`, options: opts, correctAnswer: 'C' })),
  },
});
const blanks = (count: number, from: number) => {
  const ids = Array.from({ length: count }, (_, i) => `q${from + i}`);
  return { id: randomUUID(), type: 'FillInTheBlanks', config: { instruction: 'One word.', templates: [ids.map((id) => `Item {{${id}}}`).join('. ')], correctAnswers: Object.fromEntries(ids.map((id, i) => [id, `word${i}`])) } };
};
const passage = (title: string, blocks: unknown[]) => prisma.cmsPassage.create({ data: { title, htmlContent: '<p>Text</p>', blocks: blocks as never } });

async function publishedAndArchived() {
  const a = await passage('P1', [mc(13)]);
  const b = await passage('P2', [mc(13, 14)]);
  const c = await passage('P3', [blanks(14, 27)]);
  const out: any = await cms.publishPaper({ title: 'Paper', passageIds: [a.id, b.id, c.id] } as never, actorId);
  await papers.update(out.paperId, { status: 'archived' } as never, actorId);
  return { paperId: out.paperId as string, a, b, c };
}

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  await prisma.cmsPassage.deleteMany();
  actorId = randomUUID();
  await prisma.user.create({ data: { id: actorId, email: `a-${actorId}@test.local`, passwordHash: 'x', fullName: 'Admin', role: 'admin', status: 'active' } });
});

describe('putting an archived paper back on sale', () => {
  it('works when the passages are unchanged', async () => {
    const { paperId } = await publishedAndArchived();
    await papers.update(paperId, { status: 'published' } as never, actorId);
    expect((await prisma.paper.findUniqueOrThrow({ where: { id: paperId } })).status).toBe('published');
  });

  it('works after a wording-only edit of a passage', async () => {
    const { paperId, a } = await publishedAndArchived();
    await prisma.cmsPassage.update({
      where: { id: a.id },
      data: { htmlContent: '<p>Typo fixed</p>', blocks: [mc(13, 1, 'Reworded question')] as never },
    });
    await papers.update(paperId, { status: 'published' } as never, actorId);
    expect((await prisma.paper.findUniqueOrThrow({ where: { id: paperId } })).status).toBe('published');
  });

  it('is refused after questions were added, removed or retyped, and the paper stays archived', async () => {
    const added = await publishedAndArchived();
    await prisma.cmsPassage.update({ where: { id: added.a.id }, data: { blocks: [mc(14)] as never } });
    await expect(papers.update(added.paperId, { status: 'published' } as never, actorId)).rejects.toThrow(/changed after this paper was published/);
    expect((await prisma.paper.findUniqueOrThrow({ where: { id: added.paperId } })).status).toBe('archived');

    await truncateAll(prisma as never);
    await prisma.cmsPassage.deleteMany();
    await prisma.user.create({ data: { id: actorId, email: `a2-${actorId}@test.local`, passwordHash: 'x', fullName: 'Admin', role: 'admin', status: 'active' } });
    const retyped = await publishedAndArchived();
    await prisma.cmsPassage.update({ where: { id: retyped.c.id }, data: { blocks: [mc(14, 27)] as never } }); // blanks became multiple choice
    await expect(papers.update(retyped.paperId, { status: 'published' } as never, actorId)).rejects.toThrow(/changed after this paper was published/);
  });

  it('is refused after an answer key or an option id was changed, since display and marking would disagree', async () => {
    const keyChanged = await publishedAndArchived();
    const blocks = [mc(13)];
    (blocks[0].config.questions[0] as any).correctAnswer = 'A';
    await prisma.cmsPassage.update({ where: { id: keyChanged.a.id }, data: { blocks: blocks as never } });
    await expect(papers.update(keyChanged.paperId, { status: 'published' } as never, actorId)).rejects.toThrow(/changed after this paper was published/);

    await truncateAll(prisma as never);
    await prisma.cmsPassage.deleteMany();
    await prisma.user.create({ data: { id: actorId, email: `a3-${actorId}@test.local`, passwordHash: 'x', fullName: 'Admin', role: 'admin', status: 'active' } });
    const optionChanged = await publishedAndArchived();
    const renamed = [mc(13)];
    (renamed[0].config.questions[0] as any).options = ['A', 'B', 'C', 'Z'].map((id) => ({ id, text: `Option ${id}` }));
    await prisma.cmsPassage.update({ where: { id: optionChanged.a.id }, data: { blocks: renamed as never } });
    await expect(papers.update(optionChanged.paperId, { status: 'published' } as never, actorId)).rejects.toThrow(/changed after this paper was published/);
  });

  it('is refused when the passage is now broken (the converter cannot read it)', async () => {
    const { paperId, a } = await publishedAndArchived();
    await prisma.cmsPassage.update({
      where: { id: a.id },
      data: { blocks: [{ id: 'x', type: 'MultipleChoice', config: { questions: [{ id: 'q1', number: 1, prompt: 'Only one option', options: [{ id: 'A', text: 'A' }], correctAnswer: 'A' }] } }] as never },
    });
    await expect(papers.update(paperId, { status: 'published' } as never, actorId)).rejects.toThrow(/changed after this paper was published/);
  });

  it('does not affect papers with no CMS passage (imported papers), nor a plain title edit', async () => {
    const plain = await prisma.paper.create({ data: { skill: 'reading', title: 'Imported', status: 'archived' } });
    const section = await prisma.section.create({ data: { paperId: plain.id, sectionType: 'reading_passage', orderIndex: 1, title: 'S', passageText: '<p>x</p>' } });
    const q = await prisma.question.create({ data: { skill: 'reading', questionType: 'multiple_choice_one', marks: 1, payload: { primitive: 'radio_select', prompt: 'p', options: [{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }], correct_answer: 'A' } as never } });
    await prisma.paperQuestion.create({ data: { paperId: plain.id, questionId: q.id, orderIndex: 1, sectionId: section.id } });
    await papers.update(plain.id, { status: 'published' } as never, actorId);
    await papers.update(plain.id, { title: 'Renamed' } as never, actorId);
    expect((await prisma.paper.findUniqueOrThrow({ where: { id: plain.id } })).title).toBe('Renamed');
  });
});
