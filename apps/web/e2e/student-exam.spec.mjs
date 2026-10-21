import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const seed = JSON.parse(readFileSync(new URL('./.seed.json', import.meta.url), 'utf8'));

test('student signs in, sits a reading paper, submits and sees a band', async ({ page }) => {
  // Sign in through the real form.
  await page.goto('/login');
  await page.locator('#email').fill(seed.email);
  await page.locator('#password').fill(seed.password);
  await page.getByRole('button', { name: /sign in to dashboard/i }).click();
  await page.waitForURL(/\/student/);

  // Opening the paper starts a timed attempt and redirects into the exam.
  await page.goto(`/student/practice/${seed.paperId}`);
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);

  // The question renders, with no answer key shown to the student.
  await expect(page.getByText('E2E passage body text.')).toBeVisible();
  await expect(page.getByText('Which option is correct?')).toBeVisible();
  const html = await page.content();
  expect(html).not.toContain('correct_answer');

  // Answer the second option (the correct one) and submit.
  await page.locator('input[type="radio"]').nth(1).check();
  await page.locator('#ielts-reading-test-submit-button').click();
  await page.getByRole('button', { name: /submit now/i }).click();

  // Results appear with a band and a 1/1 raw score.
  const results = page.getByRole('dialog', { name: /test results/i });
  await expect(results).toBeVisible();
  await expect(results).toContainText('Band Score');
  await expect(results).toContainText('1/1');
});
