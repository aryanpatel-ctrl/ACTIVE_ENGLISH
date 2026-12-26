import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { seed, signIn, stubAudio, watchIssues } from './helpers.mjs';

/**
 * Click-everything sweep. For every page of every role it opens the page, lists every control on it
 * (buttons, links, tabs, fields, dropdowns, checkboxes), clicks the harmless ones one by one, and
 * fails if anything breaks: an uncaught error, a console error, a failed request or a server error.
 *
 * Controls that change data or end a session (delete, launch, release, submit, log out, ...) are NOT
 * clicked here; they are listed as "left to a scenario" and each has a scenario of its own
 * (e2e/scenario-*.spec.mjs), so a change is made on purpose and its result is checked.
 *
 * What it found is written to e2e/.inventory/<role>.json (the list of pages and controls).
 */
const MUTATES =
  /log ?out|sign ?out|delete|remove|deactivate|activate|archive|cancel|launch|release|publish|import|upload|submit|send|resend|reset|save|create|add |new |assign|start|retake|score|finish|confirm|approve|reject|claim|schedule|generate|evaluate|re-?evaluate|mark|clear|discard|restore|unpublish|re-?publish|invite|change password|update/i;

/** Filters and tabs whose names happen to contain a risky word ("Pending Marking", "Not Started", "Scored"). */
const FILTER_LABEL =
  /^(pending marking|reviewed & released|assigned mocks|not started|in progress|scored|scheduled \d|all\b|live\b|draft\b|completed\b|archived\b|published\b|active\b|inactive\b|reading\b|listening\b|writing\b|students\b|faculty\b)/i;

const CONTROLS = [
  'button',
  'a[href]',
  '[role="button"]',
  '[role="tab"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  'summary',
  'select',
  'input:not([type="hidden"]):not([type="file"])',
  'textarea',
].join(', ');

const MAX_CONTROLS_PER_PAGE = 45;

/** The page is ready when it has loaded and its loading skeletons are gone. (Not "network idle": the
 *  signed-in pages keep a session stream open for ever, so the network is never idle.) */
async function settle(page) {
  await page.waitForLoadState('domcontentloaded');
  await page.locator('[class*="animate-pulse"]').first().waitFor({ state: 'detached', timeout: 2500 }).catch(() => {});
  await page.waitForTimeout(250);
}

const PAGES = {
  admin: [
    '/admin', '/admin/papers', `/admin/papers/${seed.paperId}/preview`, '/admin/builder', '/admin/assembler',
    '/admin/listening-builder', '/admin/listening-assembler', '/admin/writing-builder', '/admin/writing-assembler',
    '/admin/mocks', '/admin/mocks/new', `/admin/mocks/${seed.draftMockId}`, `/admin/mocks/${seed.liveMockId}`,
    `/admin/mocks/${seed.liveMockId}/results`, '/admin/users', `/admin/users/${seed.studentId}`,
    `/admin/attempts/${seed.readingAttemptId}`, '/admin/audit', '/admin/profile',
  ],
  faculty: [
    '/faculty', '/faculty/reviews', `/faculty/reviews/${seed.pendingSubmissionId}`,
    `/faculty/reviews/${seed.scoredSubmissionId}`, '/faculty/results', '/faculty/profile',
  ],
  student: [
    '/student', '/student/practice', '/student/listening', '/student/writing', '/student/mocks',
    `/student/mocks/${seed.liveAssignmentId}`, '/student/results', '/student/profile',
  ],
};

async function describeControls(page) {
  const handles = await page.locator(CONTROLS).all();
  const out = [];
  for (const [index, handle] of handles.entries()) {
    if (!(await handle.isVisible().catch(() => false))) continue;
    const info = await handle
      .evaluate((el) => ({
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute('type') || '',
        role: el.getAttribute('role') || '',
        href: el.getAttribute('href') || '',
        disabled: el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true',
        label: (
          el.getAttribute('aria-label') ||
          el.innerText ||
          el.getAttribute('placeholder') ||
          el.getAttribute('title') ||
          el.getAttribute('name') ||
          el.getAttribute('value') ||
          ''
        )
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80),
      }), undefined, { timeout: 800 })
      .catch(() => null);
    if (info) out.push({ index, ...info });
  }
  return out;
}

