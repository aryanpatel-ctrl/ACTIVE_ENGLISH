import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { autosaveAttemptAnswers, lateSyncAttempt } from '@/lib/auth-client';

/** docs/IMPROVEMENT_PLAN.md 2.3: the exam must tell "no connection" from "the server said no". */
const json = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });
beforeEach(() => sessionStorage.setItem('ielts_csrf', 'tok'));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('errors from exam calls', () => {
  it('a request that cannot reach the server is marked as a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    const err = await autosaveAttemptAnswers('a1', []).catch((e) => e);
    expect(err.network).toBe(true);
  });

  it('a request that times out is marked as a network failure', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_u, init = {}) => new Promise((_r, reject) => {
      init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    })));
    const outcome = autosaveAttemptAnswers('a1', []).catch((e) => e);
    await vi.advanceTimersByTimeAsync(16_000);
    expect((await outcome).network).toBe(true);
  });

  it('a server refusal carries its status and is not a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(400, { message: 'Attempt is no longer open for answers' })));
    const err = await autosaveAttemptAnswers('a1', []).catch((e) => e);
    expect(err.status).toBe(400);
    expect(err.network).toBeFalsy();
    expect(err.message).toMatch(/no longer open/);
  });
});

describe('lateSyncAttempt', () => {
  it('posts the captured answers and essays to the late-sync route', async () => {
    const fetchMock = vi.fn(async () => json(200, { ok: true, accepted: 2, ignored: 0 }));
    vi.stubGlobal('fetch', fetchMock);
    const answers = [{ questionId: 'q1', studentAnswer: { primitive: 'radio_select', selected_option_id: 'B' }, capturedAt: '2026-10-24T10:00:00.000Z' }];
    await expect(lateSyncAttempt('a1', { answers })).resolves.toMatchObject({ accepted: 2 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/attempts\/a1\/late-sync$/);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({ answers });
  });
});
