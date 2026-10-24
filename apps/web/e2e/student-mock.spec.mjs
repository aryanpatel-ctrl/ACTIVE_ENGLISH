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

test('a paper sat on a mock shows no result; the result arrives on the mock page once released', async ({ page }) => {
  const student = await prisma.user.findUniqueOrThrow({ where: { email: seed.email } });
  const mock = await prisma.mockTest.create({
    data: {
      title: 'E2E Mock',
      status: 'live',
      createdById: seed.facultyId,
      readingPaperId: seed.paperId,
      scheduledLaunchAt: new Date(Date.now() - 3_600_000),
      availableUntil: new Date(Date.now() + 3_600_000),
    },
  });
  const assignment = await prisma.mockTestAssignment.create({
    data: { mockTestId: mock.id, studentId: student.id, status: 'not_started' },
  });

  await page.goto('/login');
  await page.locator('#email').fill(seed.email);
  await page.locator('#password').fill(seed.password);
  await page.getByRole('button', { name: /sign in to dashboard/i }).click();
  await page.waitForURL(/\/student/);

  await page.goto(`/student/mocks/${assignment.id}`);
  await page.getByRole('button', { name: /start reading/i }).click();
  await page.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);

  await page.locator('input[type="radio"]').nth(1).check();
  await page.locator('#ielts-reading-test-submit-button').click();
  await page.getByRole('button', { name: /submit now/i }).click();

  // The student is told the paper is in, and nothing about the score.
  const notice = page.getByTestId('mock-submitted');
  await expect(notice).toBeVisible();
  await expect(page.getByRole('dialog', { name: /test results/i })).toHaveCount(0);
  await expect(notice).not.toContainText(/band score|1\/1/i);

  // A Reading-only mock is complete as soon as Reading is marked, so the result is released and
  // appears on the mock's own page.
  await page.goto(`/student/mocks/${assignment.id}`);
  await expect(page.getByText('Band 9.0').first()).toBeVisible();
  await expect(page.getByTestId('results-pending')).toHaveCount(0);

  const released = await prisma.mockTestAssignment.findUniqueOrThrow({ where: { id: assignment.id } });
  expect(released.resultsReleasedAt).not.toBeNull();
});
