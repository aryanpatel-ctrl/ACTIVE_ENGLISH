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

test.afterAll(async () => {
  await prisma.$disconnect();
});

// Product rule (owner decision 2026-10-22): leaving or refreshing the exam ends
// that sitting, and the student starts a new one.
test('refreshing the exam ends the sitting and the student can start a new one', async ({ page }) => {
  await page.goto('/login');
  await page.locator('#email').fill(seed.email);
  await page.locator('#password').fill(seed.password);
  await page.getByRole('button', { name: /sign in to dashboard/i }).click();
  await page.waitForURL(/\/student/);

  await page.goto(`/student/practice/${seed.paperId}`);
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);
  const firstId = page.url().match(/attempts\/([0-9a-f-]{36})/)[1];
  await expect(page.getByText('Which option is correct?')).toBeVisible();

  // Refresh in the middle of the sitting (the browser asks "leave site?"; the student says yes).
  page.once('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await expect(page.getByText('This sitting has ended')).toBeVisible();
  // No answers are shown for the abandoned sitting.
  expect(await page.content()).not.toContain('correct_answer');

  await expect
    .poll(async () => (await prisma.testAttempt.findUniqueOrThrow({ where: { id: firstId } })).status)
    .toBe('expired');

  // Start again: a different attempt, fully usable.
  await page.getByRole('button', { name: /start a new sitting/i }).click();
  await page.waitForURL((u) => /\/student\/attempts\/[0-9a-f-]{36}/.test(u.pathname) && !u.pathname.includes(firstId));
  const secondId = page.url().match(/attempts\/([0-9a-f-]{36})/)[1];
  expect(secondId).not.toBe(firstId);
  await expect(page.getByText('Which option is correct?')).toBeVisible();
  const second = await prisma.testAttempt.findUniqueOrThrow({ where: { id: secondId } });
  expect(second.status).toBe('in_progress');
});
