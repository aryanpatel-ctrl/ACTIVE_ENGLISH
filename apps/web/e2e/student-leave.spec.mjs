import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');

const seed = JSON.parse(readFileSync(new URL('./.seed.json', import.meta.url), 'utf8'));
const url = process.env.TEST_DATABASE_URL ?? 'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public';
const prisma = new PrismaClient({ datasources: { db: { url } } });
test.afterAll(async () => { await prisma.$disconnect(); });

async function openExam(page) {
  await page.goto('/login');
  await page.locator('#email').fill(seed.email);
  await page.locator('#password').fill(seed.password);
  await page.getByRole('button', { name: /sign in to dashboard/i }).click();
  await page.waitForURL(/\/student/);
  await page.goto(`/student/practice/${seed.paperId}`);
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);
  await expect(page.getByText('Which option is correct?')).toBeVisible();
  return page.url().match(/attempts\/([0-9a-f-]{36})/)[1];
}

// docs/IMPROVEMENT_PLAN.md 2.3: leaving by mistake asks first; leaving for real ends the sitting and wipes the device copy.
test('Back asks first; staying keeps the sitting, leaving ends it and clears the answers on the device', async ({ page }) => {
  const attemptId = await openExam(page);
  const examUrl = page.url();
  await page.locator('input[type="radio"]').nth(1).check();

  // Back button: a box asks, nothing has happened yet.
  await page.goBack();
  const box = page.getByTestId('leave-confirm');
  await expect(box).toBeVisible();
  await expect(box).toContainText(/leave this exam/i);
  expect(page.url()).toBe(examUrl);

  // Stay: the exam carries on, the answer is still there, the sitting is still open.
  await box.getByRole('button', { name: /stay in the exam/i }).click();
  await expect(box).toHaveCount(0);
  expect((await prisma.testAttempt.findUniqueOrThrow({ where: { id: attemptId } })).status).toBe('in_progress');

  // F5 asks the same question instead of reloading.
  await page.keyboard.press('F5');
  await expect(box).toBeVisible();
  expect(page.url()).toBe(examUrl);

  // Leave: back to the dashboard, the sitting is over and nothing is left on the device.
  await box.getByRole('button', { name: /leave and end my sitting/i }).click();
  await page.waitForURL(/\/student$/);
  await expect
    .poll(async () => (await prisma.testAttempt.findUniqueOrThrow({ where: { id: attemptId } })).status)
    .toBe('expired');
  expect(await page.evaluate((id) => localStorage.getItem(`ielts_exam_journal:${id}`), attemptId)).toBeNull();
});

test('a finished sitting leaves nothing on the device', async ({ page }) => {
  const attemptId = await openExam(page);
  await page.locator('input[type="radio"]').nth(1).check();
  await page.locator('#ielts-reading-test-submit-button').click();
  await page.getByRole('button', { name: /submit now/i }).click();
  await expect(page.getByRole('dialog', { name: /test results/i })).toBeVisible();
  expect(await page.evaluate((id) => localStorage.getItem(`ielts_exam_journal:${id}`), attemptId)).toBeNull();
});
