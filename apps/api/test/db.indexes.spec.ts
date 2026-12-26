import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveTestDatabaseUrl } from './test-db';

/** docs/IMPROVEMENT_PLAN.md 5.1: the indexes the hot queries rely on exist, and a duplicate is gone. */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
let defs: string[];

beforeAll(async () => {
  const rows = await prisma.$queryRaw<Array<{ indexdef: string }>>`SELECT indexdef FROM pg_indexes WHERE schemaname = 'public'`;
  defs = rows.map((r) => r.indexdef.replace(/\s+/g, ' '));
});
afterAll(() => prisma.$disconnect());

const has = (table: string, columns: string) =>
  defs.some((d) => d.includes(` ON public.${table} `) && d.includes(`(${columns})`));

describe('indexes', () => {
  it.each([
    ['writing_submissions', 'submitted_at'],
    ['writing_scores', 'reviewed_at'],
    ['test_attempts', 'student_id, status, submitted_at'],
    ['sections', '"cmsPassageId"'],
    ['sections', '"cmsListeningPartId"'],
    ['writing_prompts', 'cms_writing_task_id'],
    ['refresh_tokens', 'token_hash'],
    ['audit_logs', 'action, created_at'],
  ])('%s(%s) is indexed', (table, columns) => {
    expect(has(table, columns), `${table}(${columns})`).toBe(true);
  });

  it('keeps the rule that a student has one live attempt per paper', () => {
    expect(defs.some((d) => d.includes('test_attempts_one_active_per_paper') && /WHERE/i.test(d))).toBe(true);
  });

  it('no longer carries a second index on ai_evaluations.submission_id next to its unique one', () => {
    const onSubmission = defs.filter((d) => d.includes(' ON public.ai_evaluations ') && d.includes('(submission_id)'));
    expect(onSubmission).toHaveLength(1);
    expect(onSubmission[0]).toContain('UNIQUE');
  });
});
