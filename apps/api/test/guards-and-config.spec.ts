import 'reflect-metadata';
import { ForbiddenException, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UserRole } from '@ielts/shared';
import { CSRF_COOKIE } from '../src/auth/auth-cookies';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator';
import { CsrfGuard } from '../src/auth/guards/csrf.guard';
import { RolesGuard } from '../src/auth/guards/roles.guard';
import { validateEnv } from '../src/config/env.validation';

/**
 * Tests for the guards and the boot-time config check. Cases tagged "KNOWN ISSUE"
 * document behaviour that docs/IMPROVEMENT_PLAN.md plans to tighten.
 */

type Req = {
  method?: string;
  originalUrl?: string;
  cookies?: Record<string, string>;
  headers?: Record<string, string>;
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
};

function ctx(req: Req) {
  const request = {
    method: 'POST',
    originalUrl: '/api/attempts/start',
    cookies: {},
    headers: {},
    query: {},
    body: {},
    ...req,
  };
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as never;
}

describe('CsrfGuard', () => {
  const guard = new CsrfGuard();

  it.each(['GET', 'HEAD', 'OPTIONS'])('lets safe method %s through', (method) => {
    expect(guard.canActivate(ctx({ method }))).toBe(true);
  });

  it('rejects a mutating request with no token at all', () => {
    expect(() => guard.canActivate(ctx({}))).toThrow(ForbiddenException);
  });

  it('rejects when only the cookie is present', () => {
    expect(() =>
      guard.canActivate(ctx({ cookies: { [CSRF_COOKIE]: 'abc' } })),
    ).toThrow(ForbiddenException);
  });

  it('rejects when only the header is present', () => {
    expect(() =>
      guard.canActivate(ctx({ headers: { 'x-csrf-token': 'abc' } })),
    ).toThrow(ForbiddenException);
  });

  it('rejects when cookie and header differ', () => {
    expect(() =>
      guard.canActivate(
        ctx({
          cookies: { [CSRF_COOKIE]: 'abc' },
          headers: { 'x-csrf-token': 'xyz' },
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('accepts when cookie and header match', () => {
    expect(
      guard.canActivate(
        ctx({
          cookies: { [CSRF_COOKIE]: 'abc' },
          headers: { 'x-csrf-token': 'abc' },
        }),
      ),
    ).toBe(true);
  });

  it.each([
    '/api/auth/login',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/auth/csrf',
    '/api/health',
  ])('exempts %s', (originalUrl) => {
    expect(guard.canActivate(ctx({ originalUrl }))).toBe(true);
  });

  describe('login and password-reset requests from another website', () => {
    const before = process.env.CORS_ORIGIN;
    beforeEach(() => { process.env.CORS_ORIGIN = 'https://app.example.com, https://www.example.com'; });
    afterEach(() => { if (before === undefined) delete process.env.CORS_ORIGIN; else process.env.CORS_ORIGIN = before; });

    it.each(['/api/auth/login', '/api/auth/forgot-password', '/api/auth/reset-password'])('refuses a browser request to %s from a foreign Origin', (originalUrl) => {
      expect(() => guard.canActivate(ctx({ originalUrl, headers: { origin: 'https://evil.example.net' } }))).toThrow(ForbiddenException);
      expect(() => guard.canActivate(ctx({ originalUrl, headers: { origin: 'null' } }))).toThrow(ForbiddenException);
    });

    it('accepts our own origins (any of the configured ones, with or without a trailing slash)', () => {
      for (const origin of ['https://app.example.com', 'https://www.example.com/']) {
        expect(guard.canActivate(ctx({ originalUrl: '/api/auth/login', headers: { origin } }))).toBe(true);
      }
    });

    it('accepts a request with no Origin (a server or a script)', () => {
      expect(guard.canActivate(ctx({ originalUrl: '/api/auth/login' }))).toBe(true);
    });

    it('does not apply to the other exempt routes (csrf token, health, contact)', () => {
      for (const originalUrl of ['/api/auth/csrf', '/api/health', '/api/contact']) {
        expect(guard.canActivate(ctx({ originalUrl, headers: { origin: 'https://evil.example.net' } }))).toBe(true);
      }
    });
  });

  it('does not exempt logout: a page on another site must not be able to end a session', () => {
    expect(() => guard.canActivate(ctx({ originalUrl: '/api/auth/logout' }))).toThrow(ForbiddenException);
    expect(
      guard.canActivate(
        ctx({ originalUrl: '/api/auth/logout', cookies: { [CSRF_COOKIE]: 'abc' }, headers: { 'x-csrf-token': 'abc' } }),
      ),
    ).toBe(true);
  });

  it('does not exempt other auth routes such as change-password', () => {
    expect(() =>
      guard.canActivate(ctx({ originalUrl: '/api/auth/change-password' })),
    ).toThrow(ForbiddenException);
  });

  it('ignores the query string when matching exemptions', () => {
    expect(guard.canActivate(ctx({ originalUrl: '/api/auth/login?x=1' }))).toBe(true);
  });

  // 4.11: /leave used to be exempt because a beacon cannot set headers. The beacon can send a
  // body, so the token travels there and the route is no longer an open door.
  it('attempt /leave needs the token, from the header or from the body', () => {
    const url = '/api/attempts/abc-123/leave';
    expect(() => guard.canActivate(ctx({ originalUrl: url }))).toThrow(ForbiddenException);
    expect(() =>
      guard.canActivate(ctx({ originalUrl: url, cookies: { [CSRF_COOKIE]: 'abc' }, body: { csrf: 'wrong' } })),
    ).toThrow(ForbiddenException);
    expect(
      guard.canActivate(ctx({ originalUrl: url, cookies: { [CSRF_COOKIE]: 'abc' }, body: { csrf: 'abc' } })),
    ).toBe(true);
    expect(
      guard.canActivate(ctx({ originalUrl: url, cookies: { [CSRF_COOKIE]: 'abc' }, headers: { 'x-csrf-token': 'abc' } })),
    ).toBe(true);
  });

  it('a body token is not accepted on other routes', () => {
    expect(() =>
      guard.canActivate(ctx({ cookies: { [CSRF_COOKIE]: 'abc' }, body: { csrf: 'abc' } })),
    ).toThrow(ForbiddenException);
  });

  // 4.11: the token is never read from the URL, where it ends up in access logs.
  it('does not accept the token from a ?csrf= query parameter', () => {
    expect(() =>
      guard.canActivate(ctx({ cookies: { [CSRF_COOKIE]: 'abc' }, query: { csrf: 'abc' } })),
    ).toThrow(ForbiddenException);
  });

  // 4.11: exact paths, not suffixes.
  it('exemptions match the exact path, not any path that ends the same way', () => {
    expect(() => guard.canActivate(ctx({ originalUrl: '/api/anything/else/auth/login' }))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(ctx({ originalUrl: '/api/admin/health' }))).toThrow(ForbiddenException);
    expect(guard.canActivate(ctx({ originalUrl: '/api/auth/login/' }))).toBe(true);
  });
});

describe('RolesGuard', () => {
  function guardWith(roles: UserRole[] | undefined) {
    const reflector = new Reflector();
    vi.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) =>
      key === ROLES_KEY ? roles : undefined,
    );
    return new RolesGuard(reflector);
  }
  const withUser = (role?: string) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ user: role ? { role } : undefined }),
      }),
      getHandler: () => function h() {},
      getClass: () => class C {},
    }) as never;

  it('allows a matching role', () => {
    expect(guardWith([UserRole.ADMIN]).canActivate(withUser('admin'))).toBe(true);
  });

  it('denies a different role', () => {
    expect(guardWith([UserRole.ADMIN]).canActivate(withUser('student'))).toBe(false);
  });

  it('denies when there is no user on the request', () => {
    expect(guardWith([UserRole.ADMIN]).canActivate(withUser())).toBe(false);
  });

  it('allows any listed role when several are required', () => {
    const g = guardWith([UserRole.ADMIN, UserRole.FACULTY]);
    expect(g.canActivate(withUser('faculty'))).toBe(true);
    expect(g.canActivate(withUser('student'))).toBe(false);
  });

  it('denies when no roles are declared (fails closed)', () => {
    expect(guardWith(undefined).canActivate(withUser('student'))).toBe(false);
    expect(guardWith([]).canActivate(withUser('admin'))).toBe(false);
    expect(guardWith(undefined).canActivate(withUser())).toBe(false);
  });
});

