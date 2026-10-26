import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { API_URL, forgetMail, runOutTheClock, seed, signIn, signInWith, signOut, stubAudio, waitForMail, sentMail } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL ?? 'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public' } },
});

/**
 * Scenario 1, the mock journey. An administrator sets up a mock, three students are assigned, one
 * student sits all three papers and sees nothing about the result, a reviewer scores the Writing,
 * and only then is the result released: one email, and the bands on the mock page.
 */
const TITLE = 'E2E Journey Mock';
const ESSAY1 = 'The chart shows a clear rise in sales over the five years, led by the online channel.';
const ESSAY2 = 'Both views have merit, but on balance cities should invest in public transport first.';

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function pickPaper(page, label, titleText) {
  const select = page.getByLabel(label, { exact: true });
  const option = select.locator('option', { hasText: titleText }).first();
  await select.selectOption(await option.getAttribute('value'));
}

async function studentApi(page, path) {
  return page.evaluate(async ({ api, path }) => (await fetch(`${api}${path}`, { credentials: 'include' })).json(), { api: API_URL, path });
}

test('admin sets up a mock, a student sits it, a reviewer scores Writing, and the result is released once', async ({ page }) => {
  test.setTimeout(6 * 60_000);
  await stubAudio(page);
  await forgetMail();

  // ── 1. The administrator creates and launches the mock ────────────────────────────────────
  await test.step('admin creates the mock', async () => {
    await signIn(page, 'admin');
    await page.goto('/admin/mocks/new');
    await page.getByPlaceholder(/September Cambridge Full Mock/i).fill(TITLE);
    await pickPaper(page, 'Reading Paper', 'E2E Reading Paper');
    await pickPaper(page, 'Listening Paper', 'E2E Listening Paper');
    await pickPaper(page, 'Writing Paper (Part 1 + 2)', 'E2E Writing Paper');
    await expect(page.getByText('Writing marking')).toBeVisible();
    await page.getByRole('button', { name: /save mock draft/i }).click();
    await page.waitForURL(/\/admin\/mocks\/[0-9a-f-]{36}$/);
  });

  const mockId = page.url().match(/mocks\/([0-9a-f-]{36})/)[1];

  await test.step('the draft is saved with every student assigned, and is not launched yet', async () => {
    const mock = await prisma.mockTest.findUniqueOrThrow({ where: { id: mockId }, include: { assignments: true } });
    expect(mock.status).toBe('draft');
    expect(mock.writingMarking).toBe('faculty');
    expect(mock.assignments.length).toBeGreaterThanOrEqual(3);
  });

  await test.step('admin launches it', async () => {
    const launch = page.getByRole('button', { name: /schedule \/ launch mock/i });
    await expect(launch).toBeEnabled();
    await launch.click();
    await expect(page.getByText(/mock launched/i)).toBeVisible();
    await expect.poll(async () => (await prisma.mockTest.findUniqueOrThrow({ where: { id: mockId } })).status).toBe('live');
    // The students are told by email that the mock is available.
    const announced = await waitForMail((m) => m.to.includes(seed.email) && m.subject.includes(TITLE));
    expect(announced.length).toBeGreaterThanOrEqual(1);
  });

  await signOut(page);

  // ── 2. A student sits all three papers and is shown nothing about the result ─────────────
  const assignment = await prisma.mockTestAssignment.findFirstOrThrow({ where: { mockTestId: mockId, studentId: seed.studentId } });
  const noResultAnywhere = async (where, on = page) => {
    await expect(on.getByText(/\bBand \d/), `${where}: no band is shown`).toHaveCount(0);
    await expect(on.locator('body'), `${where}: no raw score is shown`).not.toContainText(/\b\d+\s*\/\s*\d+\s*(correct|marks)/i);
  };

  await test.step('the student opens the mock: the papers are in order and only Listening can be started', async () => {
    await signIn(page, 'student');
    await page.goto('/student/mocks');
    await expect(page.getByText(TITLE).first()).toBeVisible();
    await page.goto(`/student/mocks/${assignment.id}`);
    await expect(page.getByTestId('mock-sections')).toBeVisible();
    const sectionIds = await page.locator('[data-testid^="mock-section-"]:not([data-testid$="-status"])').evaluateAll((els) => els.map((el) => el.dataset.testid));
    expect(sectionIds.slice(0, 3)).toEqual(['mock-section-listening', 'mock-section-reading', 'mock-section-writing']);
    await expect(page.getByRole('button', { name: /start ielts on computer listening/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /start ielts on computer reading/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /start ielts on computer writing/i })).toHaveCount(0);
    await noResultAnywhere('before sitting');
  });

  // Each paper is sat in a tab of its own, with its own clock: moving a clock past the end of one
  // paper would make the next one look over before it began.
  const sit = async (startLabel, answer) => {
    const exam = await page.context().newPage();
    try {
      await exam.clock.install();
      await stubAudio(exam);
      await exam.goto(`/student/mocks/${assignment.id}`);
      await exam.getByRole('button', { name: startLabel }).click();
      await exam.waitForURL(/\/student\/attempts\/[0-9a-f-]{36}/);
      await answer(exam);
      // A mock paper has no Submit button and no way out: it ends with its timer.
      await expect(exam.locator('#ielts-reading-test-submit-button')).toHaveCount(0);
      await runOutTheClock(exam);
      // Time up: straight back to the mock page, told nothing about how it went.
      await exam.waitForURL(`**/student/mocks/${assignment.id}`, { timeout: 90_000 });
      await noResultAnywhere('after the timer ended', exam);
      await expect(exam.getByRole('dialog', { name: /test results/i })).toHaveCount(0);
      expect(await exam.content()).not.toContain('correct_answer');
    } finally {
      await exam.close();
    }
  };

  await test.step('Listening', async () => {
    await sit(/start ielts on computer listening/i, async (exam) => {
      await expect(exam.getByText('What did the speaker say?')).toBeVisible();
      await exam.locator('input[type="radio"]').nth(1).check();
    });
  });

  await test.step('Reading', async () => {
    await sit(/start ielts on computer reading/i, async (exam) => {
      await expect(exam.getByText('Which option is correct?')).toBeVisible();
      await exam.locator('input[type="radio"]').nth(1).check();
    });
  });

  await test.step('after two papers the mock page says results are pending and the server sends no band', async () => {
    await page.goto(`/student/mocks/${assignment.id}`);
    await expect(page.getByTestId('results-pending')).toBeVisible();
    await expect(page.locator('[data-testid$="-status"]', { hasText: /^Completed$/ })).toHaveCount(2);
    await noResultAnywhere('mock page');
    const data = await studentApi(page, `/api/student/assignments/${assignment.id}`);
    expect(data).toMatchObject({ resultsReleased: false, readingBandScore: null, listeningBandScore: null, writingBandScore: null, overallBandScore: null });
    const progress = JSON.stringify(await studentApi(page, '/api/student/progress'));
    expect(progress).not.toMatch(/"(reading|listening|overall)BandScore":\s*[1-9]/);
    expect(await sentMail().then((mail) => mail.filter((m) => m.to.includes(seed.email) && /is ready/.test(m.subject)))).toHaveLength(0);
  });

  await test.step('Writing', async () => {
    await sit(/start ielts on computer writing/i, async (exam) => {
      const essay = exam.locator('#writing-essay');
      await essay.fill(ESSAY1);
      await exam.locator('.ielts-reading-palette-section[data-part-number="2"]').click();
      await essay.fill(ESSAY2);
    });
  });

  await test.step('all three papers are in, yet the student still sees no result and no email has gone out', async () => {
    await page.goto(`/student/mocks/${assignment.id}`);
    await expect(page.getByTestId('results-pending')).toBeVisible();
    await expect(page.locator('[data-testid$="-status"]', { hasText: /^Completed$/ })).toHaveCount(3);
    await noResultAnywhere('mock page');
    const data = await studentApi(page, `/api/student/assignments/${assignment.id}`);
    expect(data.resultsReleased).toBe(false);
    const row = await prisma.mockTestAssignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(row.resultsReleasedAt).toBeNull();
    // The marks exist (Reading and Listening are marked at once); the student just does not get them.
    expect(Number(row.readingBandScore)).toBe(9);
    expect(Number(row.listeningBandScore)).toBe(9);
    expect((await sentMail()).filter((m) => m.to.includes(seed.email) && /is ready/.test(m.subject))).toHaveLength(0);
  });

  await signOut(page);

  // ── 3. The assigned reviewer scores both Writing tasks ───────────────────────────────────
  const submissions = await prisma.writingSubmission.findMany({
    where: { studentId: seed.studentId, attempt: { mockTestId: mockId } },
    orderBy: { taskType: 'asc' },
  });
  expect(submissions.map((s) => s.taskType)).toEqual(['task1', 'task2']);
  const reviewer = await prisma.user.findUniqueOrThrow({ where: { id: submissions[0].assignedFacultyId } });

  await test.step('the reviewer scores both tasks 7.0', async () => {
    await signInWith(page, 'faculty', reviewer.email, seed.facultyPassword);
    for (const submission of submissions) {
      await page.goto(`/faculty/reviews/${submission.id}`);
      const criteria = page.locator('select');
      await expect(criteria).toHaveCount(4);
      for (let i = 0; i < 4; i += 1) await criteria.nth(i).selectOption('7');
      await page.getByRole('button', { name: /release official band 7\.0/i }).click();
      await expect(page.getByText(/graded & published \(band 7\.0\)/i)).toBeVisible();
    }
  });

  // ── 4. Now, and only now, the result is released ─────────────────────────────────────────
  await test.step('one email with every band goes to the student', async () => {
    const [mail] = await waitForMail((m) => m.to.includes(seed.email) && /is ready/.test(m.subject));
    expect(mail.subject).toContain(TITLE);
    expect(mail.text).toContain('Reading: 9.0');
    expect(mail.text).toContain('Listening: 9.0');
    expect(mail.text).toContain('Writing: 7.0');
    expect(mail.text).toContain('Overall: 8.5');
    expect(mail.text).not.toMatch(/AI-assessed/);
    expect(mail.text).toContain(`/student/mocks/${assignment.id}`);
    // No per-part "Writing reviewed" mail for a mock, and no second result mail.
    const after = await sentMail();
    expect(after.filter((m) => m.to.includes(seed.email) && /is ready/.test(m.subject))).toHaveLength(1);
    expect(after.filter((m) => m.to.includes(seed.email) && /Writing Part \d reviewed/.test(m.subject))).toHaveLength(0);
    const row = await prisma.mockTestAssignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(row.resultsReleasedAt).not.toBeNull();
    expect(row.writingBandSource).toBe('faculty');
    expect(await prisma.notification.count({ where: { userId: seed.studentId, type: 'mock_result_released' } })).toBe(1);
  });

  await signOut(page);

  await test.step('the student now sees every band on the mock page', async () => {
    await signIn(page, 'student');
    await page.goto(`/student/mocks/${assignment.id}`);
    await expect(page.getByTestId('results-pending')).toHaveCount(0);
    await expect(page.getByText('9.0').first()).toBeVisible();
    await expect(page.getByText('7.0').first()).toBeVisible();
    await expect(page.getByText('8.5').first()).toBeVisible();
    const data = await studentApi(page, `/api/student/assignments/${assignment.id}`);
    expect(data).toMatchObject({ resultsReleased: true, readingBandScore: 9, listeningBandScore: 9, writingBandScore: 7, overallBandScore: 8.5 });
    // Even released, an attempt of a mock never shows its answer key.
    const attempt = await prisma.testAttempt.findFirstOrThrow({ where: { mockTestId: mockId, studentId: seed.studentId, paperId: seed.paperId } });
    const view = await studentApi(page, `/api/attempts/${attempt.id}`);
    expect(JSON.stringify(view)).not.toContain('correct_answer');
  });

  await signOut(page);

  await test.step('the administrator sees the result as released, and the others as not sat', async () => {
    await signIn(page, 'admin');
    await page.goto(`/admin/mocks/${mockId}/results`);
    const rows = page.locator('tbody tr');
    await expect(rows.filter({ hasText: 'E2E Student' }).first()).toBeVisible();
    await expect(page.getByTestId('release-cell').filter({ hasText: 'Released' })).toHaveCount(1);
    // Every other assigned student has not sat it (how many there are depends on who else was added).
    const assigned = await prisma.mockTestAssignment.count({ where: { mockTestId: mockId } });
    await expect(page.getByTestId('release-cell').filter({ hasText: 'Not sat' })).toHaveCount(assigned - 1);
    await expect(page.getByTestId('release-counts')).toContainText('1 released');
  });
});
