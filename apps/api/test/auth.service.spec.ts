import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuthService } from '../src/auth/auth.service';
import { truncateAll } from './fixtures';
import { resolveTestDatabaseUrl } from './test-db';

const url = resolveTestDatabaseUrl();
const prisma = new PrismaClient({ datasources: { db: { url } } });

const SECRET = 'auth-spec-secret-'.padEnd(48, 'x');
const PASSWORD = 'Correct1!';

const config = {
  get: (k: string) => (k === 'WEB_APP_URL' ? 'https://cbt.example.com' : undefined),
  getOrThrow: () => SECRET,
} as never;

const sentMail: Array<{ to: string; text?: string }> = [];
const mail = {
  send: async (m: { to: string; text?: string }) => {
    sentMail.push(m);
  },
} as never;

/** Minimal Express Response: the service only ever sets or clears cookies. */
function fakeRes() {
  const cookies = new Map<string, { value: string; opts: Record<string, unknown> }>();
  return {
    cookie(name: string, value: string, opts: Record<string, unknown>) {
      cookies.set(name, { value, opts });
      return this;
    },
    cookies,
  };
}
const fakeReq = (cookies: Record<string, string> = {}) => ({ cookies }) as never;

const service = new AuthService(
  prisma as never,
  new JwtService({ secret: SECRET }),
  config,
  mail,
);

async function makeUser(over: Partial<{ email: string; status: string }> = {}) {
  return prisma.user.create({
    data: {
      email: over.email ?? `auth-${randomUUID()}@test.local`,
      passwordHash: await argon2.hash(PASSWORD),
      fullName: 'Auth Test User',
      role: 'student',
      status: (over.status as never) ?? 'active',
    },
  });
}

beforeAll(async () => {
  await prisma.$connect();
});
afterAll(async () => {
  await prisma.$disconnect();
});
beforeEach(async () => {
  await truncateAll(prisma as never);
  sentMail.length = 0;
});

