import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { seed, signOut, stubAudio, signInWith } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL ?? 'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public' } },
});

/**
 * Scenario 5, a student practising on their own: the practice lists, the exam screen (timer, palette,
 * options, answering), the submit confirmation, the results with the answers, a Listening sitting
 * with its transcript afterwards, a Writing word count, and the results page.
 */
test.afterAll(async () => {
  await prisma.$disconnect();
});

const EMAIL = 'e2e-exam-user@test.local';

test.beforeAll(async () => {
  await prisma.user.upsert({
    where: { email: EMAIL },
    update: {},
    create: { email: EMAIL, fullName: 'E2E Exam User', role: 'student', status: 'active', passwordHash: await argon2.hash(seed.password) },
  });
});

test.beforeEach(async ({ page }) => {
  await stubAudio(page);
  await signInWith(page, 'student', EMAIL, seed.password);
});

const card = (page, title) => page.locator('div.group', { hasText: title }).first();

test('the practice list shows published papers only, and starting one opens a timed exam', async ({ page }) => {
  await page.goto('/student/practice');
  await expect(card(page, 'E2E Reading Paper')).toBeVisible();
  await expect(page.getByText('E2E Draft Paper')).toHaveCount(0); // a draft is not offered
  await card(page, 'E2E Reading Paper').getByRole('button', { name: /start timed test/i }).click();
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);

  // The exam: a running timer, the question, and no answer key anywhere in the page.
  const timer = page.getByRole('timer', { name: /time remaining/i });
  await expect(timer).toBeVisible();
  await expect(timer).toContainText(/\d+\s*minutes?/i); // counts down in minutes, like the real test
  await expect(page.getByText('Which option is correct?')).toBeVisible();
  expect(await page.content()).not.toContain('correct_answer');
  const attempt = await prisma.testAttempt.findFirstOrThrow({ where: { student: { email: EMAIL }, paperId: seed.paperId }, orderBy: { createdAt: 'desc' } });
  expect(attempt.status).toBe('in_progress');
  expect(attempt.mockTestId).toBeNull();
  expect(attempt.serverDeadline.getTime()).toBeGreaterThan(Date.now() + 50 * 60_000); // an hour, set by the server

  // The question palette says what is answered, and answering is saved to the server.
  await expect(page.getByRole('button', { name: 'Question 1, not answered' })).toBeVisible();
  await page.locator('input[type="radio"]').nth(1).check();
  await expect(page.getByRole('button', { name: 'Question 1, answered' })).toBeVisible();
  await expect.poll(async () => prisma.answer.count({ where: { attemptId: attempt.id } }), { timeout: 15_000 }).toBe(1);
});

test('the options sheet changes the contrast and text size, keeps focus inside, and closes with Escape', async ({ page }) => {
  await page.goto('/student/practice');
  await card(page, 'E2E Reading Paper').getByRole('button', { name: /start timed test|retake/i }).first().click();
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);

  const opener = page.getByRole('button', { name: /options: contrast and text size/i });
  await opener.click();
  // (The sheet's name follows the list that is open, so it is found by its class, not its name.)
  const dialog = page.locator('.options-overlay');
  await expect(dialog).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Options' })).toBeVisible();

  await dialog.getByRole('button', { name: /contrast/i }).click();
  await dialog.getByRole('button', { name: /white on black/i }).click();
  await expect(page.locator('.ielts-cbt-app[data-theme="white-on-black"]')).toBeVisible();
  await dialog.getByRole('button', { name: /^options$/i }).click();
  await dialog.getByRole('button', { name: /text size/i }).click();
  await dialog.getByRole('button', { name: /extra large/i }).click();
  await expect(page.locator('.ielts-cbt-app[data-text-size="extra-large"]')).toBeVisible();

  // Tab never leaves the sheet.
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('submitting: the confirmation can be declined, then the result and the answers are shown', async ({ page }) => {
  await page.goto('/student/practice');
  await card(page, 'E2E Reading Paper').getByRole('button', { name: /start timed test|retake/i }).first().click();
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);
  await page.locator('input[type="radio"]').nth(1).check();

  await page.locator('#ielts-reading-test-submit-button').click();
  const confirm = page.getByRole('dialog');
  await expect(confirm).toContainText(/1 \/ 1/);
  await confirm.getByRole('button', { name: /go back/i }).click();
  await expect(page.getByText('Which option is correct?')).toBeVisible(); // still sitting
  await expect(page.locator('input[type="radio"]').nth(1)).toBeEnabled();

  await page.locator('#ielts-reading-test-submit-button').click();
  await page.getByRole('button', { name: /submit now/i }).click();
  const results = page.getByRole('dialog', { name: /test results/i });
  await expect(results).toBeVisible();
  await expect(results).toContainText('Band Score');
  await expect(results).toContainText(/Band Score:\s*9/);
  await expect(results).toContainText('1/1');
  // A practice sitting, unlike a mock, shows the right answer afterwards.
  await expect(results).toContainText('B');

  // Once submitted the exam cannot be changed.
  await page.keyboard.press('Escape');
  await expect(page.locator('input[type="radio"]').nth(0)).toBeDisabled();
  const done = await prisma.testAttempt.findFirstOrThrow({ where: { student: { email: EMAIL }, paperId: seed.paperId, status: 'submitted' } });
  expect(Number(done.bandScore)).toBe(9);
});

test('a Listening sitting: wrong answer scores zero, and the transcript appears only afterwards', async ({ page }) => {
  await page.goto('/student/listening');
  await card(page, 'E2E Listening Paper').getByRole('button', { name: /start timed test|retake/i }).first().click();
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);
  await expect(page.getByText('What did the speaker say?')).toBeVisible();
  await expect(page.getByText('E2E transcript.')).toHaveCount(0); // no transcript while sitting
  expect(await page.content()).not.toContain('E2E transcript.');

  await page.locator('input[type="radio"]').nth(0).check(); // the wrong option
  await page.locator('#ielts-reading-test-submit-button').click();
  await page.getByRole('button', { name: /submit now/i }).click();
  const results = page.getByRole('dialog', { name: /test results/i });
  await expect(results).toContainText('0/1');
  await page.keyboard.press('Escape');
  await expect(page.getByText('E2E transcript.')).toBeVisible(); // review text after the sitting
});

test('the Writing practice list offers the paper, and the exam counts words as you type', async ({ page }) => {
  await page.goto('/student/writing');
  await expect(page.getByText('E2E Writing Paper').first()).toBeVisible();
  await page.locator('div', { hasText: 'E2E Writing Paper' }).getByRole('button', { name: /^start/i }).first().click();
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);
  await page.locator('#writing-essay').fill('one two three four five');
  await expect(page.locator('.ielts-writing-word-count').first()).toContainText('5');
  await expect(page.getByText('Describe the chart.')).toBeVisible();
});

test('the results page and dashboard show what was sat', async ({ page }) => {
  await page.goto('/student/results');
  await expect(page.getByText('E2E Reading Paper').first()).toBeVisible();
  await expect(page.getByText('E2E Listening Paper').first()).toBeVisible();
  await page.goto('/student');
  await expect(page.getByText(/dashboard|welcome|overview/i).first()).toBeVisible();
  await signOut(page);
});
