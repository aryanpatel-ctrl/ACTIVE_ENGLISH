import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { forgetMail, seed, signIn, signOut, waitForMail, sentMail } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL ?? 'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public' } },
});

/**
 * Scenario 2, the rules around a mock: what the form refuses, what is frozen once a mock has
 * started, "Release now" and "Resend", and cancelling.
 */
test.afterAll(async () => {
  await prisma.$disconnect();
});

const hour = 3_600_000;

async function pickPaper(page, label, titleText) {
  const select = page.getByLabel(label, { exact: true });
  await select.selectOption(await select.locator('option', { hasText: titleText }).first().getAttribute('value'));
}

async function fillNewMock(page, title) {
  await page.goto('/admin/mocks/new');
  await page.getByPlaceholder(/September Cambridge Full Mock/i).fill(title);
  await pickPaper(page, 'Reading Paper', 'E2E Reading Paper');
  await pickPaper(page, 'Listening Paper', 'E2E Listening Paper');
  await pickPaper(page, 'Writing Paper (Part 1 + 2)', 'E2E Writing Paper');
}

test.describe('what the mock form refuses', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, 'admin');
  });

  test('a start time in the past', async ({ page }) => {
    await fillNewMock(page, 'E2E Past Start Mock');
    await page.locator('input[type="datetime-local"]').first().fill('2020-01-01T09:00');
    await page.getByRole('button', { name: /save mock draft/i }).click();
    await expect(page.getByText(/start time must be in the future/i)).toBeVisible();
    expect(await prisma.mockTest.count({ where: { title: 'E2E Past Start Mock' } })).toBe(0);
  });

  test('a closing time before the start time', async ({ page }) => {
    await fillNewMock(page, 'E2E Backwards Mock');
    const inputs = page.locator('input[type="datetime-local"]');
    await inputs.nth(0).fill('2090-01-02T09:00');
    await inputs.nth(1).fill('2090-01-01T09:00');
    await page.getByRole('button', { name: /save mock draft/i }).click();
    await expect(page.getByText(/end time must be after the scheduled start/i)).toBeVisible();
    expect(await prisma.mockTest.count({ where: { title: 'E2E Backwards Mock' } })).toBe(0);
  });

  test('a title that is too short', async ({ page }) => {
    await fillNewMock(page, 'ab');
    await page.getByRole('button', { name: /save mock draft/i }).click();
    await expect(page.getByText(/descriptive mock title/i)).toBeVisible();
    expect(await prisma.mockTest.count({ where: { title: 'ab' } })).toBe(0);
  });

  test('AI marking when no AI provider is configured (as on a fresh server)', async ({ page }) => {
    await fillNewMock(page, 'E2E AI Mock');
    await page.getByRole('radio', { name: /AI marks it/i }).check();
    await page.getByRole('button', { name: /save mock draft/i }).click();
    await expect(page.getByText(/AI marking needs an AI provider/i)).toBeVisible();
    expect(await prisma.mockTest.count({ where: { title: 'E2E AI Mock' } })).toBe(0);
  });

  test('a good draft is saved, with its writing marking and a closing time', async ({ page }) => {
    await fillNewMock(page, 'E2E Good Draft Mock');
    const inputs = page.locator('input[type="datetime-local"]');
    await inputs.nth(0).fill('2090-01-01T09:00');
    await inputs.nth(1).fill('2090-01-01T18:00');
    await page.getByRole('button', { name: /save mock draft/i }).click();
    await page.waitForURL(/\/admin\/mocks\/[0-9a-f-]{36}$/);
    const mock = await prisma.mockTest.findFirstOrThrow({ where: { title: 'E2E Good Draft Mock' } });
    expect(mock.status).toBe('draft');
    expect(mock.writingMarking).toBe('faculty');
    expect(mock.scheduledLaunchAt.getFullYear()).toBe(2090);
    // Launching a mock with a future start schedules it instead of opening it now.
    await page.getByRole('button', { name: /schedule \/ launch mock/i }).click();
    await expect(page.getByText(/mock scheduled/i)).toBeVisible();
    expect((await prisma.mockTest.findUniqueOrThrow({ where: { id: mock.id } })).status).toBe('scheduled');
  });
});

test('a mock that has started is frozen, except for its instructions and a later closing time', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto(`/admin/mocks/${seed.liveMockId}`);
  await expect(page.getByTestId('mock-frozen')).toBeVisible();
  await expect(page.getByPlaceholder(/September Cambridge Full Mock/i)).toBeDisabled();
  await expect(page.getByLabel('Reading Paper', { exact: true })).toBeDisabled();
  await expect(page.getByLabel('Listening Paper', { exact: true })).toBeDisabled();
  await expect(page.getByRole('radio', { name: /faculty mark it/i })).toBeDisabled();
  await expect(page.locator('input[type="datetime-local"]').first()).toBeDisabled(); // the start time
  await expect(page.locator('input[type="datetime-local"]').nth(1)).toBeEnabled(); // the closing time

  const before = await prisma.mockTest.findUniqueOrThrow({ where: { id: seed.liveMockId } });
  const later = new Date(before.availableUntil.getTime() + 6 * hour);
  const local = new Date(later.getTime() - later.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  await page.getByPlaceholder(/Permitted materials/i).fill('Bring your ID.');
  await page.locator('input[type="datetime-local"]').nth(1).fill(local);
  await page.getByRole('button', { name: /save mock draft/i }).click();
  await expect(page.getByText(/mock draft saved successfully/i)).toBeVisible();
  const after = await prisma.mockTest.findUniqueOrThrow({ where: { id: seed.liveMockId } });
  expect(after.instructions).toBe('Bring your ID.');
  expect(after.availableUntil.getTime()).toBeGreaterThan(before.availableUntil.getTime());
  expect(after.title).toBe(before.title);
  expect(after.readingPaperId).toBe(before.readingPaperId);
});

