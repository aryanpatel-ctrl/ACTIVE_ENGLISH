import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { logoutRequest, storeAuth } from '@/lib/auth-client';

/** Logout carries the CSRF token like every other write, so another website cannot end a session. */
const calls = [];
beforeEach(() => {
  calls.length = 0;
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

describe('logoutRequest', () => {
  it('sends the CSRF token, then clears the signed-in user', async () => {
    storeAuth({ user: { id: 'u1' }, csrfToken: 'tok-1' });
    vi.stubGlobal('fetch', vi.fn(async (url, init) => { calls.push({ url, headers: init?.headers }); return json({}); }));
    await logoutRequest();
    const logout = calls.find((c) => String(c.url).endsWith('/api/auth/logout'));
    expect(logout.headers['x-csrf-token']).toBe('tok-1');
    expect(localStorage.getItem('ielts_auth_user')).toBeNull();
  });

  it('fetches a token first when there is none stored', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push({ url: String(url), headers: init?.headers });
      return String(url).endsWith('/api/auth/csrf') ? json({ csrfToken: 'fresh' }) : json({});
    }));
    await logoutRequest();
    expect(calls[0].url).toMatch(/\/api\/auth\/csrf$/);
    expect(calls.find((c) => c.url.endsWith('/api/auth/logout')).headers['x-csrf-token']).toBe('fresh');
  });

  it('on a refusal (stale token) fetches a new token and tries once more', async () => {
    storeAuth({ user: { id: 'u1' }, csrfToken: 'stale' });
    let logoutTries = 0;
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      const target = String(url);
      calls.push({ url: target, headers: init?.headers });
      if (target.endsWith('/api/auth/csrf')) return json({ csrfToken: 'renewed' });
      logoutTries += 1;
      return logoutTries === 1 ? json({}, 403) : json({});
    }));
    await logoutRequest();
    const tries = calls.filter((c) => c.url.endsWith('/api/auth/logout'));
    expect(tries.map((t) => t.headers['x-csrf-token'])).toEqual(['stale', 'renewed']);
  });

  it('still clears the user when the network is down', async () => {
    storeAuth({ user: { id: 'u1' }, csrfToken: 'tok' });
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    await logoutRequest();
    expect(localStorage.getItem('ielts_auth_user')).toBeNull();
  });
});
