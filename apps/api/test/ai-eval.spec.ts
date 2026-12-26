import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AiEvalService } from '../src/ai-eval/ai-eval.service';
import { InvalidAiOutputError, parseAiEvaluationOutput } from '../src/ai-eval/ai-eval-output';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * docs/IMPROVEMENT_PLAN.md item 1.10: a model reply is untrusted input. It is
 * checked before it is stored, so a malformed or out-of-range answer can never
 * become an evaluation (which feeds the writing band when faculty has not
 * scored yet), and results are attributed to the engine that produced them.
 */

const GOOD = {
  taskAchievement: 6.5,
  coherenceCohesion: 6,
  lexicalResource: 7,
  grammarAccuracy: 6.5,
  overallBand: 6.5,
  generalFeedback: 'Clear answer.',
  strengths: ['Good range'],
  weaknesses: ['Some errors'],
  annotations: [],
  rewrittenEssay: 'A better essay.',
};

describe('parseAiEvaluationOutput', () => {
  it('accepts a well-formed reply unchanged', () => {
    expect(parseAiEvaluationOutput(GOOD, 100)).toEqual(GOOD);
  });

  it('clamps bands into 0-9', () => {
    const out = parseAiEvaluationOutput(
      { ...GOOD, taskAchievement: 11.5, coherenceCohesion: -3, overallBand: 99 },
      100,
    );
    expect(out.taskAchievement).toBe(9);
    expect(out.coherenceCohesion).toBe(0);
    expect(out.overallBand).toBe(9);
  });

  it('rounds to half bands', () => {
    const out = parseAiEvaluationOutput({ ...GOOD, taskAchievement: 6.25, lexicalResource: 6.7 }, 100);
    expect(out.taskAchievement).toBe(6.5);
    expect(out.lexicalResource).toBe(6.5);
  });

  it('accepts numeric strings', () => {
    expect(parseAiEvaluationOutput({ ...GOOD, taskAchievement: '7' }, 100).taskAchievement).toBe(7);
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'band 7'],
    ['a number', 7],
  ])('rejects %s', (_label, value) => {
    expect(() => parseAiEvaluationOutput(value, 100)).toThrow(InvalidAiOutputError);
  });

  it.each(['taskAchievement', 'coherenceCohesion', 'lexicalResource', 'grammarAccuracy'])(
    'rejects a reply missing %s',
    (field) => {
      const { [field]: _omit, ...rest } = GOOD as Record<string, unknown>;
      expect(() => parseAiEvaluationOutput(rest, 100)).toThrow(new RegExp(field));
    },
  );

  it.each(['high', NaN, {}, [], true])('rejects a non-numeric band (%s)', (bad) => {
    expect(() => parseAiEvaluationOutput({ ...GOOD, grammarAccuracy: bad }, 100)).toThrow(
      InvalidAiOutputError,
    );
  });

  it('derives the overall band from the criteria when the model omits it', () => {
    const { overallBand: _omit, ...rest } = GOOD;
    expect(parseAiEvaluationOutput(rest, 100).overallBand).toBe(6.5);
  });

  it('defaults the optional fields', () => {
    const out = parseAiEvaluationOutput(
      { taskAchievement: 6, coherenceCohesion: 6, lexicalResource: 6, grammarAccuracy: 6 },
      100,
    );
    expect(out).toMatchObject({
      overallBand: 6,
      generalFeedback: '',
      strengths: [],
      weaknesses: [],
      annotations: [],
      rewrittenEssay: '',
    });
  });

  it('drops annotations that cannot be placed on the essay, keeping the good ones', () => {
    const ok = { type: 'grammar', originalText: 'a', suggestion: 'b', explanation: 'c', startChar: 0, endChar: 5 };
    const out = parseAiEvaluationOutput(
      {
        ...GOOD,
        annotations: [
          ok,
          { ...ok, type: 'style' }, // unknown type
          { ...ok, startChar: 90, endChar: 200 }, // past the end of the essay
          { ...ok, startChar: 5, endChar: 5 }, // empty range
          { ...ok, startChar: -1 },
          { ...ok, startChar: 'x' },
          'junk',
        ],
      },
      100,
    );
    expect(out.annotations).toEqual([ok]);
  });

  it('ignores non-string list entries and caps long lists and text', () => {
    const out = parseAiEvaluationOutput(
      {
        ...GOOD,
        strengths: ['ok', 5, null, '', 'also ok', ...Array(40).fill('x')],
        generalFeedback: 'y'.repeat(50_000),
      },
      100,
    );
    expect(out.strengths.slice(0, 2)).toEqual(['ok', 'also ok']);
    expect(out.strengths.length).toBe(20);
    expect(out.generalFeedback.length).toBe(20_000);
  });
});

