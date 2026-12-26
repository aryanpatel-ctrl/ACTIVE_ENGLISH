import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proxy } from '@/proxy';

/**
 * docs/IMPROVEMENT_PLAN.md 4.17. The proxy used to send every new visitor's IP to Telegram and to a
 * third-party geolocation service whenever the bot variables were present, and it set a cookie on
 * the page response (which makes the page uncacheable). It is now off unless VISITOR_ALERTS=on.
 */
const page = () => ({
  method: 'GET',
  nextUrl: { pathname: '/login' },
  headers: new Headers({ 'x-forwarded-for': '203.0.113.5' }),
  cookies: { get: () => undefined },
});

beforeEach(() => {
  vi.stubEnv('TELEGRAM_BOT_TOKEN', 'bot-token');
  vi.stubEnv('TELEGRAM_CHAT_ID', '123');
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ success: false }), text: async () => '' })));
});
afterEach(() => vi.unstubAllEnvs());

describe('visitor alerts', () => {
  it('send nothing and set no cookie by default, even when the bot variables are present', () => {
    const waitUntil = vi.fn();
    const res = proxy(page(), { waitUntil });
    expect(waitUntil).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  it('are still available when switched on explicitly', () => {
    vi.stubEnv('VISITOR_ALERTS', 'on');
    const waitUntil = vi.fn();
    const res = proxy(page(), { waitUntil });
    expect(waitUntil).toHaveBeenCalledTimes(1);
    expect(res.headers.get('set-cookie')).toContain('demo_alert_sent=1');
  });
});
