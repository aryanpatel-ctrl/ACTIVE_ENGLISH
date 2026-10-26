import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AttemptsService } from '../src/attempts/attempts.service';
import { seedMock, seedReadingPaper, truncateAll } from './fixtures';
import { sleep, withDelayedReads as delayReads } from './delayed-prisma';
import { resolveTestDatabaseUrl } from './test-db';

/**
 * Phase 0 safety net for docs/IMPROVEMENT_PLAN.md (items 1.1 - 1.6).
 *
 * Tests named "[KNOWN BUG -> plan X.Y]" use `it.fails`: they PASS while the bug
 * exists and turn RED the moment it is fixed. When that happens, change
 * `it.fails` to `it` — the assertion inside is already the desired behaviour.
 * Plain `it` tests pin behaviour that is correct today and must not regress.
 */

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const calls = {
  writingSubmissions: [] as string[],
};

const redis = {
  setAttemptDeadline: async () => undefined,
  clearAttemptDeadline: async () => undefined,
};
const jobs = {
  setAutoSubmitHandler: () => undefined,
  scheduleAutoSubmit: async () => undefined,
  cancelAutoSubmit: async () => undefined,
};
let failWritingSubmissions = false;
const faculty = {
  createSubmissionsForAttempt: async (id: string, _tx?: unknown) => {
    if (failWritingSubmissions) throw new Error('could not create submissions');
    calls.writingSubmissions.push(id);
    return [];
  },
  notifyReviewers: async () => undefined,
};

function makeService(db: unknown = prisma) {
  return new AttemptsService(db as never, redis as never, jobs as never, faculty as never);
}

const service = makeService();

beforeAll(async () => {
  await prisma.$connect();
});
afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await truncateAll(prisma as never);
  await prisma.cmsPassage.deleteMany();
  await prisma.cmsListeningPart.deleteMany();
  calls.writingSubmissions.length = 0;
  failWritingSubmissions = false;
});

/** Reading paper whose first section is backed by a CMS passage holding answer keys. */
async function seedCmsBackedReadingPaper() {
  const seeded = await seedReadingPaper(prisma);
  const passage = await prisma.cmsPassage.create({
    data: {
      title: 'CMS passage',
      htmlContent: '<p>Passage text</p>',
      blocks: [
        {
          id: 'blk-1',
          type: 'fill_in_the_blanks',
          config: {
            correctAnswers: { '1': 'CMS_SECRET_ANSWER_ONE' },
            acceptableVariants: ['CMS_SECRET_VARIANT'],
          },
        },
      ],
    },
  });
  const section = await prisma.section.create({
    data: {
      paperId: seeded.readingPaperId,
      sectionType: 'reading_passage',
      orderIndex: 1,
      title: 'Passage 1',
      passageText: '<p>Passage text</p>',
      cmsPassageId: passage.id,
    },
  });
  return { ...seeded, passageId: passage.id, sectionId: section.id };
}

describe('student attempt payload: answer keys while in progress', () => {
  it('strips snake_case keys from question payloads', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    const json = JSON.stringify(attempt.paper.paperQuestions);
    expect(json).not.toContain('correct_answer');
    expect(json).not.toContain('correct_answers');
    // Options the student must see are still present.
    expect(json).toContain('1901');
  });

  it('hides the listening transcript while in progress', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    await prisma.paper.update({ where: { id: readingPaperId }, data: { skill: 'listening' } });
    await prisma.section.create({
      data: {
        paperId: readingPaperId,
        sectionType: 'listening_audio',
        orderIndex: 1,
        transcriptText: 'TRANSCRIPT_SECRET',
        audioUrl: 'https://example.com/a.mp3',
      },
    });

    const attempt = await service.start(studentId, { paperId: readingPaperId });
    expect(JSON.stringify(attempt)).not.toContain('TRANSCRIPT_SECRET');
  });

  // CMS blocks are camelCase (correctAnswers, ...) but the stripper only knows
  // snake_case, and the section is spread into the response.
  it('does not send CMS block answer keys to the student', async () => {
    const { studentId, readingPaperId } = await seedCmsBackedReadingPaper();
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    const json = JSON.stringify(attempt);
    expect(json).not.toContain('CMS_SECRET_ANSWER_ONE');
    expect(json).not.toContain('CMS_SECRET_VARIANT');
  });

  it('still sends the CMS passage structure the exam needs', async () => {
    const { studentId, readingPaperId } = await seedCmsBackedReadingPaper();
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    const section = attempt.paper.sections[0] as any;
    expect(section.cmsPassage?.htmlContent).toContain('Passage text');
    expect(Array.isArray(section.cmsPassage?.blocks)).toBe(true);
  });
});

