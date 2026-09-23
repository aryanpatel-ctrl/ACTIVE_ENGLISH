import { spawn, type ChildProcess } from 'child_process';
import { existsSync } from 'fs';
import { resolve } from 'path';

const API_ROOT = resolve(__dirname, '../..');
const ENTRY = resolve(API_ROOT, 'dist/src/main.js');

export type RunningApi = { baseUrl: string; stop: () => Promise<void> };

/**
 * Boots the compiled server the way production does, on a throwaway port and
 * database. Running `dist` rather than source is deliberate: this is the
 * artifact that ships, and it sidesteps the decorator-metadata that Nest's DI
 * needs and esbuild does not emit.
 */
export async function startApi(databaseUrl: string, port: number): Promise<RunningApi> {
  if (!existsSync(ENTRY)) {
    throw new Error(
      `Built server not found at ${ENTRY}. Run "npm run build -w @ielts/api" first.`,
    );
  }

  const child: ChildProcess = spawn(process.execPath, [ENTRY], {
    cwd: API_ROOT,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      DATABASE_URL: databaseUrl,
      DIRECT_URL: databaseUrl,
      // Long enough not to expire mid-test, distinct from any real secret.
      JWT_ACCESS_SECRET: 'e2e-only-secret-'.padEnd(48, 'x'),
      CORS_ORIGIN: 'http://localhost:3000',
      COOKIE_SAMESITE: 'lax',
      COOKIE_SECURE: 'false',
      // Keep the run hermetic: no Redis, no mail, no error reporting.
      REDIS_URL: '',
      SMTP_HOST: '',
      SENTRY_DSN: '',
      AI_PROVIDER: 'mock',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const logs: string[] = [];
  child.stdout?.on('data', (d) => logs.push(String(d)));
  child.stderr?.on('data', (d) => logs.push(String(d)));

  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60_000;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`API exited early (${child.exitCode}):\n${logs.join('')}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) {
        return {
          baseUrl,
          stop: () =>
            new Promise<void>((done) => {
              if (child.exitCode !== null) return done();
              child.once('exit', () => done());
              child.kill('SIGTERM');
              setTimeout(() => {
                child.kill('SIGKILL');
                done();
              }, 5_000).unref();
            }),
        };
      }
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 300));
  }

  child.kill('SIGKILL');
  throw new Error(`API did not become healthy in 60s:\n${logs.join('')}`);
}
