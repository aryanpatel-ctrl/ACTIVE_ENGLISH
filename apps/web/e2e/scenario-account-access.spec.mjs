import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';
import { API_URL, forgetMail, seed, signIn, signOut, waitForMail } from './helpers.mjs';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const argon2 = require('argon2');
const prisma = new PrismaClient({
  datasources: { db: { url: process.env.TEST_DATABASE_URL ?? 'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public' } },
});

/**
 * Scenarios 7 and 8, accounts and access: signing in and out for each role, forgotten passwords,
 * the profile page, and who is allowed to open what (pages and server calls).
 */
test.afterAll(async () => {
  await prisma.$disconnect();
});

const PASSWORD = 'Start-Pass-1!';

async function makeUser(email, role = 'student', fullName = 'E2E Account User') {
  return prisma.user.create({ data: { email, fullName, role, status: 'active', passwordHash: await argon2.hash(PASSWORD) } });
}

async function trySignIn(page, email, password) {
  await page.goto('/login');
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: /sign in to dashboard/i }).click();
}

/** A call to our own server from the signed-in page, the way the app makes it. */
async function api(page, method, path, body) {
  return page.evaluate(
    async ({ api, method, path, body }) => {
      const token = await (await fetch(`${api}/api/auth/csrf`, { credentials: 'include' })).json();
      const response = await fetch(`${api}${path}`, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': token.csrfToken },
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: response.status };
    },
    { api: API_URL, method, path, body },
  );
}

test.describe('signing in and out', () => {
  for (const [role, home] of [['admin', /\/admin$/], ['faculty', /\/faculty$/], ['student', /\/student$/]]) {
    test(`a ${role} lands on their own portal and can sign out`, async ({ page }) => {
      await signIn(page, role);
      await expect(page).toHaveURL(home);
      await signOut(page);
      // Signed out: the portal is not available any more.
      await page.goto(`/${role}`);
      await expect(page).toHaveURL(/\/login/);
    });
  }

  test('a wrong password or an unknown email is refused with the same message and no session', async ({ page }) => {
    await trySignIn(page, seed.email, 'definitely-wrong-1');
    await expect(page.getByText(/invalid|incorrect|wrong/i).first()).toBeVisible();
    await expect(page).toHaveURL(/\/login/);
    const known = await page.getByText(/invalid|incorrect|wrong/i).first().innerText();
    await trySignIn(page, 'nobody-here@test.local', 'definitely-wrong-1');
    await expect(page.getByText(known).first()).toBeVisible();
    await page.goto('/student');
    await expect(page).toHaveURL(/\/login/);
  });

  test('a signed-out visitor is sent to the sign-in page from every portal address', async ({ page }) => {
    for (const path of ['/student', '/student/mocks', '/faculty', '/faculty/reviews', '/admin', '/admin/users', '/admin/mocks/new']) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/login/);
    }
  });
});

test.describe('forgotten password', () => {
  test('the link in the email sets a new password once, and nothing is given away about unknown addresses', async ({ page }) => {
    await makeUser('e2e-forgot@test.local');
    await forgetMail();

    await page.goto('/forgot-password');
    await page.locator('#email').fill('nobody-at-all@test.local');
    await page.getByRole('button', { name: /send password reset link/i }).click();
    await expect(page.getByText(/if that account exists/i)).toBeVisible();

    await page.goto('/forgot-password');
    await page.locator('#email').fill('e2e-forgot@test.local');
    await page.getByRole('button', { name: /send password reset link/i }).click();
    await expect(page.getByText(/if that account exists/i)).toBeVisible(); // the same words as for an unknown address

    const [mail] = await waitForMail((m) => m.to.includes('e2e-forgot@test.local'));
    expect((await (await fetch('http://127.0.0.1:2526/messages')).json()).filter((m) => m.to.includes('nobody-at-all@test.local'))).toHaveLength(0);
    const link = /(https?:\/\/\S+\/reset-password\?token=\S+)/.exec(mail.text)?.[1];
    expect(link).toBeTruthy();

    await page.goto(link);
    await page.locator('#password').fill('Brand-New-Pass-9!');
    await page.getByRole('button', { name: /(reset|update|set).*password|save/i }).click();
    await expect(page.getByText(/password updated/i)).toBeVisible();

    await trySignIn(page, 'e2e-forgot@test.local', PASSWORD);
    await expect(page).toHaveURL(/\/login/);
    await trySignIn(page, 'e2e-forgot@test.local', 'Brand-New-Pass-9!');
    await page.waitForURL(/\/student/);
    await signOut(page);

    // The same link cannot be used a second time.
    await page.goto(link);
    await page.locator('#password').fill('Another-Pass-9!');
    await page.getByRole('button', { name: /(reset|update|set).*password|save/i }).click();
    await expect(page.getByText(/invalid|expired|already|used/i).first()).toBeVisible();
    await trySignIn(page, 'e2e-forgot@test.local', 'Another-Pass-9!');
    await expect(page).toHaveURL(/\/login/);
  });

  test('a reset page with no valid link says so', async ({ page }) => {
    await page.goto('/reset-password');
    await expect(page.getByText(/invalid or expired reset link/i)).toBeVisible();
    await page.goto('/reset-password?token=not-a-real-token');
    await page.locator('#password').fill('Brand-New-Pass-9!');
    await page.getByRole('button', { name: /(reset|update|set).*password|save/i }).click();
    await expect(page.getByText(/invalid|expired/i).first()).toBeVisible();
  });
});