describe('student attempt payload: answer keys after the sitting', () => {
  it('reveals keys after a normal submit (review mode)', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    const done = await service.submit(studentId, attempt.id);

    expect(done.status).toBe('submitted');
    expect(JSON.stringify(done.paper.paperQuestions)).toContain('correct_answer');
  });

  it('reveals keys for an auto-submitted sitting too (review mode)', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await prisma.testAttempt.update({
      where: { id: attempt.id },
      data: { serverDeadline: new Date(Date.now() - 30_000) },
    });

    await service.autoSubmitExpired(attempt.id);
    const view = await service.getForStudent(studentId, attempt.id);

    expect(view.status).toBe('auto_submitted');
    expect(JSON.stringify(view.paper.paperQuestions)).toContain('correct_answer');
  });

  it('does not reveal keys after leaving without submitting', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    await service.leave(studentId, attempt.id);
    const view = await service.getForStudent(studentId, attempt.id);

    expect(view.status).toBe('expired');
    expect(JSON.stringify(view.paper.paperQuestions)).not.toContain('correct_answer');
  });
});

describe('mock retake rules', () => {
  it('blocks a retake after a submitted attempt', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const { mockTestId } = await seedMock(prisma, { readingPaperId, studentId });

    const a = await service.start(studentId, { paperId: readingPaperId, mockTestId });
    await service.submit(studentId, a.id);

    await expect(
      service.start(studentId, { paperId: readingPaperId, mockTestId }),
    ).rejects.toThrow(/no retake/i);
  });

  // Decision 2026-10-22: leaving a mock ends that sitting and the student may
  // start a new one. (The key leak that made blocking this attractive is closed.)
  it('lets a student start a new sitting after leaving a mock without submitting', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const { mockTestId } = await seedMock(prisma, { readingPaperId, studentId });

    const first = await service.start(studentId, { paperId: readingPaperId, mockTestId });
    await service.leave(studentId, first.id);
    const second = await service.start(studentId, { paperId: readingPaperId, mockTestId });

    expect(second.id).not.toBe(first.id);
    expect(second.status).toBe('in_progress');
  });
});

describe('concurrent finalize (double submit / submit vs auto-submit)', () => {
  /**
   * Both callers read the attempt as in_progress before either writes. The
   * delay is on the attempt read finalizeAttempt does (it is the only one that
   * includes `answers`).
   */
  const slowFinalizeReads = () =>
    makeService(
      delayReads(prisma, [
        {
          model: 'testAttempt',
          method: 'findUnique',
          ms: 200,
          when: (args) => Boolean(args?.include?.answers && args?.include?.paper),
        },
      ]),
    );

  it('grades and audits a reading attempt exactly once', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    const slow = slowFinalizeReads();

    await Promise.allSettled([
      slow.submit(studentId, attempt.id),
      slow.submit(studentId, attempt.id),
    ]);

    const audits = await prisma.auditLog.count({
      where: { target: attempt.id, action: { in: ['attempt.submit', 'attempt.auto_submit'] } },
    });
    expect(audits).toBe(1);
  });

  it('creates writing submissions exactly once on a double submit', async () => {
    const { studentId } = await seedReadingPaper(prisma);
    const paperId = randomUUID();
    await prisma.paper.create({
      data: { id: paperId, skill: 'writing_task2', title: 'Task 2', status: 'published' },
    });
    const attempt = await service.start(studentId, { paperId });
    const slow = slowFinalizeReads();

    await Promise.allSettled([
      slow.submit(studentId, attempt.id),
      slow.submit(studentId, attempt.id),
    ]);

    expect(calls.writingSubmissions).toEqual([attempt.id]);
  });

  it('a single submit creates writing submissions once (baseline)', async () => {
    const { studentId } = await seedReadingPaper(prisma);
    const paperId = randomUUID();
    await prisma.paper.create({
      data: { id: paperId, skill: 'writing_task2', title: 'Task 2', status: 'published' },
    });
    const attempt = await service.start(studentId, { paperId });

    await service.submit(studentId, attempt.id);

    expect(calls.writingSubmissions).toEqual([attempt.id]);
  });
});

