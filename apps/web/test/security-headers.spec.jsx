import { describe, expect, it } from 'vitest';
import nextConfig from '../next.config.mjs';
import { safeNotificationLink } from '@/lib/safe-link';

/** docs/IMPROVEMENT_PLAN.md 4.19 */
describe('security headers', () => {
  it('are set on every route', async () => {
    const rules = await nextConfig.headers();
    const all = rules.find((r) => r.source === '/:path*');
    expect(all).toBeTruthy();
    const h = Object.fromEntries(all.headers.map((x) => [x.key.toLowerCase(), x.value]));
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('SAMEORIGIN');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(h['permissions-policy']).toContain('camera=()');
  });

  it('ships the CSP as report-only first, so it cannot break a page', async () => {
    const rules = await nextConfig.headers();
    const keys = rules.flatMap((r) => r.headers.map((x) => x.key.toLowerCase()));
    expect(keys).toContain('content-security-policy-report-only');
    expect(keys).not.toContain('content-security-policy');
    const csp = rules.flatMap((r) => r.headers).find((x) => x.key.toLowerCase() === 'content-security-policy-report-only').value;
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'self'");
    expect(csp).toContain('https://res.cloudinary.com');
  });
});

describe('notification links', () => {
  it.each(['/student/results', '/student/results?x=1#a', '/student/attempts/abc'])('allows the in-app path %s', (u) => {
    expect(safeNotificationLink(u)).toBe(u);
  });
  it.each([
    'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,hi', '//evil.example/x', 'https://evil.example/x',
    '/\\evil.example', 'http://localhost:3000/ok-but-absolute', '', null, undefined, 42,
  ])('refuses %s', (u) => {
    expect(safeNotificationLink(u)).toBeNull();
  });
});