const kindOf = (c) =>
  c.tag === 'a' ? 'link' : c.tag === 'select' ? 'dropdown' : c.tag === 'textarea' || (c.tag === 'input' && !['checkbox', 'radio', 'submit', 'button'].includes(c.type)) ? 'field'
  : c.role === 'tab' ? 'tab' : c.type === 'checkbox' || c.role === 'checkbox' ? 'checkbox' : c.type === 'radio' || c.role === 'radio' ? 'radio' : 'button';

/** Pages the crawler must not open by itself: opening them starts a sitting or leaves the portal. */
const NOT_CRAWLED = /\/(practice|attempts)\/[0-9a-f-]{36}$|^\/student\/attempts|^\/login|^\/$/i;

const normal = (url) => {
  const u = new URL(url, 'http://x');
  return u.pathname.replace(/\/+$/, '') + u.search;
};

for (const [role, routes] of Object.entries(PAGES)) {
  test.describe(`sweep: ${role}`, () => {
    test(`every page and control of the ${role} portal works`, async ({ page }) => {
      test.setTimeout(30 * 60_000);
      const watcher = watchIssues(page);
      page.on('dialog', (dialog) => void dialog.dismiss().catch(() => {}));
      await stubAudio(page);
      await signIn(page, role);
      watcher.take();

      const report = [];
      const problems = [];
      const queue = [...routes];
      const seen = new Set(routes.map(normal));
      const MAX_PAGES = 60;

      while (queue.length && report.length < MAX_PAGES) {
        const route = queue.shift();
        const entry = { route, controls: [], leftToScenario: [], problems: [] };
        report.push(entry);
        const record = (control, what) => {
          const found = watcher.take();
          if (found.length) {
            const item = { control: `${kindOf(control)} "${control.label}"`, what, issues: found };
            entry.problems.push(item);
            problems.push({ route, ...item });
          }
        };

        console.log(`[sweep:${role}] ${route}`);
        await page.goto(route);
        await settle(page);
        record({ tag: 'page', label: 'loading the page' }, 'opened');

        // The page must show something, not a blank screen or an error overlay.
        const text = (await page.locator('body').innerText().catch(() => '')).trim();
        if (text.length < 15 || /Application error|Unhandled Runtime Error|This page could not be found|Internal Server Error/i.test(text)) {
          const item = { control: 'page', what: 'shows content', issues: [{ kind: 'blank or error page', text: text.slice(0, 200) }] };
          entry.problems.push(item);
          problems.push({ route, ...item });
        }

        const controls = await describeControls(page);
        for (const control of controls.slice(0, 250)) {
          entry.controls.push({ kind: kindOf(control), label: control.label, href: control.href || undefined, disabled: control.disabled || undefined });
        }

        // Links are followed as pages of their own (below), not clicked: clicking one leaves this page.
        for (const control of controls) {
          if (kindOf(control) !== 'link' || !control.href) continue;
          if (/^(mailto:|tel:|https?:|#)/i.test(control.href) || /log ?out|sign ?out/i.test(control.label)) continue;
          const key = normal(control.href);
          if (seen.has(key) || NOT_CRAWLED.test(key.split('?')[0])) continue;
          seen.add(key);
          queue.push(control.href);
        }

        let clicked = 0;
        for (const control of controls) {
          if (clicked >= MAX_CONTROLS_PER_PAGE) break;
          const kind = kindOf(control);
          if (control.disabled || kind === 'field' || kind === 'link') continue;
          if (/Open Next\.js Dev Tools/i.test(control.label)) continue;
          if (MUTATES.test(control.label) && !FILTER_LABEL.test(control.label) && kind !== 'tab') {
            entry.leftToScenario.push(`${kind} "${control.label}"`);
            continue;
          }

          // Find it again by position and label: earlier clicks may have changed the page.
          const target = page.locator(CONTROLS).nth(control.index);
          const stillThere = await target
            .evaluate(
              (el, label) => (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('name') || el.getAttribute('value') || '').replace(/\s+/g, ' ').trim().slice(0, 80) === label,
              control.label,
              { timeout: 800 }, // a control that is gone must not make the sweep wait for ever
            )
            .catch(() => false);
          if (!stillThere || !(await target.isVisible().catch(() => false))) continue;

          clicked += 1;
          watcher.take();
          try {
            if (kind === 'dropdown') {
              const options = await target.locator('option').all();
              if (options.length > 1) await target.selectOption({ index: options.length - 1 }, { timeout: 1500 });
            } else if (kind === 'checkbox' || kind === 'radio') {
              await target.click({ timeout: 1500 });
              await target.click({ timeout: 1500 }).catch(() => {});
            } else {
              await target.click({ timeout: 1500 });
            }
          } catch (error) {
            record(control, `click failed: ${String(error.message).split('\n')[0]}`);
            continue;
          }
          await page.waitForTimeout(150);

          // A dialog or sheet that opened is closed again (Escape, then its own Cancel/Close).
          const open = page.locator('[role="dialog"], [role="alertdialog"]').first();
          if (await open.isVisible().catch(() => false)) {
            await page.keyboard.press('Escape');
            if (await open.isVisible().catch(() => false)) {
              await open.getByRole('button', { name: /cancel|close|back|no|stay/i }).first().click({ timeout: 1500 }).catch(() => {});
            }
          }
          record(control, 'clicked');

          // A button that took the browser to another page: come back and wait until it is ready.
          if (normal(page.url()) !== normal(route) && new URL(page.url()).pathname !== new URL(route, page.url()).pathname) {
            await page.goto(route);
            await settle(page);
            watcher.take();
          }
        }
        entry.clicked = clicked;
        console.log(`[sweep:${role}] ${route}: ${controls.length} controls, ${clicked} clicked, ${entry.problems.length} problems`);
      }

      mkdirSync(new URL('./.inventory/', import.meta.url), { recursive: true });
      writeFileSync(new URL(`./.inventory/${role}.json`, import.meta.url), JSON.stringify(report, null, 2));

      expect(
        problems,
        problems.map((p) => `${p.route} - ${p.control}: ${p.issues.map((i) => `${i.kind}: ${i.text}`).join(' | ')}`).join('\n'),
      ).toEqual([]);
    });
  });
}

test.describe('sweep: public pages', () => {
  test('the home page, sign-in and password pages work', async ({ page }) => {
    test.setTimeout(5 * 60_000);
    const watcher = watchIssues(page);
    page.on('dialog', (dialog) => void dialog.dismiss().catch(() => {}));
    const report = [];
    const problems = [];
    for (const route of ['/', '/login', '/forgot-password', '/reset-password?token=none']) {
      await page.goto(route);
      await settle(page);
      const controls = await describeControls(page);
      report.push({ route, controls: controls.map((c) => ({ kind: kindOf(c), label: c.label, href: c.href || undefined })) });
      const found = watcher.take();
      if (found.length) problems.push({ route, issues: found });
      for (const control of controls.slice(0, 30)) {
        if (control.disabled || kindOf(control) === 'field' || MUTATES.test(control.label)) continue;
        if (kindOf(control) === 'link' && /^(mailto:|tel:|https?:)/i.test(control.href)) continue;
        const target = page.locator(CONTROLS).nth(control.index);
        if (!(await target.isVisible().catch(() => false))) continue;
        watcher.take();
        await target.click({ timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(200);
        const after = watcher.take();
        if (after.length) problems.push({ route, control: control.label, issues: after });
        if (new URL(page.url()).pathname !== new URL(route, page.url()).pathname) await page.goto(route);
      }
    }
    mkdirSync(new URL('./.inventory/', import.meta.url), { recursive: true });
    writeFileSync(new URL('./.inventory/public.json', import.meta.url), JSON.stringify(report, null, 2));
    expect(problems, JSON.stringify(problems, null, 2)).toEqual([]);
  });
});