describe('auto-submit job racing the student', () => {
  // The deadline passes while the student is clicking Submit, so the BullMQ job
  // and the request both finalize the same attempt.
  it('finalizes once when the job and a submit collide', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await prisma.testAttempt.update({
      where: { id: attempt.id },
      data: { serverDeadline: new Date(Date.now() - 30_000) },
    });
    const slow = makeService(
      delayReads(prisma, [
        {
          model: 'testAttempt',
          method: 'findUnique',
          ms: 200,
          when: (args) => Boolean(args?.include?.answers && args?.include?.paper),
        },
      ]),
    );

    await Promise.allSettled([
      slow.autoSubmitExpired(attempt.id),
      slow.submit(studentId, attempt.id),
    ]);

    const audits = await prisma.auditLog.count({
      where: { target: attempt.id, action: { in: ['attempt.submit', 'attempt.auto_submit'] } },
    });
    expect(audits).toBe(1);
  });

  it('a lone auto-submit after the deadline finalizes exactly once (baseline)', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await prisma.testAttempt.update({
      where: { id: attempt.id },
      data: { serverDeadline: new Date(Date.now() - 30_000) },
    });

    await service.autoSubmitExpired(attempt.id);
    await service.autoSubmitExpired(attempt.id); // a duplicate job delivered later is a no-op

    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.status).toBe('auto_submitted');
    const audits = await prisma.auditLog.count({
      where: { target: attempt.id, action: 'attempt.auto_submit' },
    });
    expect(audits).toBe(1);
  });
});

describe('autosave racing with finalize', () => {
  // autosave passes the "is it open?" check, the attempt is then graded and
  // closed, and the late autosave still writes an answer row afterwards.
  it('does not write answers after the attempt was closed', async () => {
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    const slowAutosave = makeService(
      delayReads(prisma, [{ model: 'paperQuestion', method: 'findMany', ms: 300 }]),
    );

    const saving = slowAutosave.autosave(studentId, attempt.id, {
      answers: [
        {
          questionId: questionIds[0],
          studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' },
        },
      ],
    } as never);
    await sleep(50); // let autosave pass its open-check
    await service.submit(studentId, attempt.id);
    await saving.catch(() => undefined);

    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.status).toBe('submitted');

    // Anything saved after grading is never graded: it must not exist.
    const ungraded = await prisma.answer.count({
      where: { attemptId: attempt.id, isCorrect: null },
    });
    expect(ungraded).toBe(0);
  });
});

describe('autosave vs close: the answer is graded or refused, never lost', () => {
  it('stays consistent when a save and the submit race (run repeatedly)', async () => {
    for (let i = 0; i < 8; i += 1) {
      await truncateAll(prisma as never);
      const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
      const attempt = await service.start(studentId, { paperId: readingPaperId });

      const [save, submit] = await Promise.allSettled([
        service.autosave(studentId, attempt.id, {
          answers: [
            {
              questionId: questionIds[0],
              studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' },
            },
          ],
        } as never),
        service.submit(studentId, attempt.id),
      ]);

      const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
      expect(row.status, `run ${i}`).toBe('submitted');
      expect(submit.status, `run ${i} submit`).toBe('fulfilled');
      const answers = await prisma.answer.findMany({ where: { attemptId: attempt.id } });
      if (save.status === 'fulfilled') {
        // The save landed before the close, so it is in the score.
        expect(answers, `run ${i}`).toHaveLength(1);
        expect(answers[0].isCorrect, `run ${i}`).toBe(true);
        expect(Number(row.rawScore), `run ${i}`).toBe(1);
      } else {
        // The save arrived after the close, so it was refused and nothing was kept.
        expect(answers, `run ${i}`).toHaveLength(0);
        expect(Number(row.rawScore), `run ${i}`).toBe(0);
      }
    }
  });
});

