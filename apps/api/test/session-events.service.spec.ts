import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionEventsService } from '../src/auth/session-events.service';

/**
 * The 25s keepalive timer was started when the stream was created, not when someone subscribed to
 * it, so a stream that was created and never subscribed (or torn down by shutdown) left a timer
 * running forever and kept the process from exiting.
 */
const make = () => new SessionEventsService({ subscribe: vi.fn(), publish: vi.fn() } as never, { forget: vi.fn() } as never);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('SessionEventsService keepalive', () => {
  it('starts no timer until the stream is subscribed', () => {
    make().streamForUser('u1');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('pings every 25s while subscribed and stops when the client leaves', () => {
    const seen: unknown[] = [];
    const sub = make().streamForUser('u1').subscribe((e) => seen.push((e.data as { type: string }).type));
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(50_000);
    expect(seen.filter((t) => t === 'ping')).toHaveLength(2);
    sub.unsubscribe();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('shutdown completes open streams and leaves no timer behind', () => {
    const svc = make();
    const done = vi.fn();
    svc.streamForUser('u1').subscribe({ complete: done });
    svc.onModuleDestroy();
    expect(done).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('still tells a subscriber the stream is live straight away', () => {
    const seen: string[] = [];
    make().streamForUser('u1').subscribe((e) => seen.push((e.data as { type: string }).type));
    expect(seen).toEqual(['connected']);
  });
});
