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
    notifications, audit_logs, refresh_tokens, password_reset_tokens, users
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

writeFileSync(
  new URL('./.seed.json', import.meta.url),
  JSON.stringify({ email, password, paperId, questionId, writingPaperId, facultyId }, null, 2),
);
await prisma.$disconnect();
console.log(`e2e seed ready in "${name}"`);