describe('writing submissions are created with the close', () => {
  const writingPaper = async () => {
    const { studentId } = await seedReadingPaper(prisma);
    const paperId = randomUUID();
    await prisma.paper.create({
      data: { id: paperId, skill: 'writing_task2', title: 'Task 2', status: 'published' },
    });
    return { studentId, paperId };
  };

  it('keeps the attempt open when the submissions cannot be created, so the student can retry', async () => {
    const { studentId, paperId } = await writingPaper();
    const attempt = await service.start(studentId, { paperId });
    failWritingSubmissions = true;

    await expect(service.submit(studentId, attempt.id)).rejects.toThrow(/could not create submissions/);

    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(row.status).toBe('in_progress');
    expect(row.submittedAt).toBeNull();
    const audits = await prisma.auditLog.count({
      where: { target: attempt.id, action: { in: ['attempt.submit', 'attempt.auto_submit'] } },
    });
    expect(audits).toBe(0);

    failWritingSubmissions = false;
    const done = await service.submit(studentId, attempt.id);
    expect(done.status).toBe('submitted');
    expect(calls.writingSubmissions).toEqual([attempt.id]);
  });

  it('does not let a failing timer cleanup undo a committed submission', async () => {
    const { studentId, readingPaperId } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    const flaky = new AttemptsService(
      prisma as never,
      { setAttemptDeadline: async () => undefined, clearAttemptDeadline: async () => { throw new Error('redis down'); } } as never,
      jobs as never,
      faculty as never,
    );

    const done = await flaky.submit(studentId, attempt.id);

    expect(done.status).toBe('submitted');
  });
});

describe('two essays saved at the same moment', () => {
  it('keeps both Task 1 and Task 2 (run repeatedly)', async () => {
    for (let i = 0; i < 6; i += 1) {
      await truncateAll(prisma as never);
      const { studentId } = await seedReadingPaper(prisma);
      const paperId = randomUUID();
      await prisma.paper.create({
        data: { id: paperId, skill: 'writing', title: 'Writing', status: 'published' },
      });
      const attempt = await service.start(studentId, { paperId });

      await Promise.all([
        service.autosaveEssay(studentId, attempt.id, { taskType: 'task1', essayText: 'Task one text' } as never),
        service.autosaveEssay(studentId, attempt.id, { taskType: 'task2', essayText: 'Task two text' } as never),
      ]);

      const view = await service.getForStudent(studentId, attempt.id);
      expect(view.essays, `run ${i}`).toEqual({ task1: 'Task one text', task2: 'Task two text' });
    }
  });

  it('refuses an essay save after the attempt was closed', async () => {
    const { studentId } = await seedReadingPaper(prisma);
    const paperId = randomUUID();
    await prisma.paper.create({
      data: { id: paperId, skill: 'writing', title: 'Writing', status: 'published' },
    });
    const attempt = await service.start(studentId, { paperId });
    await service.submit(studentId, attempt.id);

    await expect(
      service.autosaveEssay(studentId, attempt.id, { taskType: 'task1', essayText: 'late' } as never),
    ).rejects.toThrow(/no longer open/);
  });
});

