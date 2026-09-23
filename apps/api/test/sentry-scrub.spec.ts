import { describe, expect, it } from 'vitest';
import { scrubEvent } from '../src/observability/sentry';

describe('Sentry PII scrubbing', () => {
  it('drops the request body, which carries student essays and answers', () => {
    const out = scrubEvent({
      request: {
        data: { essayText: 'The chart shows a sharp rise in...', wordCount: 251 },
      },
    } as never);

    expect(out.request?.data).toBeUndefined();
    expect(JSON.stringify(out)).not.toContain('sharp rise');
  });

  it('drops cookies and auth headers, keeping only safe ones', () => {
    const out = scrubEvent({
      request: {
        cookies: { ielts_access: 'jwt.value.here', ielts_csrf: 'csrf-token' },
        headers: {
          cookie: 'ielts_access=jwt.value.here',
          authorization: 'Bearer secret',
          'x-csrf-token': 'csrf-token',
          'x-request-id': 'req-123',
          'user-agent': 'Mozilla/5.0',
        },
      },
    } as never);

    expect(out.request?.cookies).toBeUndefined();
    expect(out.request?.headers).toEqual({
      'x-request-id': 'req-123',
      'user-agent': 'Mozilla/5.0',
    });

    const serialised = JSON.stringify(out);
    expect(serialised).not.toContain('jwt.value.here');
    expect(serialised).not.toContain('csrf-token');
    expect(serialised).not.toContain('Bearer secret');
  });

  it('strips the query string, which can carry a reset token', () => {
    const out = scrubEvent({
      request: {
        url: 'https://api.example.com/api/auth/reset-password?token=secret-reset-token',
        query_string: 'token=secret-reset-token',
      },
    } as never);

    expect(out.request?.url).toBe('https://api.example.com/api/auth/reset-password');
    expect(out.request?.query_string).toBeUndefined();
    expect(JSON.stringify(out)).not.toContain('secret-reset-token');
  });

  it('reduces the user to an opaque id, never email or name', () => {
    const out = scrubEvent({
      user: {
        id: 'user-uuid',
        email: 'student@school.edu',
        username: 'Real Student Name',
        ip_address: '203.0.113.9',
      },
    } as never);

    expect(out.user).toEqual({ id: 'user-uuid' });
    const serialised = JSON.stringify(out);
    expect(serialised).not.toContain('student@school.edu');
    expect(serialised).not.toContain('Real Student Name');
    expect(serialised).not.toContain('203.0.113.9');
  });

  it('leaves an event with no request or user untouched', () => {
    const out = scrubEvent({ message: 'boom' } as never);
    expect(out.message).toBe('boom');
  });
});
