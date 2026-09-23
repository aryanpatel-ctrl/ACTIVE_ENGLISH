import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';

export type Seeded = {
  studentId: string;
  readingPaperId: string;
  questionIds: string[];
};

/** Wipe everything between tests. Order matters — FKs are restrictive. */
export async function truncateAll(prisma: PrismaClient) {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      answers, attempt_integrity_events, writing_scores, ai_evaluations,
      writing_submissions, test_attempts, mock_test_assignments, mock_tests,
      paper_questions, questions, writing_prompts, sections, papers,
      notifications, audit_logs, refresh_tokens, password_reset_tokens, users
    RESTART IDENTITY CASCADE;
  `);
}

/**
 * A published 3-question reading paper plus a student, which is the smallest
 * fixture that still exercises grading end to end.
 */
export async function seedReadingPaper(prisma: PrismaClient): Promise<Seeded> {
  const studentId = randomUUID();
  const readingPaperId = randomUUID();

  await prisma.user.create({
    data: {
      id: studentId,
      email: `student-${studentId}@test.local`,
      passwordHash: 'not-a-real-hash',
      fullName: 'Test Student',
      role: 'student',
      status: 'active',
    },
  });

  await prisma.paper.create({
    data: {
      id: readingPaperId,
      skill: 'reading',
      title: 'Integration Reading Paper',
      status: 'published',
    },
  });

  const payloads = [
    {
      primitive: 'radio_select',
      prompt: 'Q1: The passage says the bridge opened in?',
      options: [
        { id: 'A', label: '1890' },
        { id: 'B', label: '1901' },
        { id: 'C', label: '1923' },
      ],
      correct_answer: 'B',
    },
    {
      primitive: 'radio_select',
      prompt: 'Q2: True, False or Not Given?',
      options: [
        { id: 'TRUE', label: 'True' },
        { id: 'FALSE', label: 'False' },
        { id: 'NOT_GIVEN', label: 'Not Given' },
      ],
      correct_answer: 'TRUE',
    },
    {
      primitive: 'text_blank',
      prompt: 'Q3: The material used was ___.',
      blanks: [{ id: 'b1', correct_answers: ['granite', 'grey granite'] }],
      word_limit: 2,
    },
  ];

  const questionIds: string[] = [];
  for (const [index, payload] of payloads.entries()) {
    const id = randomUUID();
    questionIds.push(id);
    await prisma.question.create({
      data: {
        id,
        skill: 'reading',
        questionType: payload.primitive === 'text_blank' ? 'sentence_completion' : 'multiple_choice_one',
        payload: payload as never,
        marks: 1,
      },
    });
    await prisma.paperQuestion.create({
      data: { paperId: readingPaperId, questionId: id, orderIndex: index + 1 },
    });
  }

  return { studentId, readingPaperId, questionIds };
}

export async function seedMock(
  prisma: PrismaClient,
  opts: { readingPaperId: string; studentId: string },
) {
  const adminId = randomUUID();
  const mockTestId = randomUUID();

  await prisma.user.create({
    data: {
      id: adminId,
      email: `admin-${adminId}@test.local`,
      passwordHash: 'not-a-real-hash',
      fullName: 'Test Admin',
      role: 'admin',
      status: 'active',
    },
  });

  await prisma.mockTest.create({
    data: {
      id: mockTestId,
      title: 'Integration Mock',
      status: 'scheduled',
      createdById: adminId,
      readingPaperId: opts.readingPaperId,
      audienceMode: 'all',
    },
  });

  await prisma.mockTestAssignment.create({
    data: { mockTestId, studentId: opts.studentId, status: 'not_started' },
  });

  return { mockTestId, adminId };
}