describe('two skills of one mock finishing together', () => {
  it('keeps both band scores and computes the overall (run repeatedly)', async () => {
    for (let i = 0; i < 6; i += 1) {
      await truncateAll(prisma as never);
      const reading = await seedReadingPaper(prisma);
      const listening = await seedReadingPaper(prisma);
      await prisma.paper.update({ where: { id: listening.readingPaperId }, data: { skill: 'listening' } });
      const { mockTestId } = await seedMock(prisma, {
        readingPaperId: reading.readingPaperId,
        studentId: reading.studentId,
      });
      // Reading is started while the mock has no Listening paper: a mock is sat in order, so two
      // papers are never open together through the API, but the lock still has to hold if they are.
      const r = await service.start(reading.studentId, { paperId: reading.readingPaperId, mockTestId });
      await prisma.mockTest.update({
        where: { id: mockTestId },
        data: { listeningPaperId: listening.readingPaperId },
      });
      const l = await service.start(reading.studentId, { paperId: listening.readingPaperId, mockTestId });
      const slow = makeService(
        delayReads(prisma, [{ model: 'mockTestAssignment', method: 'findUnique', ms: 150 }]),
      );

      await Promise.all([
        slow.submit(reading.studentId, r.id),
        slow.submit(reading.studentId, l.id),
      ]);

      const assignment = await prisma.mockTestAssignment.findFirstOrThrow({ where: { mockTestId } });
      expect(assignment.readingBandScore, `run ${i} reading`).not.toBeNull();
      expect(assignment.listeningBandScore, `run ${i} listening`).not.toBeNull();
      expect(assignment.overallBandScore, `run ${i} overall`).not.toBeNull();
      expect(assignment.status, `run ${i}`).toBe('completed');
    }
  });
});

