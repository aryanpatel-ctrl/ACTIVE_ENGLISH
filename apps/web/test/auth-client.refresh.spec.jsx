import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAdminOverview } from '@/lib/auth-client';

/**
 * Phase 0 safety net for docs/IMPROVEMENT_PLAN.md item 2.7.
 *
 * The API rotates refresh tokens (single use), so when several requests hit a
 * 401 at the same moment, only ONE refresh may be sent and every caller must
 * share its result. Tests tagged "[KNOWN BUG -> plan X.Y]" use `it.fails`: they
 * pass while the bug exists and turn red once it is fixed — then switch them
 * to plain `it`.
 */

function jsonResponse(status, body = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

/** A tiny fake API: protected route needs a refresh, refresh tokens are single-use. */
function fakeApi({ refreshWorks = true } = {}) {
  const state = { refreshCalls: 0, refreshed: false, refreshUsed: false, calls: [] };
  const fetchMock = vi.fn(async (url, init = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '');
    state.calls.push({ path, method: init.method || 'GET', headers: init.headers });

    if (path === '/api/auth/csrf') return jsonResponse(200, { csrfToken: 'csrf-1' });
    if (path === '/api/auth/refresh') {
      state.refreshCalls += 1;
      if (!refreshWorks || state.refreshUsed) return jsonResponse(401, { message: 'Invalid refresh token' });
      state.refreshUsed = true;
      state.refreshed = true;
      return jsonResponse(200, { user: { id: 'u1', role: 'student' }, csrfToken: 'csrf-2' });
    }
    if (path === '/api/admin/overview') {
      return state.refreshed ? jsonResponse(200, { ok: true }) : jsonResponse(401, { message: 'Unauthorized' });
    }
    return jsonResponse(404, { message: 'not found' });
  });
  return { state, fetchMock };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('auth-client apiFetch', () => {
  it('sends credentials and the CSRF header, fetching a CSRF token first if none is stored', async () => {
    const api = fakeApi();
    api.state.refreshed = true; // session is already valid
    vi.stubGlobal('fetch', api.fetchMock);

    await expect(getAdminOverview()).resolves.toEqual({ ok: true });

    const paths = api.state.calls.map((c) => c.path);
    expect(paths).toEqual(['/api/auth/csrf', '/api/admin/overview']);
    const call = api.fetchMock.mock.calls[1];
    expect(call[1].credentials).toBe('include');
    expect(call[1].headers['x-csrf-token']).toBe('csrf-1');
  });

  it('reuses the stored CSRF token without another round trip', async () => {
    sessionStorage.setItem('ielts_csrf', 'stored-token');
    const api = fakeApi();
    api.state.refreshed = true;
    vi.stubGlobal('fetch', api.fetchMock);

    await getAdminOverview();

    expect(api.state.calls.map((c) => c.path)).toEqual(['/api/admin/overview']);
    expect(api.fetchMock.mock.calls[0][1].headers['x-csrf-token']).toBe('stored-token');
  });

  it('refreshes once on a 401 and retries the original request', async () => {
    sessionStorage.setItem('ielts_csrf', 'stored-token');
    const api = fakeApi();
    vi.stubGlobal('fetch', api.fetchMock);

    await expect(getAdminOverview()).resolves.toEqual({ ok: true });

    expect(api.state.refreshCalls).toBe(1);
    expect(api.state.calls.map((c) => c.path)).toEqual([
      '/api/admin/overview',
      '/api/auth/refresh',
      '/api/admin/overview',
    ]);
  });

  it('adopts the rotated CSRF token returned by a refresh', async () => {
    sessionStorage.setItem('ielts_csrf', 'stored-token');
    const api = fakeApi();
    vi.stubGlobal('fetch', api.fetchMock);

    await getAdminOverview();

    expect(sessionStorage.getItem('ielts_csrf')).toBe('csrf-2');
  });

  it('clears stored auth and reports "Session expired" when the refresh fails', async () => {
    sessionStorage.setItem('ielts_csrf', 'stored-token');
    localStorage.setItem('ielts_auth_user', JSON.stringify({ id: 'u1' }));
    const api = fakeApi({ refreshWorks: false });
    vi.stubGlobal('fetch', api.fetchMock);

    await expect(getAdminOverview()).rejects.toThrow('Session expired');

    expect(localStorage.getItem('ielts_auth_user')).toBeNull();
    expect(sessionStorage.getItem('ielts_csrf')).toBeNull();
  });

  it('does not loop: a second 401 after a successful refresh is not retried again', async () => {
    sessionStorage.setItem('ielts_csrf', 'stored-token');
    const fetchMock = vi.fn(async (url) => {
      const path = String(url).replace(/^https?:\/\/[^/]+/, '');
      if (path === '/api/auth/refresh') return jsonResponse(200, { csrfToken: 'x' });
      return jsonResponse(401, { message: 'still unauthorized' });
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(getAdminOverview()).rejects.toThrow('still unauthorized');
    expect(fetchMock.mock.calls.filter(([u]) => String(u).endsWith('/api/auth/refresh'))).toHaveLength(1);
  });

  it('surfaces the server message for other errors', async () => {
    sessionStorage.setItem('ielts_csrf', 'stored-token');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(400, { message: ['a is required', 'b is invalid'] })),
    );

    await expect(getAdminOverview()).rejects.toThrow('a is required, b is invalid');
  });
});

describe('auth-client concurrent refresh', () => {
  it('simultaneous 401s share one refresh and all succeed', async () => {
    sessionStorage.setItem('ielts_csrf', 'stored-token');
    const api = fakeApi();
    vi.stubGlobal('fetch', api.fetchMock);

    // heartbeat + poll + autosave all expiring together at the 15-minute mark
    const results = await Promise.allSettled([
      getAdminOverview(),
      getAdminOverview(),
      getAdminOverview(),
    ]);

    expect(api.state.refreshCalls).toBe(1);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'fulfilled', 'fulfilled']);
  });

  it('when the shared refresh fails, every caller fails together after one attempt', async () => {
    sessionStorage.setItem('ielts_csrf', 'stored-token');
    localStorage.setItem('ielts_auth_user', JSON.stringify({ id: 'u1' }));
    const api = fakeApi({ refreshWorks: false });
    vi.stubGlobal('fetch', api.fetchMock);

    const results = await Promise.allSettled([getAdminOverview(), getAdminOverview(), getAdminOverview()]);

    expect(api.state.refreshCalls).toBe(1);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected', 'rejected']);
    expect(localStorage.getItem('ielts_auth_user')).toBeNull();
  });

  it('a later expiry starts a fresh refresh (the shared one does not stick)', async () => {
    sessionStorage.setItem('ielts_csrf', 'stored-token');
    const api = fakeApi();
    vi.stubGlobal('fetch', api.fetchMock);

    await getAdminOverview();
    expect(api.state.refreshCalls).toBe(1);

    // Fifteen minutes later the new login expires too.
    api.state.refreshed = false;
    api.state.refreshUsed = false;
    await getAdminOverview();

    expect(api.state.refreshCalls).toBe(2);
  });

  it('a request that only gets its 401 after the refresh finished retries instead of refreshing again', async () => {
    sessionStorage.setItem('ielts_csrf', 'stored-token');
    const api = fakeApi();
    let releaseSlow;
    const slowGate = new Promise((resolve) => { releaseSlow = resolve; });
    let overviewCalls = 0;
    vi.stubGlobal('fetch', vi.fn(async (url, init = {}) => {
      const path = String(url).replace(/^https?:\/\/[^/]+/, '');
      if (path === '/api/admin/overview') {
        overviewCalls += 1;
        if (overviewCalls === 2) {
          // The slow request left before the refresh and is answered after it:
          // a stale 401 for the old login.
          await slowGate;
          return jsonResponse(401, { message: 'Unauthorized' });
        }
      }
      return api.fetchMock(url, init);
    }));

    const fast = getAdminOverview();
    const slow = getAdminOverview();
    await fast; // the refresh has happened by now
    releaseSlow();
    await expect(slow).resolves.toEqual({ ok: true });

    expect(api.state.refreshCalls).toBe(1);
  });
});
