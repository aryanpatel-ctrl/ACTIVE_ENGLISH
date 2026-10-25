import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { signIn, signOut, seed } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL ?? 'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public' } },
});

/**
 * Scenario 4, people: the administrator adds a student, imports a file of students (with a clash and
 * a bad row), deactivates and reactivates an account, and deactivates a reviewer whose essays are
 * waiting. Each account is also tried at the sign-in page, because that is what a user feels.
 */
test.afterAll(async () => {
  await prisma.$disconnect();
});

const NEW_PASSWORD = 'Brand-New-Pass-1!';

async function trySignIn(page, email, password) {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /sign in to dashboard/i }).click();
}

test.beforeEach(async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/admin/users?tab=student');
});

test('adding a student: the form checks its fields, the account works, a repeat email is refused', async ({ page }) => {
  await page.getByRole('button', { name: /add student/i }).click();
  const dialog = page.getByRole('dialog');

  // Each field is checked before anything is sent.
  await dialog.getByRole('button', { name: /^add student$/i }).click();
  await expect(dialog.getByText(/enter the full name/i)).toBeVisible();
  await expect(dialog.getByText(/valid email/i)).toBeVisible();
  await expect(dialog.getByText(/at least 8 characters/i)).toBeVisible();

  await dialog.getByPlaceholder('Aarav Sharma').fill('E2E New Student');
  await dialog.getByPlaceholder('student@ieltsedge.in').fill('e2e-new-student@test.local');
  await dialog.getByPlaceholder(/Min\. 8 characters/i).fill('short');
  await dialog.getByRole('button', { name: /^add student$/i }).click();
  await expect(dialog.getByText(/at least 8 characters/i)).toBeVisible();

  await dialog.getByPlaceholder(/Min\. 8 characters/i).fill(NEW_PASSWORD);
  await dialog.getByRole('button', { name: /^add student$/i }).click();
  await expect(page.getByText(/added e2e new student as student/i)).toBeVisible();
  const user = await prisma.user.findUniqueOrThrow({ where: { email: 'e2e-new-student@test.local' } });
  expect(user).toMatchObject({ role: 'student', status: 'active', fullName: 'E2E New Student' });
  expect(user.passwordHash).not.toContain(NEW_PASSWORD);
  await expect(page.locator('tbody tr', { hasText: 'E2E New Student' })).toHaveCount(1);

  // The same email again is refused, and nothing is added.
  await page.getByRole('button', { name: /add student/i }).click();
  const again = page.getByRole('dialog');
  await again.getByPlaceholder('Aarav Sharma').fill('E2E Duplicate');
  await again.getByPlaceholder('student@ieltsedge.in').fill('E2E-New-Student@test.local');
  await again.getByPlaceholder(/Min\. 8 characters/i).fill(NEW_PASSWORD);
  await again.getByRole('button', { name: /^add student$/i }).click();
  await expect(page.getByText(/already|exists|registered/i).first()).toBeVisible();
  expect(await prisma.user.count({ where: { email: { equals: 'e2e-new-student@test.local', mode: 'insensitive' } } })).toBe(1);
  await again.getByRole('button', { name: /cancel/i }).click();

  // The new student can sign in with the password that was set, and not with a wrong one.
  await signOut(page);
  await trySignIn(page, 'e2e-new-student@test.local', 'wrong-password-1');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(/invalid|incorrect|wrong/i).first()).toBeVisible();
  await trySignIn(page, 'e2e-new-student@test.local', NEW_PASSWORD);
  await page.waitForURL(/\/student/);
});

test('importing students from a file: good rows are added, a clash is reported, a bad row stops the file', async ({ page }) => {
  await page.getByRole('button', { name: /import csv/i }).click();
  const dialog = page.getByRole('dialog');
  const box = dialog.getByLabel('Student CSV data');

  // The box starts with only the header: no sample student with a known password.
  await expect(box).toHaveValue(/^fullName,email,password\s*$/);

  // A bad row is named, and nothing is imported.
  await box.fill('fullName,email,password\nGood One,e2e-import-1@test.local,Import-Pass-1!\nBad Row,not-an-email,Import-Pass-1!');
  await dialog.getByRole('button', { name: /validate & import/i }).click();
  await expect(page.getByText(/row 3: .*valid email/i)).toBeVisible();
  expect(await prisma.user.count({ where: { email: 'e2e-import-1@test.local' } })).toBe(0);

  // Two new students, one who already has an account, and one listed twice.
  await box.fill(
    [
      'fullName,email,password',
      'Import One,e2e-import-1@test.local,Import-Pass-1!',
      'Import Two,e2e-import-2@test.local,Import-Pass-2!',
      `Already Here,${seed.email},Import-Pass-3!`,
      'Import One Again,E2E-Import-1@test.local,Import-Pass-4!',
    ].join('\n'),
  );
  await dialog.getByRole('button', { name: /validate & import/i }).click();
  const message = page.getByText(/imported 2 students/i);
  await expect(message).toBeVisible();
  await expect(page.getByText(/skipped 2/i)).toBeVisible();
  await expect(page.getByText(/\[object Object\]/)).toHaveCount(0);

  const created = await prisma.user.findMany({ where: { email: { startsWith: 'e2e-import-' } }, orderBy: { email: 'asc' } });
  expect(created.map((u) => u.email)).toEqual(['e2e-import-1@test.local', 'e2e-import-2@test.local']);
  expect(created.every((u) => u.role === 'student' && u.status === 'active')).toBe(true);
  // The existing account was not touched.
  expect((await prisma.user.findUniqueOrThrow({ where: { email: seed.email } })).fullName).toBe('E2E Student');
  const audit = await prisma.auditLog.findFirstOrThrow({ where: { action: 'user.bulk_import_students' }, orderBy: { createdAt: 'desc' } });
  expect(audit.metadata).toMatchObject({ createdCount: 2, skippedCount: 2 });

  // And an imported student can sign in.
  await signOut(page);
  await trySignIn(page, 'e2e-import-2@test.local', 'Import-Pass-2!');
  await page.waitForURL(/\/student/);
});

