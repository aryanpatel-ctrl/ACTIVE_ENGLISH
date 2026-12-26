import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { API_URL, forgetMail, seed, signIn, signInWith, signOut, waitForMail } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL ?? 'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public' } },
});

/**
 * Scenario 6, the reviewer's day: the queue and its filters, scoring an essay with the four
 * criteria, what the student is told, an already-scored essay being read-only, and one reviewer not
 * being able to score another's essay.
 */
test.afterAll(async () => {
  await prisma.$disconnect();
});

test.describe('faculty review', () => {
  test('the queue lists the waiting essay and filters by state', async ({ page }) => {
    await signIn(page, 'faculty');
    await page.goto('/faculty/reviews');
    await expect(page.getByRole('heading', { name: /writing review queue/i })).toBeVisible();
    await expect(page.locator('a[href*="/faculty/reviews/"]', { hasText: /.|/ }).first()).toBeVisible();

    await page.getByRole('button', { name: /pending marking/i }).click();
    await expect(page.locator(`a[href="/faculty/reviews/${seed.pendingSubmissionId}"]`)).toBeVisible();
    await expect(page.locator(`a[href="/faculty/reviews/${seed.scoredSubmissionId}"]`)).toHaveCount(0);

    await page.getByRole('button', { name: /reviewed & released/i }).click();
    await expect(page.locator(`a[href="/faculty/reviews/${seed.scoredSubmissionId}"]`)).toBeVisible();
    await expect(page.locator(`a[href="/faculty/reviews/${seed.pendingSubmissionId}"]`)).toHaveCount(0);
  });

  test('scoring an essay: the band follows the four criteria, the student is told, and the essay becomes read-only', async ({ page }) => {
    await forgetMail();
    await signIn(page, 'faculty');
    await page.goto(`/faculty/reviews/${seed.pendingSubmissionId}`);
    await expect(page.getByText('An essay about the chart.')).toBeVisible();

    // The four criteria are chosen with dropdowns; the band shown is their average, rounded the IELTS way
    // (6.0, 6.5, 7.0, 7.5 average 6.75, which rounds up to 7.0).
    const criteria = page.locator('select');
    await expect(criteria).toHaveCount(4);
    for (const [index, value] of ['6', '6.5', '7', '7.5'].entries()) await criteria.nth(index).selectOption(value);
    const release = page.getByRole('button', { name: /release official band/i });
    await expect(release).toContainText('7.0');
    await page.locator('#feedback').fill('Clear overview; develop the comparisons more.');
    await release.click();
    await expect(page.getByText(/graded & published \(band 7\.0\)/i)).toBeVisible();

    const submission = await prisma.writingSubmission.findUniqueOrThrow({ where: { id: seed.pendingSubmissionId }, include: { score: true } });
    expect(submission.status).toBe('reviewed');
    expect(Number(submission.score.bandScore)).toBe(7);
    expect([submission.score.taskAchievement, submission.score.coherenceCohesion, submission.score.lexicalResource, submission.score.grammarAccuracy].map(Number)).toEqual([6, 6.5, 7, 7.5]);
    expect(submission.score.feedbackText).toContain('develop the comparisons');

    // Not a mock, so the student is told straight away, in the app and by email.
    const notice = await prisma.notification.findFirstOrThrow({ where: { userId: seed.otherStudentId, type: 'writing_reviewed' } });
    expect(notice.message).toContain('Band 7.0');
    const [mail] = await waitForMail((m) => m.to.includes('e2e-student2@test.local') && /reviewed/.test(m.subject));
    expect(mail.subject).toContain('Band 7.0');

    // The essay is now read-only: reopening it shows the result and no way to score again.
    await page.goto(`/faculty/reviews/${seed.pendingSubmissionId}`);
    await expect(page.getByText(/graded & published \(band 7\.0\)/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /release official band/i })).toHaveCount(0);
    for (const select of await page.locator('select').all()) await expect(select).toBeDisabled();

    // The server refuses a second score too.
    const again = await page.evaluate(
      async ({ api, id }) => {
        const csrf = await (await fetch(`${api}/api/auth/csrf`, { credentials: 'include' })).json();
        const response = await fetch(`${api}/api/faculty/submissions/${id}/score`, {
          method: 'PUT', credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf.csrfToken },
          body: JSON.stringify({ taskAchievement: 9, coherenceCohesion: 9, lexicalResource: 9, grammarAccuracy: 9 }),
        });
        return response.status;
      },
      { api: API_URL, id: seed.pendingSubmissionId },
    );
    expect(again).toBe(400);
    expect(Number((await prisma.writingScore.findUniqueOrThrow({ where: { submissionId: seed.pendingSubmissionId } })).bandScore)).toBe(7);

    // The student sees the band on their results.
    await signOut(page);
    await signInWith(page, 'student', 'e2e-student2@test.local', seed.password);
    await page.goto('/student/results');
    await expect(page.getByText('7.0').first()).toBeVisible();
  });

  test('a scored essay is shown read-only with its band and feedback', async ({ page }) => {
    await signIn(page, 'faculty');
    await page.goto(`/faculty/reviews/${seed.scoredSubmissionId}`);
    await expect(page.getByText(/graded & published \(band 6\.5\)/i)).toBeVisible();
    await expect(page.locator('#feedback')).toHaveValue('Good.');
    await expect(page.locator('#feedback')).toBeDisabled();
  });

  test('one reviewer cannot score, or claim in-review work of, another reviewer\'s essay', async ({ page }) => {
    const attempt = await prisma.testAttempt.create({
      data: { studentId: seed.otherStudentId, paperId: seed.writingPaperId, durationSeconds: 3600, serverDeadline: new Date(), status: 'submitted', submittedAt: new Date() },
    });
    const theirs = await prisma.writingSubmission.create({
      data: { attemptId: attempt.id, studentId: seed.otherStudentId, taskType: 'task2', essayText: 'Their essay.', wordCount: 2, status: 'in_review', assignedFacultyId: seed.facultyId },
    });
    await signInWith(page, 'faculty', 'e2e-faculty2@test.local', 'E2e-Faculty-123!');
    const call = (method, path, body) =>
      page.evaluate(
        async ({ api, method, path, body }) => {
          const csrf = await (await fetch(`${api}/api/auth/csrf`, { credentials: 'include' })).json();
          const response = await fetch(`${api}${path}`, {
            method, credentials: 'include',
            headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf.csrfToken },
            body: body ? JSON.stringify(body) : undefined,
          });
          return response.status;
        },
        { api: API_URL, method, path, body },
      );
    expect(await call('PUT', `/api/faculty/submissions/${theirs.id}/score`, { taskAchievement: 9, coherenceCohesion: 9, lexicalResource: 9, grammarAccuracy: 9 })).toBe(403);
    expect(await call('POST', `/api/faculty/submissions/${theirs.id}/claim`)).toBe(403);
    const after = await prisma.writingSubmission.findUniqueOrThrow({ where: { id: theirs.id } });
    expect(after).toMatchObject({ status: 'in_review', assignedFacultyId: seed.facultyId });
  });

  test('the faculty dashboard loads, and the student-bands page lists completed mock sittings', async ({ page }) => {
    const student = await prisma.user.findUniqueOrThrow({ where: { email: 'e2e-student3@test.local' } });
    const mock = await prisma.mockTest.create({
      data: { title: 'E2E Bands Mock', status: 'completed', createdById: seed.adminId, readingPaperId: seed.paperId, audienceMode: 'selected' },
    });
    await prisma.mockTestAssignment.create({
      data: { mockTestId: mock.id, studentId: student.id, status: 'completed', readingBandScore: 6.5, overallBandScore: 6.5, resultsReleasedAt: new Date(), submittedAt: new Date() },
    });
    await signIn(page, 'faculty');
    await page.goto('/faculty');
    await expect(page.getByText(/dashboard|queue|pending/i).first()).toBeVisible();
    await page.goto('/faculty/results');
    await expect(page.getByRole('heading', { name: /student band progression/i })).toBeVisible();
    await expect(page.getByText('E2E Student Three').first()).toBeVisible();
    await expect(page.getByText('6.5').first()).toBeVisible();
  });
});
