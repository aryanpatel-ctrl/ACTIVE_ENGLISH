import { readFileSync } from 'node:fs';

export const seed = JSON.parse(readFileSync(new URL('./.seed.json', import.meta.url), 'utf8'));

const accounts = {
  admin: { email: seed.adminEmail, password: seed.adminPassword },
  faculty: { email: seed.facultyEmail, password: seed.facultyPassword },
  student: { email: seed.email, password: seed.password },
};

/**
 * Fills the login form and presses the button, and returns the server's answer. The server allows 10
 * sign-ins a minute from one address, which is right for real use but is less than a long run of
 * scenarios makes, so a refusal for that reason (429) is waited out and retried a few times.
 */
export async function attemptLogin(page, email, password) {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await page.goto('/login');
    await page.locator('#email').fill(email);
    await page.locator('#password').fill(password);
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/auth/login') && r.request().method() === 'POST'),
      page.getByRole('button', { name: /sign in to dashboard/i }).click(),
    ]);
    if (response.status() !== 429) return response;
    await page.waitForTimeout(11_000);
  }
  throw new Error('Sign-in was still rate-limited after waiting');
}

/** Signs in through the real login form and waits for the portal of that role. */
export async function signIn(page, role) {
  const { email, password } = accounts[role];
  await signInWith(page, role, email, password);
}

/** Signs in as a specific account (for example whichever reviewer an essay was assigned to). */
export async function signInWith(page, role, email, password) {
  await attemptLogin(page, email, password);
  await page.waitForURL(new RegExp(`/${role}(/|$)`));
}

export const API_URL = 'http://localhost:4310';

/** Signs out through the portal's own Log out button, and waits for the login page. */
export async function signOut(page) {
  await page.getByRole('button', { name: /log ?out/i }).first().click();
  await page.waitForURL(/\/login/);
}

export const MAIL_SINK = 'http://127.0.0.1:2526/messages';

/** The emails the app has "sent" so far (they stop at the local mail catcher). */
export async function sentMail() {
  const response = await fetch(MAIL_SINK);
  return response.json();
}

export async function forgetMail() {
  await fetch(MAIL_SINK, { method: 'DELETE' });
}

/** Waits until at least `count` emails matching `where` have arrived, and returns them. */
export async function waitForMail(where = () => true, { count = 1, timeout = 20_000 } = {}) {
  const until = Date.now() + timeout;
  for (;;) {
    const found = (await sentMail()).filter(where);
    if (found.length >= count) return found;
    if (Date.now() > until) throw new Error(`Expected ${count} email(s), found ${found.length}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/**
 * Collects everything that says a page is broken while it is used: an uncaught error, a console
 * error, a failed request, or a response from our own API that is an error (other than the few that
 * are normal: a 401 before sign-in, and requests cancelled by navigating away).
 */
const BENIGN_CONSOLE = [
  /Download the React DevTools/i,
  /\[Fast Refresh\]/i,
  /Content-Security-Policy-Report-Only/i, // the policy only reports for now
  /preloaded using link preload but not used/i,
];

export function watchIssues(page, { allow = [] } = {}) {
  const issues = [];
  const allowed = (text) => allow.some((rule) => rule.test(text));
  const note = (kind, text) => {
    if (!allowed(text)) issues.push({ kind, text: text.slice(0, 400) });
  };

  page.on('pageerror', (error) => note('page error', error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (BENIGN_CONSOLE.some((rule) => rule.test(text))) return;
    // The browser logs "Failed to load resource" for any 4xx; the response check below says which.
    if (/Failed to load resource/i.test(text)) return;
    note('console error', text);
  });
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText ?? '';
    if (/ERR_ABORTED|NS_BINDING_ABORTED/i.test(reason)) return;
    note('request failed', `${request.method()} ${request.url()} ${reason}`);
  });
  page.on('response', (response) => {
    const status = response.status();
    const url = response.url();
    if (status < 400 || !url.includes('/api/')) return;
    // Not yet signed in, or the session is being refreshed: normal on the public pages.
    if (status === 401 && /\/api\/auth\/(me|refresh|session-events)/.test(url)) return;
    note('server error', `${status} ${response.request().method()} ${url.replace(/^https?:\/\/[^/]+/, '')}`);
  });

  return {
    issues,
    /** Forget what was seen so far (used between controls so each is judged on its own). */
    take() {
      return issues.splice(0, issues.length);
    },
  };
}

/** A 0.2 second silent WAV file, so pages that load the demo recording get a real sound file. */
const SILENCE = (() => {
  const samples = 1600; // 8 kHz, 8-bit mono
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + samples, 4);
  header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(8000, 24);
  header.writeUInt32LE(8000, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write('data', 36);
  header.writeUInt32LE(samples, 40);
  return Buffer.concat([header, Buffer.alloc(samples, 128)]);
})();

/** The demo papers point at https://example.test/e2e-audio.mp3, which does not exist. Serve silence for it. */
export async function stubAudio(page) {
  await page.route('**/e2e-audio.mp3', (route) =>
    route.fulfill({ status: 200, contentType: 'audio/wav', body: SILENCE, headers: { 'accept-ranges': 'bytes' } }),
  );
}

/**
 * A paper of a mock has no Submit button: it ends when its timer does. A test cannot wait an hour, so
 * it moves the page's clock forward past the end (install the clock with `page.clock.install()` before
 * the page loads) and waits for the paper to hand itself in and the student to land on the mock page.
 */
export async function runOutTheClock(page) {
  await page.clock.fastForward('02:00:00');
}
