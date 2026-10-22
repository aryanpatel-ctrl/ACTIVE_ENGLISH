import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  autosaveAttemptAnswers,
  autosaveAttemptEssay,
  beaconLeaveAttempt,
  getAdminOverview,
  getAttemptRemaining,
  heartbeatAttempt,
} from '@/lib/auth-client';

/**
 * docs/IMPROVEMENT_PLAN.md items 2.14 and 2.15: exam calls give up on a request
 * that never answers, a rejected CSRF token is renewed once instead of failing
 * every later save, and the leave beacon no longer puts the token in the URL.
 */

const json = (status, body = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

/** A fetch that never answers on its own, but honours the abort signal. */
function hangingFetch() {
  return vi.fn(
    (_url, init = {}) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          reject(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' }));
        });
      }),
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem('ielts_csrf', 'stored-token');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('exam calls give up on a request that never answers', () => {
  it.each([
    ['saving answers', () => autosaveAttemptAnswers('a1', []), 15_000],
    ['saving an essay', () => autosaveAttemptEssay('a1', 'task1', 'text', 1), 15_000],
    ['the heartbeat', () => heartbeatAttempt('a1'), 10_000],
    ['the status poll', () => getAttemptRemaining('a1'), 10_000],
  ])('%s fails after the limit', async (_name, call, limitMs) => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', hangingFetch());

    const outcome = call().then(() => 'resolved', (e) => e.message);
    await vi.advanceTimersByTimeAsync(limitMs - 100);
    let settled = false;
    outcome.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false); // still waiting just before the limit

    await vi.advanceTimersByTimeAsync(200);
    expect(await outcome).toMatch(/too long/i);
  });

  it('does not touch a request that answers in time', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => json(200, { ok: true })));

    await expect(heartbeatAttempt('a1')).resolves.toEqual({ ok: true });
    await vi.advanceTimersByTimeAsync(60_000); // the cleared timer must not fire later
  });

  it('other calls keep waiting as before (no limit)', async () => {
    vi.useFakeTimers();
    const fetchMock = hangingFetch();
    vi.stubGlobal('fetch', fetchMock);

    let settled = false;
    getAdminOverview().then(() => { settled = true; }, () => { settled = true; });
    await vi.advanceTimersByTimeAsync(120_000);

    expect(settled).toBe(false);
    expect(fetchMock.mock.calls[0][1].signal).toBeUndefined();
  });
});

describe('a rejected CSRF token is renewed once', () => {
  function csrfApi({ alwaysRejectCsrf = false, otherForbidden = false } = {}) {
    const state = { csrfFetches: 0, saves: [] };
    const fetchMock = vi.fn(async (url, init = {}) => {
      const path = String(url).replace(/^https?:\/\/[^/]+/, '');
      if (path === '/api/auth/csrf') {
        state.csrfFetches += 1;
        return json(200, { csrfToken: 'fresh-token' });
      }
      state.saves.push(init.headers['x-csrf-token']);
      if (otherForbidden) return json(403, { message: 'Forbidden resource' });
      if (alwaysRejectCsrf || init.headers['x-csrf-token'] !== 'fresh-token') {
        return json(403, { message: 'CSRF token missing or invalid' });
      }
      return json(200, { ok: true });
    });
    return { state, fetchMock };
  }

  it('fetches a fresh token and the save then succeeds', async () => {
    const api = csrfApi();
    vi.stubGlobal('fetch', api.fetchMock);

    await expect(autosaveAttemptAnswers('a1', [])).resolves.toEqual({ ok: true });

    expect(api.state.csrfFetches).toBe(1);
    expect(api.state.saves).toEqual(['stored-token', 'fresh-token']);
    expect(sessionStorage.getItem('ielts_csrf')).toBe('fresh-token');
  });

  it('tries only once: a token that is still rejected fails with the server message', async () => {
    const api = csrfApi({ alwaysRejectCsrf: true });
    vi.stubGlobal('fetch', api.fetchMock);

    await expect(autosaveAttemptAnswers('a1', [])).rejects.toThrow(/CSRF/);
    expect(api.state.saves).toHaveLength(2);
  });

  it('does not retry a 403 that is not about CSRF', async () => {
    const api = csrfApi({ otherForbidden: true });
    vi.stubGlobal('fetch', api.fetchMock);

    await expect(autosaveAttemptAnswers('a1', [])).rejects.toThrow('Forbidden resource');
    expect(api.state.saves).toHaveLength(1);
    expect(api.state.csrfFetches).toBe(0);
  });
});

describe('leave beacon', () => {
  it('goes to the leave route without the CSRF token in the URL', () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, sendBeacon });

    beaconLeaveAttempt('attempt-1');

    expect(sendBeacon).toHaveBeenCalledTimes(1);
    const url = sendBeacon.mock.calls[0][0];
    expect(url).toMatch(/\/api\/attempts\/attempt-1\/leave$/);
    expect(url).not.toMatch(/csrf|stored-token/i);
  });

  it('sends the token in the body, which the server now requires on this route', async () => {
    const sendBeacon = vi.fn(() => true);
    vi.stubGlobal('navigator', { ...navigator, sendBeacon });

    beaconLeaveAttempt('attempt-1');

    const blob = sendBeacon.mock.calls[0][1];
    expect(JSON.parse(await blob.text())).toEqual({ csrf: 'stored-token' });
  });

  it('does nothing without an attempt id', () => {
    const sendBeacon = vi.fn();
    vi.stubGlobal('navigator', { ...navigator, sendBeacon });

    beaconLeaveAttempt('');

    expect(sendBeacon).not.toHaveBeenCalled();
  });
});
