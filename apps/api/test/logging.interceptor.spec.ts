import { describe, expect, it, vi, beforeEach } from 'vitest';
import { Logger } from '@nestjs/common';
import { Subject, of } from 'rxjs';
import { LoggingInterceptor } from '../src/common/logging.interceptor';

/**
 * A `@Sse` handler's observable emits once per pushed event. The interceptor
 * used a plain `tap`, so /auth/session-events logged on every 25s keepalive,
 * each line reporting the age of the connection rather than any latency — a tab
 * open for seven hours produced "SLOW ... 25631045ms" over and over.
 */
const ctx = (path: string, contentType?: string, statusCode = 200) => {
  const res = {
    statusCode,
    getHeader: (name: string) =>
      name.toLowerCase() === 'content-type' ? contentType : undefined,
  };
  return {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => ({ method: 'GET', originalUrl: path, requestId: 'req-1' }),
      getResponse: () => res,
    }),
  } as never;
};

let warn: ReturnType<typeof vi.spyOn>;
let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.restoreAllMocks();
  warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
});

describe('LoggingInterceptor with an SSE stream', () => {
  it('logs once when the stream closes, not on every pushed event', () => {
    const events = new Subject<unknown>();
    const out = new LoggingInterceptor().intercept(
      ctx('/api/auth/session-events', 'text/event-stream'),
      { handle: () => events.asObservable() },
    );
    const sub = out.subscribe();

    // Three keepalives, as the session-events service pushes every 25s.
    events.next({ data: 'ping' });
    events.next({ data: 'ping' });
    events.next({ data: 'ping' });
    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();

    sub.unsubscribe(); // the student closes the tab
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0][0])).toContain('STREAM closed');
  });

  it('never marks a stream SLOW, however long it stays open', () => {
    vi.useFakeTimers();
    const events = new Subject<unknown>();
    const out = new LoggingInterceptor().intercept(
      ctx('/api/auth/session-events', 'text/event-stream'),
      { handle: () => events.asObservable() },
    );
    const sub = out.subscribe();
    vi.advanceTimersByTime(7 * 60 * 60 * 1000); // seven hours, as in the report
    events.next({ data: 'ping' });
    sub.unsubscribe();

    expect(warn).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('LoggingInterceptor with a normal request', () => {
  it('still logs exactly one line', () => {
    const out = new LoggingInterceptor().intercept(
      ctx('/api/attempts/x/remaining', 'application/json'),
      { handle: () => of({ ok: true }) },
    );
    out.subscribe();
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0][0])).not.toContain('STREAM');
  });

  it('still warns when a real request is slow', () => {
    vi.useFakeTimers();
    const body = new Subject<unknown>();
    const out = new LoggingInterceptor().intercept(
      ctx('/api/attempts/x/remaining', 'application/json'),
      { handle: () => body.asObservable() },
    );
    out.subscribe();
    vi.advanceTimersByTime(2_000);
    body.next({ ok: true });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0][0])).toContain('SLOW');
    vi.useRealTimers();
  });
});