test('cancelling a live mock hides it from students and tells them', async ({ page }) => {
  const student = await prisma.user.findUniqueOrThrow({ where: { email: seed.email } });
  const mock = await prisma.mockTest.create({
    data: {
      title: 'E2E Cancel Me Mock', status: 'live', createdById: seed.adminId, readingPaperId: seed.paperId,
      audienceMode: 'selected', scheduledLaunchAt: new Date(Date.now() - hour), availableUntil: new Date(Date.now() + 24 * hour),
    },
  });
  const assignment = await prisma.mockTestAssignment.create({ data: { mockTestId: mock.id, studentId: student.id, status: 'not_started' } });

  // The student can see it now.
  await signIn(page, 'student');
  await page.goto('/student/mocks');
  await expect(page.getByText('E2E Cancel Me Mock').first()).toBeVisible();
  await signOut(page);

  await signIn(page, 'admin');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto(`/admin/mocks/${mock.id}`);
  await page.getByRole('button', { name: /cancel this mock/i }).click();
  await expect(page.getByText('Mock cancelled.')).toBeVisible();
  await expect(page.getByTestId('mock-cancelled')).toBeVisible();
  await expect(page.getByRole('button', { name: /cancel this mock/i })).toHaveCount(0);
  expect((await prisma.mockTest.findUniqueOrThrow({ where: { id: mock.id } })).status).toBe('cancelled');
  await signOut(page);

  // Gone for the student, who has been told.
  await signIn(page, 'student');
  await page.goto('/student/mocks');
  await expect(page.getByText('E2E Cancel Me Mock')).toHaveCount(0);
  await page.goto(`/student/mocks/${assignment.id}`);
  await expect(page.getByText('E2E Cancel Me Mock')).toHaveCount(0);
  expect(await prisma.notification.count({ where: { userId: student.id, title: 'Mock cancelled' } })).toBeGreaterThanOrEqual(1);
});

test('"Release now" gives a student what exists, and "Resend" mails it again', async ({ page }) => {
  await forgetMail();
  const student = await prisma.user.findUniqueOrThrow({ where: { email: 'e2e-student3@test.local' } });
  const mock = await prisma.mockTest.create({
    data: {
      title: 'E2E Release Now Mock', status: 'live', createdById: seed.adminId, readingPaperId: seed.paperId, writingPaperId: seed.writingPaperId,
      audienceMode: 'selected', scheduledLaunchAt: new Date(Date.now() - hour), availableUntil: new Date(Date.now() + 24 * hour),
    },
  });
  const assignment = await prisma.mockTestAssignment.create({
    data: { mockTestId: mock.id, studentId: student.id, status: 'in_progress', readingBandScore: 7 },
  });
  await prisma.testAttempt.create({
    data: {
      studentId: student.id, paperId: seed.paperId, mockTestId: mock.id, durationSeconds: 3600, serverDeadline: new Date(Date.now() + hour),
      status: 'submitted', submittedAt: new Date(), rawScore: 1, maxScore: 1, bandScore: 7,
    },
  });

  await signIn(page, 'admin');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.goto(`/admin/mocks/${mock.id}/results`);
  const row = page.locator('tbody tr', { hasText: 'E2E Student Three' });
  await expect(row.getByTestId('release-cell')).toContainText('Waiting for marking');
  await expect(page.getByTestId('release-counts')).toContainText('0 released');

  await page.getByRole('button', { name: /release now to everyone waiting/i }).click();
  await expect(page.getByText(/released to 1 student/i)).toBeVisible();
  await expect(row.getByTestId('release-cell')).toContainText('Released');

  const [first] = await waitForMail((m) => m.to.includes(student.email) && /is ready/.test(m.subject));
  expect(first.text).toContain('Reading: 7.0');
  expect(first.text).toContain('Writing: not given');
  expect(first.text).toContain('Overall: not given');
  expect(await prisma.auditLog.count({ where: { action: 'mock_test.release_forced', target: assignment.id } })).toBe(1);

  await row.getByRole('button', { name: /resend email/i }).click();
  await expect(page.getByText(/result email sent again/i)).toBeVisible();
  await waitForMail((m) => m.to.includes(student.email) && /is ready/.test(m.subject), { count: 2 });
  expect((await sentMail()).filter((m) => m.to.includes(student.email) && /is ready/.test(m.subject))).toHaveLength(2);
});