describe('AiEvalService.evaluateSubmission', () => {
  const url = resolveTestDatabaseUrl();
  const prisma = new PrismaClient({ datasources: { db: { url } } });
  let reply: unknown;
  let name: 'gemini' | 'openai' | 'mock' = 'mock';
  const provider = {
    get providerName() {
      return name;
    },
    evaluateEssay: async () => ({ output: reply as never, tokensUsed: 10, modelUsed: 'test-model' }),
  };
  const config = { get: () => undefined };
  // No API keys configured, so the service falls back to the "mock" slot, which
  // is where the fake provider is injected.
  const service = new AiEvalService(config as never, prisma as never, {} as never, {} as never, {} as never, provider as never);

  async function submission() {
    const student = await prisma.user.create({
      data: {
        email: `s-${randomUUID()}@test.local`,
        passwordHash: await argon2.hash('Seeded1!'),
        fullName: 'S',
        role: 'student',
        status: 'active',
      },
    });
    const paper = await prisma.paper.create({
      data: { skill: 'writing', title: `W ${randomUUID()}`, status: 'published' },
    });
    const attempt = await prisma.testAttempt.create({
      data: {
        studentId: student.id,
        paperId: paper.id,
        durationSeconds: 3600,
        serverDeadline: new Date(Date.now() + 3_600_000),
        status: 'submitted',
        submittedAt: new Date(),
      },
    });
    return prisma.writingSubmission.create({
      data: {
        attemptId: attempt.id,
        studentId: student.id,
        taskType: 'task2',
        essayText: 'x'.repeat(200),
        wordCount: 40,
        status: 'pending',
      },
    });
  }

  beforeAll(async () => { await prisma.$connect(); });
  afterAll(async () => { await prisma.$disconnect(); });
  beforeEach(async () => {
    await truncateAll(prisma as never);
    reply = GOOD;
    name = 'mock';
  });

  it('stores a good reply as completed', async () => {
    const s = await submission();
    const saved = await service.evaluateSubmission(s.id);
    expect(saved.status).toBe('completed');
    expect(Number(saved.overallBand)).toBe(6.5);
  });

  it('stores an out-of-range reply clamped, never as-is', async () => {
    const s = await submission();
    reply = { ...GOOD, taskAchievement: 14, coherenceCohesion: 8.8 };
    const saved = await service.evaluateSubmission(s.id);
    expect(Number(saved.taskAchievement)).toBe(9);
    expect(Number(saved.coherenceCohesion)).toBe(9);
  });

  it('marks the evaluation failed, with a reason, when the reply is unusable', async () => {
    const s = await submission();
    reply = 'not json at all';
    await expect(service.evaluateSubmission(s.id)).rejects.toThrow(InvalidAiOutputError);

    const row = await prisma.aiEvaluation.findUniqueOrThrow({ where: { submissionId: s.id } });
    expect(row.status).toBe('failed');
    expect(row.errorMessage).toMatch(/not a JSON object/);
    expect(Number(row.overallBand)).toBe(0); // the default, never a model value
  });

  it('fails instead of storing a reply with a missing criterion', async () => {
    const s = await submission();
    const { lexicalResource: _omit, ...rest } = GOOD;
    reply = rest;
    await expect(service.evaluateSubmission(s.id)).rejects.toThrow(/lexicalResource/);
    const row = await prisma.aiEvaluation.findUniqueOrThrow({ where: { submissionId: s.id } });
    expect(row.status).toBe('failed');
  });

  it.each(['gemini', 'openai', 'mock'] as const)('attributes the result to %s', async (engine) => {
    const s = await submission();
    name = engine;
    const saved = await service.evaluateSubmission(s.id);
    expect(saved.provider).toBe(engine);
  });
});
