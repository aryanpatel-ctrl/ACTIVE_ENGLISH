import { defineConfig } from '@playwright/test';

/**
 * Browser smoke test (docs/IMPROVEMENT_PLAN.md item 0.7).
 *
 * Boots the compiled API and the Next dev server on their own ports against the
 * throwaway test database, then drives the real UI. Run with:
 *
 *   npm run build -w @ielts/api && npm run test:e2e -w @ielts/web
 *
 * `test:e2e` first runs e2e/prepare.mjs (migrate + seed). It is deliberately NOT
 * part of `npm test`: it needs Postgres, a browser, and two servers.
 */
const WEB_PORT = 3100;
const API_PORT = 4310;
// Same host name (localhost) for both so the session cookies are same-site.
const WEB_URL = `http://localhost:${WEB_PORT}`;
const API_URL = `http://localhost:${API_PORT}`;
const DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://ielts:ielts@localhost:5435/ielts_cbt_test?schema=public';

if (!/test/i.test(new URL(DATABASE_URL).pathname)) {
  throw new Error('Refusing to run e2e: the database name must contain "test".');
}

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.mjs',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  // The first visit to each page makes `next dev` compile it, which is slow cold.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  use: {
    baseURL: WEB_URL,
    // Locally use the installed Chrome; CI installs Playwright's own Chromium.
    channel: process.env.CI ? undefined : 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node e2e/mail-sink.mjs',
      url: 'http://127.0.0.1:2526/messages',
      timeout: 15_000,
      reuseExistingServer: false,
    },
    {
      command: 'node dist/src/main.js',
      cwd: '../api',
      url: `${API_URL}/api/health`,
      timeout: 60_000,
      reuseExistingServer: false,
      env: {
        NODE_ENV: 'production',
        PORT: String(API_PORT),
        DATABASE_URL,
        DIRECT_URL: DATABASE_URL,
        JWT_ACCESS_SECRET: 'e2e-only-secret-'.padEnd(48, 'x'),
        CORS_ORIGIN: WEB_URL,
        COOKIE_SAMESITE: 'lax',
        COOKIE_SECURE: 'false',
        REDIS_URL: '',
        // Mail goes to a local catcher (e2e/mail-sink.mjs), never to a real server.
        SMTP_HOST: '127.0.0.1',
        SMTP_PORT: '2525',
        WEB_APP_URL: WEB_URL,
        MOCK_LIFECYCLE_INTERVAL_MS: '3000',
        MAIL_RETRY_DELAYS_MS: '0',
        SENTRY_DSN: '',
        AI_PROVIDER: 'mock',
        // The offline test waits for the timer sweep to close an attempt; the default is every 30 s.
        ATTEMPT_SWEEP_INTERVAL_MS: '3000',
      },
    },
    {
      command: `npx next dev --port ${WEB_PORT}`,
      url: `${WEB_URL}/login`,
      timeout: 180_000,
      reuseExistingServer: false,
      // Its own build folder, so it can run while a developer's `npm run dev` is up.
      env: { NEXT_PUBLIC_API_URL: API_URL, NEXT_DIST_DIR: '.next-e2e' },
    },
  ],
});