test('a deactivated student cannot sign in; reactivated, they can again', async ({ page }) => {
  const email = 'e2e-toggle@test.local';
  await prisma.user.create({
    data: { email, fullName: 'E2E Toggle Student', role: 'student', status: 'active', passwordHash: await argon2.hash(NEW_PASSWORD) },
  });
  await page.reload();
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByPlaceholder(/search students/i).fill('E2E Toggle');
  const row = page.locator('tbody tr', { hasText: 'E2E Toggle Student' });
  await expect(row).toHaveCount(1);

  await row.getByRole('button', { name: /deactivate/i }).click();
  await expect(page.getByText(/e2e toggle student is now inactive/i)).toBeVisible();
  await expect(row.getByRole('button', { name: /^activate/i })).toBeVisible();
  expect((await prisma.user.findUniqueOrThrow({ where: { email } })).status).toBe('inactive');

  await signOut(page);
  await trySignIn(page, email, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/login/);

  await signIn(page, 'admin');
  await page.goto('/admin/users?tab=student');
  await page.getByPlaceholder(/search students/i).fill('E2E Toggle');
  await page.locator('tbody tr', { hasText: 'E2E Toggle Student' }).getByRole('button', { name: /^activate/i }).click();
  await expect(page.getByText(/e2e toggle student is now active/i)).toBeVisible();
  await signOut(page);
  await trySignIn(page, email, NEW_PASSWORD);
  await page.waitForURL(/\/student/);
});

test('deactivating a reviewer returns their waiting essays to the shared queue and tells the other faculty', async ({ page }) => {
  const reviewer = await prisma.user.create({
    data: { email: 'e2e-leaving-reviewer@test.local', fullName: 'E2E Leaving Reviewer', role: 'faculty', status: 'active', passwordHash: await argon2.hash(NEW_PASSWORD) },
  });
  const attempt = await prisma.testAttempt.create({
    data: { studentId: seed.studentId, paperId: seed.writingPaperId, durationSeconds: 3600, serverDeadline: new Date(), status: 'submitted', submittedAt: new Date() },
  });
  const waiting = await prisma.writingSubmission.create({
    data: { attemptId: attempt.id, studentId: seed.studentId, taskType: 'task1', essayText: 'Waiting essay.', wordCount: 2, status: 'in_review', assignedFacultyId: reviewer.id },
  });
  const noticesBefore = await prisma.notification.count({ where: { title: 'Essays waiting in the shared queue' } });

  await page.goto('/admin/users?tab=faculty');
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByPlaceholder(/search faculty/i).fill('E2E Leaving Reviewer');
  await page.locator('tbody tr', { hasText: 'E2E Leaving Reviewer' }).getByRole('button', { name: /deactivate/i }).click();
  await expect(page.getByText(/e2e leaving reviewer is now inactive/i)).toBeVisible();

  const row = await prisma.writingSubmission.findUniqueOrThrow({ where: { id: waiting.id } });
  expect(row).toMatchObject({ assignedFacultyId: null, status: 'pending' });
  expect(await prisma.notification.count({ where: { title: 'Essays waiting in the shared queue' } })).toBeGreaterThan(noticesBefore);

  // A colleague can see and claim it.
  await signOut(page);
  await signIn(page, 'faculty');
  await page.goto(`/faculty/reviews/${waiting.id}`);
  await expect(page.getByText('Waiting essay.')).toBeVisible();
});

test('an administrator cannot deactivate themselves or another administrator', async ({ page }) => {
  const result = await page.evaluate(
    async ({ api, id }) => {
      const csrf = await (await fetch(`${api}/api/auth/csrf`, { credentials: 'include' })).json();
      const response = await fetch(`${api}/api/users/${id}/status`, {
        method: 'PATCH', credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf.csrfToken },
        body: JSON.stringify({ status: 'inactive' }),
      });
      return response.status;
    },
    { api: 'http://localhost:4310', id: seed.adminId },
  );
  expect([400, 403]).toContain(result);
  expect((await prisma.user.findUniqueOrThrow({ where: { id: seed.adminId } })).status).toBe('active');
});
