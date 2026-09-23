import { createHmac } from 'crypto';
import { describe, expect, it } from 'vitest';
import { UserThrottlerGuard } from '../src/common/user-throttler.guard';

const SECRET = 'throttler-test-secret';

function makeGuard() {
  // Only getTracker is under test; the base class needs no real wiring for it.
  return new UserThrottlerGuard(
    [] as never,
    {} as never,
    {} as never,
    { getOrThrow: () => SECRET } as never,
  );
}

const b64 = (o: unknown) =>
  Buffer.from(JSON.stringify(o)).toString('base64url');

function token(payload: Record<string, unknown>, secret = SECRET) {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64(payload);
  const sig = createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

const future = () => Math.floor(Date.now() / 1000) + 600;
const past = () => Math.floor(Date.now() / 1000) - 600;

describe('UserThrottlerGuard.getTracker', () => {
  const guard = makeGuard();
  const track = (req: Record<string, unknown>) =>
    (guard as unknown as { getTracker(r: unknown): Promise<string> }).getTracker(req);

  it('keys a signed-in student by user id, so a shared campus IP is irrelevant', async () => {
    const a = await track({
      cookies: { ielts_access: token({ sub: 'student-a', exp: future() }) },
      ip: '203.0.113.7',
    });
    const b = await track({
      cookies: { ielts_access: token({ sub: 'student-b', exp: future() }) },
      ip: '203.0.113.7', // same NAT address
    });

    expect(a).toBe('user:student-a');
    expect(b).toBe('user:student-b');
    expect(a).not.toBe(b);
  });

  // Without verification a caller could mint any `sub` and get an endless
  // supply of fresh buckets, which would remove rate limiting altogether.
  it('rejects a forged token and falls back to the address', async () => {
    const forged = token({ sub: 'attacker', exp: future() }, 'wrong-secret');
    const key = await track({ cookies: { ielts_access: forged }, ip: '198.51.100.4' });
    expect(key).toBe('ip:198.51.100.4');
  });

  it('rejects a tampered payload', async () => {
    const good = token({ sub: 'student-a', exp: future() });
    const [h, , s] = good.split('.');
    const swapped = `${h}.${b64({ sub: 'someone-else', exp: future() })}.${s}`;
    const key = await track({ cookies: { ielts_access: swapped }, ip: '198.51.100.5' });
    expect(key).toBe('ip:198.51.100.5');
  });

  it('does not accept an expired token', async () => {
    const key = await track({
      cookies: { ielts_access: token({ sub: 'student-a', exp: past() }) },
      ip: '198.51.100.6',
    });
    expect(key).toBe('ip:198.51.100.6');
  });

  it('keys login by the targeted account, so one victim cannot be brute forced', async () => {
    const key = await track({ body: { email: 'Victim@School.EDU' }, ip: '203.0.113.7' });
    expect(key).toBe('email:victim@school.edu');
  });

  it('falls back to the address when there is nothing else', async () => {
    expect(await track({ ip: '203.0.113.9' })).toBe('ip:203.0.113.9');
    expect(await track({})).toBe('ip:unknown');
  });

  it('ignores malformed cookies instead of throwing', async () => {
    for (const bad of ['', 'not-a-jwt', 'a.b', 'a.b.c.d', '..']) {
      expect(await track({ cookies: { ielts_access: bad }, ip: '1.2.3.4' })).toBe('ip:1.2.3.4');
    }
  });
});
