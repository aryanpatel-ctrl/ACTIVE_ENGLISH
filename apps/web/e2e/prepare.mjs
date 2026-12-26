/**
 * Migrates the throwaway test database and seeds one student + one published
 * reading paper, then writes e2e/.seed.json for the spec. Refuses to touch any
 * database whose name does not contain "test".
 */
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');

const url =
  process.env.TEST_DATABASE_URL ??
  'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public';
const name = new URL(url).pathname.replace(/^\//, '').split('?')[0];
if (!/test/i.test(name)) {
  throw new Error(`Refusing to seed "${name}": the database name must contain "test".`);
}

execSync('npx prisma migrate deploy', {
  cwd: fileURLToPath(new URL('../../api', import.meta.url)),
  env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  stdio: 'pipe',
});

const prisma = new PrismaClient({ datasources: { db: { url } } });
await prisma.$executeRawUnsafe(`
  TRUNCATE TABLE
    answers, attempt_integrity_events, writing_scores, ai_evaluations,
    writing_submissions, test_attempts, mock_test_assignments, mock_tests,
    paper_questions, questions, writing_prompts, sections, papers,
    notifications, audit_logs, refresh_tokens, password_reset_tokens, users,
    cms_passages, cms_listening_parts, cms_writing_tasks
  RESTART IDENTITY CASCADE;
`);

const password = 'E2e-Student-123!';
const email = 'e2e-student@test.local';
await prisma.user.create({
  data: {
    id: randomUUID(),
    email,
    passwordHash: await argon2.hash(password),
    fullName: 'E2E Student',
    role: 'student',
    status: 'active',
  },
});

const paperId = randomUUID();
const questionId = randomUUID();
const sectionId = randomUUID();
await prisma.paper.create({
  data: { id: paperId, skill: 'reading', title: 'E2E Reading Paper', status: 'published' },
});
await prisma.section.create({
  data: {
    id: sectionId,
    paperId,
    sectionType: 'reading_passage',
    orderIndex: 1,
    title: 'Passage 1',
    passageText: '<p>E2E passage body text.</p>',
  },
});
await prisma.question.create({
  data: {
    id: questionId,
    skill: 'reading',
    questionType: 'multiple_choice_one',
    marks: 1,
    payload: {
      primitive: 'radio_select',
      prompt: 'Which option is correct?',
      options: [
        { id: 'A', label: 'Wrong answer' },
        { id: 'B', label: 'Right answer' },
      ],
      correct_answer: 'B',
    },
  },
});
await prisma.paperQuestion.create({
  data: { paperId, questionId, sectionId, orderIndex: 1 },
});

// A reviewer, so a submitted writing paper has someone to be assigned to.
const facultyId = randomUUID();
await prisma.user.create({
  data: {
    id: facultyId,
    email: 'e2e-faculty@test.local',
    passwordHash: await argon2.hash('E2e-Faculty-123!'),
    fullName: 'E2E Faculty',
    role: 'faculty',
    status: 'active',
  },
});

// A combined Writing paper: Task 1 and Task 2.
const writingPaperId = randomUUID();
await prisma.paper.create({
  data: { id: writingPaperId, skill: 'writing', title: 'E2E Writing Paper', status: 'published' },
});
await prisma.writingPrompt.createMany({
  data: [
    { paperId: writingPaperId, taskType: 'task1', promptText: 'Describe the chart.', minWordCount: 150 },
    { paperId: writingPaperId, taskType: 'task2', promptText: 'Discuss both views.', minWordCount: 250 },
  ],
});


// ───────────────────────────────────────────────────────────────────────────────────────────
// A fuller school, so every page has something to show: an administrator, a second reviewer,
// more students, CMS content, a Listening paper, mocks in several states, and a few finished
// sittings (Reading, and a Writing essay waiting for review and one already scored).
// ───────────────────────────────────────────────────────────────────────────────────────────
const adminPassword = 'E2e-Admin-123!';
const adminId = randomUUID();
await prisma.user.create({
  data: { id: adminId, email: 'e2e-admin@test.local', passwordHash: await argon2.hash(adminPassword), fullName: 'E2E Admin', role: 'admin', status: 'active' },
});
const faculty2Id = randomUUID();
await prisma.user.create({
  data: { id: faculty2Id, email: 'e2e-faculty2@test.local', passwordHash: await argon2.hash('E2e-Faculty-123!'), fullName: 'E2E Faculty Two', role: 'faculty', status: 'active' },
});
const studentRows = [];
for (const [n, label] of [[2, 'Two'], [3, 'Three']]) {
  const id = randomUUID();
  await prisma.user.create({
    data: { id, email: `e2e-student${n}@test.local`, passwordHash: await argon2.hash(password), fullName: `E2E Student ${label}`, role: 'student', status: 'active' },
  });
  studentRows.push(id);
}
const student = await prisma.user.findUniqueOrThrow({ where: { email } });

// CMS content the builders list and the assemblers pick from.
const mcBlock = (n) => ({
  id: `blk-${n}`,
  type: 'MultipleChoice',
  config: {
    instruction: 'Choose the correct letter.',
    questions: [{ id: `q${n}`, number: n, prompt: `Question ${n}`, options: ['A', 'B', 'C'].map((id) => ({ id, text: `Option ${id}` })), correctAnswer: 'B' }],
  },
});
const cmsPassage = await prisma.cmsPassage.create({
  data: { title: 'E2E CMS Passage', htmlContent: '<p>A passage written in the builder.</p>', blocks: [mcBlock(1)], createdBy: adminId },
});
const cmsListeningPart = await prisma.cmsListeningPart.create({
  data: { title: 'E2E CMS Listening Part', audioUrl: 'https://example.test/e2e-audio.mp3', blocks: [mcBlock(1)], createdBy: adminId },
});
await prisma.cmsWritingTask.create({
  data: { title: 'E2E CMS Writing Task', taskType: 'task1', visualType: 'bar', promptHtml: '<p>Describe the chart.</p>', minWordCount: 150, createdBy: adminId },
});

// A published Listening paper.
const listeningPaperId = randomUUID();
const listeningSectionId = randomUUID();
const listeningQuestionId = randomUUID();
await prisma.paper.create({ data: { id: listeningPaperId, skill: 'listening', title: 'E2E Listening Paper', status: 'published' } });
await prisma.section.create({
  data: { id: listeningSectionId, paperId: listeningPaperId, sectionType: 'listening_audio', orderIndex: 1, title: 'Part 1', audioUrl: 'https://example.test/e2e-audio.mp3', transcriptText: 'E2E transcript.' },
});
await prisma.question.create({
  data: {
    id: listeningQuestionId, skill: 'listening', questionType: 'multiple_choice_one', marks: 1,
    payload: { primitive: 'radio_select', prompt: 'What did the speaker say?', options: [{ id: 'A', label: 'One' }, { id: 'B', label: 'Two' }], correct_answer: 'B' },
  },
});
await prisma.paperQuestion.create({ data: { paperId: listeningPaperId, questionId: listeningQuestionId, sectionId: listeningSectionId, orderIndex: 1 } });
// A draft paper for the library.
await prisma.paper.create({ data: { skill: 'reading', title: 'E2E Draft Paper', status: 'draft' } });

// Mocks: one in draft and one live, both with the main student assigned.
const hour = 3_600_000;
const draftMock = await prisma.mockTest.create({
  data: { title: 'E2E Draft Mock', status: 'draft', createdById: adminId, readingPaperId: paperId, listeningPaperId, writingPaperId, audienceMode: 'selected' },
});
const liveMock = await prisma.mockTest.create({
  data: {
    title: 'E2E Live Mock', status: 'live', createdById: adminId, readingPaperId: paperId, listeningPaperId, writingPaperId,
    audienceMode: 'selected', scheduledLaunchAt: new Date(Date.now() - hour), availableUntil: new Date(Date.now() + 24 * hour),
  },
});
const liveAssignment = await prisma.mockTestAssignment.create({ data: { mockTestId: liveMock.id, studentId: student.id, status: 'not_started' } });
for (const id of studentRows) await prisma.mockTestAssignment.create({ data: { mockTestId: liveMock.id, studentId: id, status: 'not_started' } });
await prisma.mockTestAssignment.create({ data: { mockTestId: draftMock.id, studentId: student.id, status: 'not_started' } });

// Finished sittings of the second student (practice, not the mock): a Reading paper, and two Writing
// essays, one waiting for review and one already scored.
const sittingBase = { durationSeconds: 3600, serverDeadline: new Date(Date.now() - hour), status: 'submitted', submittedAt: new Date(Date.now() - hour) };
const readingAttempt = await prisma.testAttempt.create({
  data: { ...sittingBase, studentId: studentRows[0], paperId, rawScore: 1, maxScore: 1, bandScore: 9 },
});
const writingAttemptPending = await prisma.testAttempt.create({
  data: { ...sittingBase, studentId: studentRows[0], paperId: writingPaperId, essayText: JSON.stringify({ task1: 'An essay about the chart.', task2: 'An essay about both views.' }), wordCount: 9 },
});
const pendingSubmission = await prisma.writingSubmission.create({
  data: { attemptId: writingAttemptPending.id, studentId: studentRows[0], taskType: 'task1', essayText: 'An essay about the chart.', wordCount: 5, status: 'pending', assignedFacultyId: facultyId },
});
const writingAttemptDone = await prisma.testAttempt.create({
  data: { ...sittingBase, studentId: studentRows[1], paperId: writingPaperId, essayText: JSON.stringify({ task1: 'A scored essay.', task2: 'Another scored essay.' }), wordCount: 6, bandScore: 6.5 },
});
const scoredSubmission = await prisma.writingSubmission.create({
  data: { attemptId: writingAttemptDone.id, studentId: studentRows[1], taskType: 'task1', essayText: 'A scored essay.', wordCount: 3, status: 'reviewed', assignedFacultyId: facultyId },
});
await prisma.writingScore.create({
  data: { submissionId: scoredSubmission.id, taskAchievement: 6.5, coherenceCohesion: 6.5, lexicalResource: 6.5, grammarAccuracy: 6.5, bandScore: 6.5, feedbackText: 'Good.', reviewedById: facultyId },
});
await prisma.notification.create({
  data: { userId: student.id, type: 'general', title: 'Welcome', message: 'Welcome to the e2e school.', linkUrl: '/student' },
});

const ids = {
  adminId, faculty2Id, studentId: student.id, otherStudentId: studentRows[0],
  cmsPassageId: cmsPassage.id, cmsListeningPartId: cmsListeningPart.id,
  listeningPaperId, draftMockId: draftMock.id, liveMockId: liveMock.id, liveAssignmentId: liveAssignment.id,
  readingAttemptId: readingAttempt.id, pendingSubmissionId: pendingSubmission.id, scoredSubmissionId: scoredSubmission.id,
};

writeFileSync(
  new URL('./.seed.json', import.meta.url),
  JSON.stringify(
    {
      email, password, paperId, questionId, writingPaperId, facultyId,
      adminEmail: 'e2e-admin@test.local', adminPassword,
      facultyEmail: 'e2e-faculty@test.local', facultyPassword: 'E2e-Faculty-123!',
      ...ids,
    },
    null,
    2,
  ),
);
await prisma.$disconnect();
console.log(`e2e seed ready in "${name}"`);
