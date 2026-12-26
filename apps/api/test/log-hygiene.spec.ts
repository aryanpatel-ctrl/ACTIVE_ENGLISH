import { Logger } from '@nestjs/common';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const captured: Array<{ context: Record<string, unknown> }> = [];
vi.mock('../src/observability/sentry', () => ({
  captureServerError: (_e: unknown, context: Record<string, unknown>) => {
    captured.push({ context });
  },
}));

const { AllExceptionsFilter } = await import('../src/common/all-exceptions.filter');
const { LoggingInterceptor } = await import('../src/common/logging.interceptor');
const { MailService } = await import('../src/mail/mail.service');

/**
 * Query strings can carry tokens (?token=..., ?csrf=...) and the reset email body carries the
 * reset link. None of that may reach the logs outside development.
 */
const SECRET_URL = '/api/auth/reset?token=SECRET123&email=a@b.com';

let lines: string[];
beforeEach(() => {
  lines = [];
  captured.length = 0;
  const push = (m: unknown) => void lines.push(String(m));
  vi.spyOn(Logger.prototype, 'log').mockImplementation(push);
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(push);
  vi.spyOn(Logger.prototype, 'error').mockImplementation(push);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('request logging', () => {
  it('logs the path of a successful request without its query string', () => {
    const http = {
      getRequest: () => ({ method: 'GET', originalUrl: SECRET_URL, requestId: 'r1' }),
      getResponse: () => ({ statusCode: 200, getHeader: () => undefined }),
    };
    new LoggingInterceptor()
      .intercept({ getType: () => 'http', switchToHttp: () => http } as never, { handle: () => of(1) })
      .subscribe();
    expect(lines.join('\n')).toContain('/api/auth/reset');
    expect(lines.join('\n')).not.toContain('SECRET123');
  });

  it('logs and reports a failed request without its query string', () => {
    const res = { status: () => res, json: () => res };
    const host = {
      switchToHttp: () => ({ getResponse: () => res, getRequest: () => ({ method: 'GET', originalUrl: SECRET_URL, requestId: 'r2' }) }),
    };
    new AllExceptionsFilter().catch(new Error('boom'), host as never);
    expect(lines.join('\n')).not.toContain('SECRET123');
    expect(JSON.stringify(captured)).not.toContain('SECRET123');
  });
});

describe('mail without SMTP', () => {
  const make = () => new MailService({ get: () => undefined } as never);
  const mail = { to: 'student@example.com', subject: 'Reset your password', text: 'Open https://x/reset?token=SECRET123' };

  it('does not write the message body to the log in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await make().send(mail);
    const out = lines.join('\n');
    expect(out).toContain('Reset your password');
    expect(out).not.toContain('SECRET123');
  });

  it('still shows the body in development, where the log is the only way to read the link', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    await make().send(mail);
    expect(lines.join('\n')).toContain('SECRET123');
  });
});
