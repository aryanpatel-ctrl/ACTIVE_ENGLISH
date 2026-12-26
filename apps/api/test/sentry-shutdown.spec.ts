import { describe, expect, it, vi } from 'vitest';

const flush = vi.fn().mockResolvedValue(undefined);
vi.mock('../src/observability/sentry', () => ({ flushSentry: flush }));
const { SentryShutdown } = await import('../src/observability/sentry-shutdown');

/**
 * Shutdown used to be a bare process.on('SIGTERM') that called process.exit(0) once Sentry had
 * flushed, which ended the process before Nest could drain requests and close the database and
 * Redis connections. Flushing now happens inside Nest's own shutdown, after those close.
 */
describe('SentryShutdown', () => {
  it('flushes queued events when the application shuts down', async () => {
    await new SentryShutdown().onApplicationShutdown();
    expect(flush).toHaveBeenCalledTimes(1);
  });

  it('never blocks shutdown if the flush fails', async () => {
    flush.mockRejectedValueOnce(new Error('network'));
    await expect(new SentryShutdown().onApplicationShutdown()).resolves.toBeUndefined();
  });
});