describe('AuthService.login', () => {
  it('issues cookies and a CSRF token for valid credentials', async () => {
    const user = await makeUser();
    const res = fakeRes();

    const out = await service.login({ email: user.email, password: PASSWORD }, res as never);

    expect(out.user.email).toBe(user.email);
    expect(out.csrfToken).toBeTruthy();

    const access = res.cookies.get('ielts_access');
    const refresh = res.cookies.get('ielts_refresh');
    const csrf = res.cookies.get('ielts_csrf');

    // Session cookies must stay unreadable by script; the CSRF cookie cannot,
    // because double-submit requires the page to echo it back in a header.
    expect(access?.opts.httpOnly).toBe(true);
    expect(refresh?.opts.httpOnly).toBe(true);
    expect(csrf?.opts.httpOnly).toBe(false);
  });

  it('accepts the email case-insensitively', async () => {
    const user = await makeUser({ email: `mixed-${randomUUID()}@test.local` });
    const out = await service.login(
      { email: user.email.toUpperCase(), password: PASSWORD },
      fakeRes() as never,
    );
    expect(out.user.id).toBe(user.id);
  });

  it('gives the same message for a wrong password and an unknown account', async () => {
    const user = await makeUser();

    const wrongPassword = await service
      .login({ email: user.email, password: 'Wrong1!' }, fakeRes() as never)
      .catch((e: Error) => e);
    const unknownUser = await service
      .login({ email: 'nobody@test.local', password: PASSWORD }, fakeRes() as never)
      .catch((e: Error) => e);

    // Differing messages would let an attacker enumerate valid accounts.
    expect((wrongPassword as Error).message).toBe('Invalid email or password');
    expect((unknownUser as Error).message).toBe('Invalid email or password');
  });

  it('refuses a deactivated account', async () => {
    const user = await makeUser({ status: 'inactive' });
    await expect(
      service.login({ email: user.email, password: PASSWORD }, fakeRes() as never),
    ).rejects.toThrow(/Invalid email or password/);
  });

  it('stores the refresh token hashed, never in the clear', async () => {
    const user = await makeUser();
    const res = fakeRes();
    await service.login({ email: user.email, password: PASSWORD }, res as never);

    const raw = res.cookies.get('ielts_refresh')!.value;
    const rows = await prisma.refreshToken.findMany({ where: { userId: user.id } });

    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(raw);
    expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('AuthService.refresh', () => {
  it('rotates the refresh token and revokes the old one', async () => {
    const user = await makeUser();
    const loginRes = fakeRes();
    await service.login({ email: user.email, password: PASSWORD }, loginRes as never);
    const first = loginRes.cookies.get('ielts_refresh')!.value;

    const res = fakeRes();
    await service.refresh(first, fakeReq(), res as never);
    const second = res.cookies.get('ielts_refresh')!.value;

    expect(second).not.toBe(first);

    const rows = await prisma.refreshToken.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.revokedAt !== null)).toHaveLength(1);
  });

  it('refuses to reuse a rotated token', async () => {
    const user = await makeUser();
    const loginRes = fakeRes();
    await service.login({ email: user.email, password: PASSWORD }, loginRes as never);
    const first = loginRes.cookies.get('ielts_refresh')!.value;

    await service.refresh(first, fakeReq(), fakeRes() as never);

    // Replaying a spent token is the classic stolen-cookie case.
    await expect(
      service.refresh(first, fakeReq(), fakeRes() as never),
    ).rejects.toThrow(/Invalid refresh token/);
  });

  it('refuses an expired token', async () => {
    const user = await makeUser();
    const loginRes = fakeRes();
    await service.login({ email: user.email, password: PASSWORD }, loginRes as never);
    const raw = loginRes.cookies.get('ielts_refresh')!.value;

    await prisma.refreshToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await expect(
      service.refresh(raw, fakeReq(), fakeRes() as never),
    ).rejects.toThrow(/Invalid refresh token/);
  });

  it('refuses a token belonging to an account deactivated after login', async () => {
    const user = await makeUser();
    const loginRes = fakeRes();
    await service.login({ email: user.email, password: PASSWORD }, loginRes as never);
    const raw = loginRes.cookies.get('ielts_refresh')!.value;

    await prisma.user.update({ where: { id: user.id }, data: { status: 'inactive' } });

    await expect(
      service.refresh(raw, fakeReq(), fakeRes() as never),
    ).rejects.toThrow(/Invalid refresh token/);
  });
});

describe('AuthService.logout', () => {
  it('revokes the refresh token and clears the cookies', async () => {
    const user = await makeUser();
    const loginRes = fakeRes();
    await service.login({ email: user.email, password: PASSWORD }, loginRes as never);
    const raw = loginRes.cookies.get('ielts_refresh')!.value;

    const res = fakeRes();
    await service.logout(raw, fakeReq(), res as never);

    const rows = await prisma.refreshToken.findMany({ where: { userId: user.id } });
    expect(rows.every((r) => r.revokedAt !== null)).toBe(true);
    expect(res.cookies.get('ielts_access')?.value).toBe('');
    expect(res.cookies.get('ielts_refresh')?.value).toBe('');
  });
});

describe('AuthService.changePassword', () => {
  it('changes the password and signs every other session out', async () => {
    const user = await makeUser();
    // Two devices.
    await service.login({ email: user.email, password: PASSWORD }, fakeRes() as never);
    await service.login({ email: user.email, password: PASSWORD }, fakeRes() as never);

    await service.changePassword(
      user.id,
      { currentPassword: PASSWORD, newPassword: 'Brand2New!' } as never,
      fakeRes() as never,
    );

    const older = await prisma.refreshToken.findMany({ where: { userId: user.id } });
    // The two originals are revoked; only the session just re-issued is live.
    expect(older.filter((r) => r.revokedAt === null)).toHaveLength(1);

    await expect(
      service.login({ email: user.email, password: PASSWORD }, fakeRes() as never),
    ).rejects.toThrow();
    await expect(
      service.login({ email: user.email, password: 'Brand2New!' }, fakeRes() as never),
    ).resolves.toBeTruthy();
  });

  it('refuses when the current password is wrong', async () => {
    const user = await makeUser();
    await expect(
      service.changePassword(
        user.id,
        { currentPassword: 'NotIt1!', newPassword: 'Brand2New!' } as never,
        fakeRes() as never,
      ),
    ).rejects.toThrow(/Current password is incorrect/);
  });

  it('refuses reusing the same password', async () => {
    const user = await makeUser();
    await expect(
      service.changePassword(
        user.id,
        { currentPassword: PASSWORD, newPassword: PASSWORD } as never,
        fakeRes() as never,
      ),
    ).rejects.toThrow(/must be different/);
  });
});

describe('AuthService password reset', () => {
  it('emails a link and the token is stored only as a hash', async () => {
    const user = await makeUser();
    await service.forgotPassword({ email: user.email.toUpperCase() } as never);

    expect(sentMail).toHaveLength(1);
    const raw = /token=([0-9a-f]+)/.exec(sentMail[0].text ?? '')?.[1];
    expect(raw).toBeTruthy();

    const rows = await prisma.passwordResetToken.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).not.toBe(raw);
  });

  it('says nothing about whether an address exists', async () => {
    const out = await service.forgotPassword({ email: 'nobody@test.local' } as never);
    expect(out).toEqual({ ok: true });
    expect(sentMail).toHaveLength(0);
  });

  it('resets the password, burns the token and revokes sessions', async () => {
    const user = await makeUser();
    await service.login({ email: user.email, password: PASSWORD }, fakeRes() as never);
    await service.forgotPassword({ email: user.email } as never);
    const raw = /token=([0-9a-f]+)/.exec(sentMail[0].text ?? '')![1];

    await service.resetPassword({ token: raw, password: 'Reset3Pass!' } as never);

    // Check before signing back in, or the new session's own token is counted.
    const live = await prisma.refreshToken.count({
      where: { userId: user.id, revokedAt: null },
    });
    expect(live).toBe(0);

    await expect(
      service.login({ email: user.email, password: 'Reset3Pass!' }, fakeRes() as never),
    ).resolves.toBeTruthy();

    // Single use.
    await expect(
      service.resetPassword({ token: raw, password: 'Another4Pass!' } as never),
    ).rejects.toThrow(/invalid or has expired/);
  });

  it('refuses an expired reset token', async () => {
    const user = await makeUser();
    await service.forgotPassword({ email: user.email } as never);
    const raw = /token=([0-9a-f]+)/.exec(sentMail[0].text ?? '')![1];

    await prisma.passwordResetToken.updateMany({
      where: { userId: user.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await expect(
      service.resetPassword({ token: raw, password: 'Reset3Pass!' } as never),
    ).rejects.toThrow(/invalid or has expired/);
  });

  it('refuses a token that was never issued', async () => {
    await expect(
      service.resetPassword({ token: 'deadbeef'.repeat(8), password: 'Reset3Pass!' } as never),
    ).rejects.toThrow(/invalid or has expired/);
  });
});