describe('validateEnv', () => {
  const GOOD_SECRET = 'x'.repeat(48);
  const base = {
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    JWT_ACCESS_SECRET: GOOD_SECRET,
  };

  let warn: ReturnType<typeof vi.spyOn>;
  let error: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('returns the env unchanged when valid', () => {
    expect(validateEnv(base)).toBe(base);
  });

  it('throws naming a missing DATABASE_URL', () => {
    expect(() => validateEnv({ JWT_ACCESS_SECRET: GOOD_SECRET })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('throws naming a missing JWT_ACCESS_SECRET', () => {
    expect(() => validateEnv({ DATABASE_URL: base.DATABASE_URL })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
  });

  it('treats blank values as missing', () => {
    expect(() => validateEnv({ ...base, DATABASE_URL: '   ' })).toThrow(/DATABASE_URL/);
  });

  // KNOWN ISSUE -> deferred secrets phase: weak secrets only warn.
  it('KNOWN ISSUE: a short secret warns but does not throw', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'short' })).not.toThrow();
    expect(warn.mock.calls.some(([m]) => /JWT_ACCESS_SECRET is 5 chars/.test(String(m)))).toBe(
      true,
    );
  });

  it('KNOWN ISSUE: a placeholder secret logs an error but does not throw', () => {
    expect(() =>
      validateEnv({
        ...base,
        JWT_ACCESS_SECRET: 'dev-access-secret-change-me-in-production-xxxxxxxx',
      }),
    ).not.toThrow();
    expect(error).toHaveBeenCalled();
  });

  it('warns about production misconfiguration but still boots', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).not.toThrow();
    const messages = warn.mock.calls.map(([m]) => String(m)).join('\n');
    expect(messages).toMatch(/CORS_ORIGIN/);
    expect(messages).toMatch(/COOKIE_SECURE/);
    expect(messages).toMatch(/REDIS_URL/);
  });

  it('does not emit production warnings in development', () => {
    validateEnv({ ...base, NODE_ENV: 'development' });
    const messages = warn.mock.calls.map(([m]) => String(m)).join('\n');
    expect(messages).not.toMatch(/COOKIE_SECURE/);
  });
});