test.describe('the profile page', () => {
  test('a student changes their name and password; the old password stops working', async ({ page }) => {
    await makeUser('e2e-profile@test.local', 'student', 'E2E Profile User');
    await trySignIn(page, 'e2e-profile@test.local', PASSWORD);
    await page.waitForURL(/\/student/);
    await page.goto('/student/profile');

    await page.locator('#fullName').fill('E2E Renamed Student');
    await page.getByRole('button', { name: /save changes/i }).click();
    await expect(page.getByText(/display name updated/i)).toBeVisible();
    expect((await prisma.user.findUniqueOrThrow({ where: { email: 'e2e-profile@test.local' } })).fullName).toBe('E2E Renamed Student');

    // Mismatched or short new passwords cannot be submitted; a wrong current password is refused.
    const update = page.getByRole('button', { name: /update password/i });
    await page.locator('#currentPassword').fill('not-my-password-1');
    await page.locator('#newPassword').fill('Changed-Pass-7!');
    await page.locator('#confirmPassword').fill('Different-Pass-7!');
    await expect(update).toBeDisabled();
    await page.locator('#confirmPassword').fill('Changed-Pass-7!');
    await expect(update).toBeEnabled();
    await update.click();
    await expect(page.getByText(/incorrect|invalid|wrong|current/i).first()).toBeVisible();

    await page.locator('#currentPassword').fill(PASSWORD);
    await update.click();
    await expect(page.getByText(/password changed successfully/i)).toBeVisible();

    await signOut(page);
    await trySignIn(page, 'e2e-profile@test.local', PASSWORD);
    await expect(page).toHaveURL(/\/login/);
    await trySignIn(page, 'e2e-profile@test.local', 'Changed-Pass-7!');
    await page.waitForURL(/\/student/);
  });
});

test.describe('who may open what', () => {
  test('a student cannot use the admin or faculty portals, and the server refuses their calls', async ({ page }) => {
    await signIn(page, 'student');
    for (const path of ['/admin', '/admin/users', '/admin/mocks/new', '/faculty', '/faculty/reviews']) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/login/);
    }
    await signIn(page, 'student');
    expect((await api(page, 'GET', '/api/users')).status).toBe(403);
    expect((await api(page, 'GET', '/api/mock-tests')).status).toBe(403);
    expect((await api(page, 'POST', '/api/mock-tests', { title: 'Sneaky' })).status).toBe(403);
    expect((await api(page, 'GET', '/api/faculty/submissions')).status).toBe(403);
    expect((await api(page, 'GET', `/api/admin/attempts/${seed.readingAttemptId}`)).status).toBe(403);
    expect((await api(page, 'PATCH', `/api/users/${seed.otherStudentId}/status`, { status: 'inactive' })).status).toBe(403);
    // Another student's attempt is not readable.
    const theirs = (await api(page, 'GET', `/api/attempts/${seed.readingAttemptId}`)).status;
    expect([403, 404]).toContain(theirs);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: seed.otherStudentId } })).status).toBe('active');
    expect(await prisma.mockTest.count({ where: { title: 'Sneaky' } })).toBe(0);
  });

  test('faculty cannot reach the admin portal or the student exam calls', async ({ page }) => {
    await signIn(page, 'faculty');
    for (const path of ['/admin', '/admin/users', '/student']) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/login/);
    }
    await signIn(page, 'faculty');
    expect((await api(page, 'GET', '/api/users')).status).toBe(403);
    expect((await api(page, 'POST', '/api/mock-tests', { title: 'Sneaky' })).status).toBe(403);
    expect((await api(page, 'POST', '/api/attempts/start', { paperId: seed.paperId })).status).toBe(403);
  });

  test('an administrator cannot open the student exam, and nothing is open without signing in', async ({ page }) => {
    await signIn(page, 'admin');
    expect((await api(page, 'POST', '/api/attempts/start', { paperId: seed.paperId })).status).toBe(403);
    await signOut(page);
    await page.goto('/login');
    for (const path of ['/api/users', '/api/student/assignments', '/api/faculty/submissions', '/api/mock-tests']) {
      const status = await page.evaluate(async ({ api, path }) => (await fetch(`${api}${path}`)).status, { api: API_URL, path });
      expect(status, path).toBe(401);
    }
  });
});
