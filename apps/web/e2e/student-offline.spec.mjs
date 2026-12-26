import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const TEST_DB = process.env.TEST_DATABASE_URL ?? 'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public';

const seed = JSON.parse(readFileSync(new URL('./.seed.json', import.meta.url), 'utf8'));

/**
 * docs/IMPROVEMENT_PLAN.md 2.3: the connection drops mid-exam. The student keeps answering and even
 * submits; everything is kept on the device and delivered when the connection returns.
 */
test('student sits the exam through a dropped connection and still gets the result', async ({ page, context }) => {
  await page.goto('/login');
  await page.locator('#email').fill(seed.email);
  await page.locator('#password').fill(seed.password);
  await page.getByRole('button', { name: /sign in to dashboard/i }).click();
  await page.waitForURL(/\/student/);

  await page.goto(`/student/practice/${seed.paperId}`);
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);
  await expect(page.getByText('Which option is correct?')).toBeVisible();
  const attemptId = page.url().match(/attempts\/([0-9a-f-]{36})/)[1];

  // The connection goes away. The exam does not stop.
  await context.setOffline(true);
  await page.locator('input[type="radio"]').nth(1).check();
  await expect(page.getByTestId('connection-banner')).toBeVisible();
  await expect(page.getByTestId('connection-banner')).toContainText(/saved on this device/i);

  // The answer is already in the browser's own copy.
  const journal = await page.evaluate((id) => localStorage.getItem(`ielts_exam_journal:${id}`), attemptId);
  expect(journal).toContain('selected_option_id');

  // Submitting offline is accepted and waits for the connection.
  await page.locator('#ielts-reading-test-submit-button').click();
  await page.getByRole('button', { name: /submit now/i }).click();
  await expect(page.getByTestId('submit-pending')).toBeVisible();
  await expect(page.getByTestId('submit-pending')).toContainText(/keep this page open/i);

  // The connection returns: the answer and the submit are delivered, and the result appears.
  await context.setOffline(false);
  const results = page.getByRole('dialog', { name: /test results/i });
  await expect(results).toBeVisible({ timeout: 30_000 });
  await expect(results).toContainText('1/1');
  await expect(page.getByTestId('submit-pending')).toHaveCount(0);
  const left = await page.evaluate((id) => localStorage.getItem(`ielts_exam_journal:${id}`), attemptId);
  expect(left).toBeNull(); // nothing left to send
});

test('the timer ends while the student is offline: what they wrote is accepted when the connection returns', async ({ page, context }) => {
  test.setTimeout(150_000);
  const prisma = new PrismaClient({ datasources: { db: { url: TEST_DB } } });
  try {
    await page.goto('/login');
    await page.locator('#email').fill(seed.email);
    await page.locator('#password').fill(seed.password);
    await page.getByRole('button', { name: /sign in to dashboard/i }).click();
    await page.waitForURL(/\/student/);
    await page.goto(`/student/practice/${seed.paperId}`);
    await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);
    await expect(page.getByText('Which option is correct?')).toBeVisible();
    const attemptId = page.url().match(/attempts\/([0-9a-f-]{36})/)[1];

    // Shorten the exam to about 45 s; the page learns the new deadline from its next status poll.
    const deadline = new Date(Date.now() + 45_000);
    await prisma.testAttempt.update({ where: { id: attemptId }, data: { serverDeadline: deadline } });
    await page.waitForTimeout(17_000);

    // The connection drops, and the server has heard nothing from this attempt for minutes.
    await context.setOffline(true);
    await prisma.testAttempt.update({ where: { id: attemptId }, data: { lastHeartbeatAt: new Date(deadline.getTime() - 5 * 60_000) } });
    await page.locator('input[type="radio"]').nth(1).check(); // correct answer, written before the deadline

    // The timer runs out offline: the exam locks and waits for the connection.
    await expect(page.getByTestId('submit-pending')).toBeVisible({ timeout: 60_000 });

    // The server closes the attempt at the deadline, with nothing from this student's answers.
    await expect.poll(async () => (await prisma.testAttempt.findUnique({ where: { id: attemptId } })).status, { timeout: 30_000 }).toBe('auto_submitted');
    expect(Number((await prisma.testAttempt.findUnique({ where: { id: attemptId } })).rawScore)).toBe(0);

    // The connection returns: the answer written before the deadline is accepted and graded.
    await context.setOffline(false);
    const results = page.getByRole('dialog', { name: /test results/i });
    await expect(results).toBeVisible({ timeout: 30_000 });
    await expect(results).toContainText('1/1');
    const row = await prisma.testAttempt.findUnique({ where: { id: attemptId } });
    expect(row.lateSyncedAt).not.toBeNull();
  } finally {
    await prisma.$disconnect();
  }
});
