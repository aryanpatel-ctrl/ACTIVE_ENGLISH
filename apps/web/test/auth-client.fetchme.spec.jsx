import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAuth, fetchMe } from '@/lib/auth-client';

/** docs/IMPROVEMENT_PLAN.md 5.17: the shell and the page both ask who is signed in; one request serves both. */
const reply = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });
let fetchMock;
beforeEach(() => { vi.useFakeTimers(); fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock); sessionStorage.clear(); clearAuth(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('fetchMe', () => {
  it('shares one request between callers that ask at the same time', async () => {
    fetchMock.mockResolvedValue(reply(200, { id: 'u1', role: 'student', csrfToken: 't' }));
    const [a, b, c] = await Promise.all([fetchMe(), fetchMe(), fetchMe()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(a.id).toBe('u1'); expect(b.id).toBe('u1'); expect(c.id).toBe('u1');
  });

  it('reuses the answer for a few seconds, then asks again', async () => {
    fetchMock.mockResolvedValue(reply(200, { id: 'u1', role: 'student', csrfToken: 't' }));
    await fetchMe();
    await fetchMe();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(6000);
    await fetchMe();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('forgets the answer when the user signs out, so the next person is not served the last one', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: 'u1', role: 'student' })).mockResolvedValueOnce(reply(200, { id: 'u2', role: 'faculty' }));
    expect((await fetchMe()).id).toBe('u1');
    clearAuth();
    expect((await fetchMe()).id).toBe('u2');
  });

  it('does not keep a failure: the next call tries again', async () => {
    fetchMock.mockResolvedValueOnce(reply(500)).mockResolvedValueOnce(reply(200, { id: 'u1', role: 'student' }));
    await expect(fetchMe()).rejects.toThrow();
    await expect(fetchMe()).resolves.toMatchObject({ id: 'u1' });
  });
});