describe('a question with an unreadable payload', () => {
  // docs/IMPROVEMENT_PLAN.md item 2.5. It used to be skipped, which shrank the
  // maximum score and (because the band is scaled from raw/max) inflated every
  // other answer. Now its marks stay in the maximum and none are awarded.
  it('stays in the maximum score instead of inflating the others', async () => {
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    await prisma.question.update({
      where: { id: questionIds[2] },
      data: { payload: { primitive: 'text_blank', prompt: 'broken', blanks: [] } as never },
    });
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await service.autosave(studentId, attempt.id, {
      answers: [
        { questionId: questionIds[0], studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' } },
        { questionId: questionIds[1], studentAnswer: { primitive: 'radio_select', selected_option_id: 'TRUE' } },
      ],
    } as never);

    await service.submit(studentId, attempt.id);

    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    expect(Number(row.rawScore)).toBe(2);
    expect(Number(row.maxScore)).toBe(3); // was 2, which made 2/2 look like a perfect paper
  });

  it('does not stop the readable questions from being graded', async () => {
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    await prisma.question.update({
      where: { id: questionIds[2] },
      data: { payload: { primitive: 'nonsense' } as never },
    });
    const attempt = await service.start(studentId, { paperId: readingPaperId });
    await service.autosave(studentId, attempt.id, {
      answers: [{ questionId: questionIds[0], studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' } }],
    } as never);

    await service.submit(studentId, attempt.id);

    const answers = await prisma.answer.findMany({ where: { attemptId: attempt.id } });
    expect(answers).toHaveLength(1);
    expect(answers[0].isCorrect).toBe(true);
  });
});

describe('answers for a question that is not in the stored paper', () => {
  // docs/IMPROVEMENT_PLAN.md item 2.17. The exam builds some questions live from the
  // passage's CMS content. Where the stored paper has no matching question, the
  // answer cannot be kept or graded; that used to be dropped without a word.
  it('keeps saving the rest and reports the ones it could not keep', async () => {
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    const reply = await service.autosave(studentId, attempt.id, {
      answers: [
        { questionId: questionIds[0], studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' } },
        { questionId: 'fake-live-5', studentAnswer: { primitive: 'radio_select', selected_option_id: 'A' } },
      ],
    } as never);

    expect(reply.ok).toBe(true);
    expect((reply as { ignoredQuestionIds?: string[] }).ignoredQuestionIds).toEqual(['fake-live-5']);
    const kept = await prisma.answer.findMany({ where: { attemptId: attempt.id } });
    expect(kept.map((a) => a.questionId)).toEqual([questionIds[0]]);
  });

  it('says nothing extra when every answer belongs to the paper', async () => {
    const { studentId, readingPaperId, questionIds } = await seedReadingPaper(prisma);
    const attempt = await service.start(studentId, { paperId: readingPaperId });

    const reply = await service.autosave(studentId, attempt.id, {
      answers: [{ questionId: questionIds[0], studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' } }],
    } as never);

    expect('ignoredQuestionIds' in reply).toBe(false);
  });
});

describe('multi-select scoring through a real submit (one mark per correct letter)', () => {
  // docs/IMPROVEMENT_PLAN.md item 3.3, approved 2026-10-22.
  async function paperWithMultiSelect() {
    const { studentId } = await seedReadingPaper(prisma);
    const paperId = randomUUID();
    const questionId = randomUUID();
    await prisma.paper.create({ data: { id: paperId, skill: 'reading', title: 'Multi', status: 'published' } });
    await prisma.question.create({
      data: {
        id: questionId,
        skill: 'reading',
        questionType: 'multiple_choice_multi',
        marks: 2,
        payload: {
          primitive: 'checkbox_multi',
          prompt: 'Which TWO?',
          options: ['A', 'B', 'C', 'D', 'E'].map((id) => ({ id, label: `Option ${id}` })),
          correct_answers: ['B', 'D'],
          required_selections: 2,
          answer_slots: ['1', '2'],
        } as never,
      },
    });
    await prisma.paperQuestion.create({ data: { paperId, questionId, orderIndex: 1 } });
    return { studentId, paperId, questionId };
  }

  const submitWith = async (picked: string[]) => {
    const { studentId, paperId, questionId } = await paperWithMultiSelect();
    const attempt = await service.start(studentId, { paperId });
    await service.autosave(studentId, attempt.id, {
      answers: [{ questionId, studentAnswer: { primitive: 'checkbox_multi', selected_option_ids: picked } }],
    } as never);
    await service.submit(studentId, attempt.id);
    const row = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
    const saved = await prisma.answer.findFirstOrThrow({ where: { attemptId: attempt.id } });
    return { raw: Number(row.rawScore), max: Number(row.maxScore), marks: Number(saved.marksAwarded), correct: saved.isCorrect };
  };

  it('both correct letters earn two marks', async () => {
    expect(await submitWith(['D', 'B'])).toEqual({ raw: 2, max: 2, marks: 2, correct: true });
  });

  it('one correct letter earns one mark (it used to earn none)', async () => {
    expect(await submitWith(['B', 'E'])).toEqual({ raw: 1, max: 2, marks: 1, correct: false });
  });

  it('no correct letter earns nothing', async () => {
    expect(await submitWith(['A', 'C'])).toEqual({ raw: 0, max: 2, marks: 0, correct: false });
  });
});

describe('a mock is sat in order: Listening, Reading, Writing', () => {
  it('refuses a later paper until the earlier ones are submitted, and says where to go afterwards', async () => {
    await truncateAll(prisma as never);
    const reading = await seedReadingPaper(prisma);
    const listening = await seedReadingPaper(prisma);
    await prisma.paper.update({ where: { id: listening.readingPaperId }, data: { skill: 'listening' } });
    const { mockTestId } = await seedMock(prisma, {
      readingPaperId: reading.readingPaperId,
      studentId: reading.studentId,
    });
    await prisma.mockTest.update({
      where: { id: mockTestId },
      data: { listeningPaperId: listening.readingPaperId },
    });
    const student = reading.studentId;

    await expect(
      service.start(student, { paperId: reading.readingPaperId, mockTestId }),
    ).rejects.toThrow(/Sit the Listening paper first/);

    const l = await service.start(student, { paperId: listening.readingPaperId, mockTestId });
    // Still not allowed while Listening is only in progress.
    await expect(
      service.start(student, { paperId: reading.readingPaperId, mockTestId }),
    ).rejects.toThrow(/Sit the Listening paper first/);

    const open = await service.getForStudent(student, l.id);
    const assignment = await prisma.mockTestAssignment.findFirstOrThrow({ where: { mockTestId } });
    expect(open.mockAssignmentId).toBe(assignment.id);

    await service.submit(student, l.id);
    const r = await service.start(student, { paperId: reading.readingPaperId, mockTestId });
    expect(r.id).toBeTruthy();
  });

  it('does not apply to practice attempts', async () => {
    await truncateAll(prisma as never);
    const reading = await seedReadingPaper(prisma);
    const attempt = await service.start(reading.studentId, { paperId: reading.readingPaperId });
    const open = await service.getForStudent(reading.studentId, attempt.id);
    expect(open.mockAssignmentId).toBeNull();
  });
});
