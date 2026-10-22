import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../src/auth/auth.service';
import { RefreshTokenPurgeService } from '../src/auth/refresh-token-purge.service';
import { withDelayedReads } from './delayed-prisma';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

// Wrap verify so calls can be counted while the real hash check still runs.
vi.mock('argon2', async (importOriginal) => {
  const actual = await importOriginal<typeof import('argon2')>();
  const verify = vi.fn(actual.verify);
  return { ...actual, default: { ...actual, verify }, verify };
});

/** docs/IMPROVEMENT_PLAN.md 4.10 */
const prisma = new PrismaClient({ datasources: { db: { url: resolveTestDatabaseUrl() } } });
const SECRET = 'auth-hardening-secret-'.padEnd(48, 'x');
const PASSWORD = 'Correct1!';
const service = new AuthService(
  prisma as never,
  new JwtService({ secret: SECRET }),
  { get: () => undefined, getOrThrow: () => SECRET } as never,
  { send: async () => undefined } as never,
);

function fakeRes() {
  const cookies = new Map<string, { value: string }>();
  return { cookie: (n: string, v: string) => (cookies.set(n, { value: v }), undefined), cookies };
}
const reqWith = (cookies: Record<string, string> = {}) => ({ cookies }) as never;

async function makeUser(status: 'active' | 'inactive' = 'active') {
  return prisma.user.create({
    data: { email: `h-${randomUUID()}@test.local`, passwordHash: await argon2.hash(PASSWORD), fullName: 'H', role: 'student', status },
  });
}

beforeAll(() => prisma.$connect());
afterAll(() => prisma.$disconnect());
beforeEach(() => truncateAll(prisma as never));

describe('login timing', () => {
  it('does the same password-hash work for an unknown account as for a real one', async () => {
    const verify = vi.mocked(argon2.verify);
    verify.mockClear();
    await service.login({ email: 'nobody@test.local', password: PASSWORD }, fakeRes() as never).catch(() => undefined);
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('and for a deactivated account', async () => {
    const user = await makeUser('inactive');
    const verify = vi.mocked(argon2.verify);
    verify.mockClear();
    await service.login({ email: user.email, password: PASSWORD }, fakeRes() as never).catch(() => undefined);
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('still refuses them with the same message', async () => {
    await expect(service.login({ email: 'nobody@test.local', password: PASSWORD }, fakeRes() as never)).rejects.toThrow('Invalid email or password');
  });
});

describe('refresh', () => {
  it('lets exactly one of two simultaneous refreshes with the same token succeed', async () => {
    const user = await makeUser();
    const loginRes = fakeRes();
    await service.login({ email: user.email, password: PASSWORD }, loginRes as never);
    const token = loginRes.cookies.get('ielts_refresh')!.value;

    // Delay the read so both requests hold the same unrevoked token before either writes.
    const slow = new AuthService(
      withDelayedReads(prisma, [{ model: 'refreshToken', method: 'findFirst', ms: 150 }]) as never,
      new JwtService({ secret: SECRET }),
      { get: () => undefined, getOrThrow: () => SECRET } as never,
      { send: async () => undefined } as never,
    );
    const results = await Promise.allSettled([
      slow.refresh(undefined, reqWith({ ielts_refresh: token }), fakeRes() as never),
      slow.refresh(undefined, reqWith({ ielts_refresh: token }), fakeRes() as never),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(UnauthorizedException);
    // Only the winner's new token is live.
    expect(await prisma.refreshToken.count({ where: { userId: user.id, revokedAt: null } })).toBe(1);
  });
});

describe('refresh token index and purge', () => {
  it('has an index on token_hash', async () => {
    const rows = await prisma.$queryRaw<Array<{ indexdef: string }>>`SELECT indexdef FROM pg_indexes WHERE tablename = 'refresh_tokens'`;
    expect(rows.some((r) => /\(token_hash\)/.test(r.indexdef))).toBe(true);
  });

  it('purges expired tokens and long-revoked ones, keeps live and recently revoked ones', async () => {
    const user = await makeUser();
    const day = 86_400_000;
    const mk = (over: object) => prisma.refreshToken.create({ data: { userId: user.id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 7 * day), ...over } });
    const live = await mk({});
    const recentlyRevoked = await mk({ revokedAt: new Date(Date.now() - day) });
    await mk({ expiresAt: new Date(Date.now() - 2 * day) });
    await mk({ revokedAt: new Date(Date.now() - 40 * day) });

    const removed = await new RefreshTokenPurgeService(prisma as never).purge();
    expect(removed).toBe(2);
    const left = (await prisma.refreshToken.findMany()).map((t) => t.id).sort();
    expect(left).toEqual([live.id, recentlyRevoked.id].sort());
  });
});
