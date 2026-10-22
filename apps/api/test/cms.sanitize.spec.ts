import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CmsService } from '../src/cms/cms.service';
import { sanitizeHtml } from '../src/common/sanitize-html';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md 4.1. CMS rich text was only cleaned when it was drawn in the browser, so
 * the stored copy (and anything else that reads it) could carry script. It is now cleaned on the
 * way in too, with the same policy as the web app's sanitize-html.ts.
 */
describe('sanitizeHtml', () => {
  it('removes script, event handlers, javascript: links and forms', () => {
    const out = sanitizeHtml('<p onclick="x()">Hi<script>alert(1)</script><a href="javascript:alert(1)">l</a><form action="//evil"><input name="a"></form><img src=x onerror=alert(1)></p>');
    expect(out).not.toMatch(/script|onclick|onerror|javascript:|<form|action=/i);
    expect(out).toContain('Hi');
  });
  it('keeps what authors use: inline styles, ql classes, tables, lists, links, placeholders', () => {
    const html = '<h2 class="ql-align-center" style="color:red">T</h2><ul><li>a</li></ul><table><tbody><tr><td>{{q1}}</td></tr></tbody></table><a href="https://x.test" target="_blank">x</a><span data-id="q2">{{q2}}</span>';
    const out = sanitizeHtml(html);
    for (const part of ['ql-align-center', 'color:red', '<li>a</li>', '<td>{{q1}}</td>', 'href="https://x.test"', 'target="_blank"', 'data-id="q2"', '{{q2}}']) expect(out).toContain(part);
  });
  it('drops a style attribute that carries script, keeps the element', () => {
    const out = sanitizeHtml('<p style="background:url(javascript:alert(1))">x</p>');
    expect(out).not.toMatch(/javascript:/i);
    expect(out).toContain('x');
  });
  it('is stable when applied twice, and tolerates empty input', () => {
    const once = sanitizeHtml('<p>R&amp;D &lt; 5</p>');
    expect(sanitizeHtml(once)).toBe(once);
    expect(sanitizeHtml('')).toBe('');
    expect(sanitizeHtml(null)).toBe('');
  });
});

const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const service = new CmsService(prisma as never);
const BAD = '<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)>';
let actorId: string;

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(async () => {
  await truncateAll(prisma as never);
  await prisma.cmsPassage.deleteMany();
  await prisma.cmsWritingTask.deleteMany();
  actorId = randomUUID();
  await prisma.user.create({ data: { id: actorId, email: `a-${actorId}@test.local`, passwordHash: 'x', fullName: 'A', role: 'admin', status: 'active' } });
});

describe('what the CMS stores', () => {
  it('a passage: html and the templates of its blocks are cleaned, answers are untouched', async () => {
    const block = { id: 'b', type: 'FillInTheBlanks', config: { instruction: 'Write R&D answers', templates: [`${BAD}Item {{q1}}`], correctAnswers: { q1: 'R&D <5' } } };
    const made = await service.createPassage({ title: 'P', htmlContent: BAD, blocks: [block] } as never, actorId);
    const row = await prisma.cmsPassage.findUniqueOrThrow({ where: { id: made.id } });
    expect(row.htmlContent).not.toMatch(/script|onerror/i);
    expect(row.htmlContent).toContain('ok');
    const stored = (row.blocks as any[])[0].config;
    expect(JSON.stringify(stored.templates)).not.toMatch(/script|onerror/i);
    expect(stored.templates[0]).toContain('{{q1}}');
    expect(stored.correctAnswers.q1).toBe('R&D <5');
    expect(stored.instruction).toBe('Write R&D answers');
  });

  it('updating a passage cleans it too', async () => {
    const made = await service.createPassage({ title: 'P', htmlContent: '<p>x</p>', blocks: [] } as never, actorId);
    await service.updatePassage(made.id, { title: 'P', htmlContent: BAD, blocks: [] } as never);
    expect((await prisma.cmsPassage.findUniqueOrThrow({ where: { id: made.id } })).htmlContent).not.toMatch(/script|onerror/i);
  });

  it('a writing task prompt is cleaned', async () => {
    const made = await service.createWritingTask({ title: 'T', taskType: 'task2', essayType: 'opinion', promptHtml: BAD } as never, actorId);
    expect((await prisma.cmsWritingTask.findUniqueOrThrow({ where: { id: made.id } })).promptHtml).not.toMatch(/script|onerror/i);
  });
});
