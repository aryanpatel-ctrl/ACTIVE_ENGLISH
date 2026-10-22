import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtStrategy } from '../src/auth/strategies/jwt.strategy';
import { SessionEventsService } from '../src/auth/session-events.service';
import { UserSessionCache } from '../src/auth/user-session-cache';

/**
 * docs/IMPROVEMENT_PLAN.md 5.11. Every authenticated request read the user row. It is now kept for a
 * few seconds, and a deactivation still takes effect at once (through the force-logout path) rather
 * than after the cache expires.
 */
const config = { getOrThrow: () => 'cache-spec-secret-'.padEnd(40, 'x') } as never;
let status: 'active' | 'inactive';
let reads: number;
const prisma = {
  user: {
    findUnique: vi.fn(async () => {
      reads += 1;
      return { id: 'u1', email: 'a@b.com', role: 'student', status };
    }),
  },
};
const make = () => {
  const cache = new UserSessionCache(prisma as never);
  return { cache, strategy: new JwtStrategy(config, cache) };
};
const payload = { sub: 'u1', email: 'a@b.com', role: 'student' };

beforeEach(() => { vi.useFakeTimers(); status = 'active'; reads = 0; prisma.user.findUnique.mockClear(); });
afterEach(() => vi.useRealTimers());

describe('JwtStrategy user cache', () => {
  it('reads the user once for many requests', async () => {
    const { strategy } = make();
    for (let i = 0; i < 20; i += 1) expect(await strategy.validate(payload)).toEqual({ id: 'u1', email: 'a@b.com', role: 'student' });
    expect(reads).toBe(1);
  });

  it('reads again after the cache expires, and sees a deactivation', async () => {
    const { strategy } = make();
    await strategy.validate(payload);
    status = 'inactive';
    expect(await strategy.validate(payload)).toBeTruthy(); // still inside the window
    vi.advanceTimersByTime(31_000);
    expect(await strategy.validate(payload)).toBeNull();
  });

  it('a force-logout drops the cached user at once', async () => {
    const { strategy, cache } = make();
    await strategy.validate(payload);
    status = 'inactive';
    cache.forget('u1');
    expect(await strategy.validate(payload)).toBeNull();
    expect(reads).toBe(2);
  });

  it('the session-events service forgets the user when it announces a force-logout', async () => {
    const { cache } = make();
    const forget = vi.spyOn(cache, 'forget');
    const redis = { subscribe: vi.fn(), publish: vi.fn(async () => undefined) };
    const events = new SessionEventsService(redis as never, cache);
    await events.forceLogout('u1');
    expect(forget).toHaveBeenCalledWith('u1');
  });

  it('forgets the user when another API instance announces one', () => {
    const { cache } = make();
    const forget = vi.spyOn(cache, 'forget');
    let handler: (payload: string) => void = () => undefined;
    const redis = { subscribe: vi.fn((_c: string, h: (p: string) => void) => { handler = h; }), publish: vi.fn() };
    new SessionEventsService(redis as never, cache).onModuleInit();
    handler(JSON.stringify({ userId: 'u9' }));
    expect(forget).toHaveBeenCalledWith('u9');
  });
});
