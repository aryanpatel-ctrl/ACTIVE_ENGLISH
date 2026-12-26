import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');

const seed = JSON.parse(readFileSync(new URL('./.seed.json', import.meta.url), 'utf8'));
const url =
  process.env.TEST_DATABASE_URL ??
  'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public';
const prisma = new PrismaClient({ datasources: { db: { url } } });

const TASK1 = 'The chart shows a steady rise in sales across the five years, led by the online channel.';
const TASK2 = 'Both views have merit, but on balance I believe cities should invest in public transport first.';

test.afterAll(async () => {
  await prisma.$disconnect();
});

test('student sits a writing paper and both essays reach the reviewer', async ({ page }) => {
  const reviewerNotices = () =>
    prisma.notification.count({ where: { userId: { in: [seed.facultyId, seed.faculty2Id] }, title: { contains: 'review' } } });
  const noticesBefore = await reviewerNotices();

  // Sign in through the real form.
  await page.goto('/login');
  await page.locator('#email').fill(seed.email);
  await page.locator('#password').fill(seed.password);
  await page.getByRole('button', { name: /sign in to dashboard/i }).click();
  await page.waitForURL(/\/student/);

  // Open the writing paper: a timed attempt starts and the exam appears.
  await page.goto(`/student/practice/${seed.writingPaperId}`);
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);
  const attemptId = page.url().match(/attempts\/([0-9a-f-]{36})/)[1];
  await expect(page.getByText('Describe the chart.')).toBeVisible();

  const essay = page.locator('#writing-essay');
  await essay.fill(TASK1);

  // Part 2 starts empty and has its own text.
  await page.locator('.ielts-reading-palette-section[data-part-number="2"]').click();
  await expect(page.getByText('Discuss both views.')).toBeVisible();
  await expect(essay).toHaveValue('');
  await essay.fill(TASK2);

  // Going back and forth keeps what was typed in each part.
  await page.locator('.ielts-reading-palette-section[data-part-number="1"]').click();
  await expect(essay).toHaveValue(TASK1);
  await page.locator('.ielts-reading-palette-section[data-part-number="2"]').click();
  await expect(essay).toHaveValue(TASK2);

  // Submit.
  await page.locator('#ielts-reading-test-submit-button').click();
  await page.getByRole('button', { name: /submit now/i }).click();
  await expect(page.getByRole('heading', { name: 'Submitted' })).toBeVisible();

  // The server closed the attempt and created one submission per task with
  // exactly what the student typed, assigned to the reviewer.
  const attempt = await prisma.testAttempt.findUniqueOrThrow({ where: { id: attemptId } });
  expect(attempt.status).toBe('submitted');

  const rows = await prisma.writingSubmission.findMany({
    where: { attemptId },
    orderBy: { taskType: 'asc' },
  });
  expect(rows.map((r) => r.taskType)).toEqual(['task1', 'task2']);
  expect(rows.map((r) => r.essayText)).toEqual([TASK1, TASK2]);
  expect(rows.every((r) => r.status === 'pending')).toBe(true);
  // There are two reviewers now; the one with the lighter load gets the essays.
  const reviewers = [seed.facultyId, seed.faculty2Id];
  expect(rows.every((r) => reviewers.includes(r.assignedFacultyId))).toBe(true);

  // Reviewer notifications are sent just after the commit.
  await expect
    .poll(reviewerNotices, { timeout: 15_000 })
    .toBe(noticesBefore + 2);
});
