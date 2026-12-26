import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearQueuedIntegrity, logAttemptIntegrityEvent, replayQueuedIntegrity } from '@/lib/auth-client';
import { pruneJournals } from '@/lib/exam-journal';
import { serverClock } from '@/lib/server-clock';

/**
 * docs/IMPROVEMENT_PLAN.md 2.3. Tab switches and copy/paste attempts are logged for staff. Offline they
 * used to vanish; now they wait on the device and are sent, marked as offline, when the connection returns.
 */
const json = (status, body = {}) => ({ ok: status < 400, status, json: async () => body });
const KEY = 'ielts_exam_integrity:att-1';
const queued = () => JSON.parse(localStorage.getItem(KEY) || '{"events":[]}').events;
let fetchMock;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem('ielts_csrf', 'tok');
  serverClock.reset();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const bodyOf = (call) => JSON.parse(call[1].body);

describe('integrity events without a connection', () => {
  it('are kept on the device, marked offline, with when they happened', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await logAttemptIntegrityEvent('att-1', 'visibility_hidden', {}).catch(() => {});
    expect(queued()).toHaveLength(1);
    expect(queued()[0]).toMatchObject({ eventType: 'visibility_hidden', metadata: { offline: true, occurredAt: expect.any(String) } });
  });

  it('are sent, in order, once the connection is back', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await logAttemptIntegrityEvent('att-1', 'visibility_hidden', {}).catch(() => {});
    await logAttemptIntegrityEvent('att-1', 'window_blur', {}).catch(() => {});
    await logAttemptIntegrityEvent('att-1', 'copy_attempt', { length: 4 }).catch(() => {});

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(json(201, { ok: true, leaveCount: 2 }));
    await replayQueuedIntegrity('att-1');

    const sent = fetchMock.mock.calls.filter((c) => /integrity/.test(String(c[0]))).map(bodyOf);
    expect(sent.map((e) => e.eventType)).toEqual(['visibility_hidden', 'window_blur', 'copy_attempt']);
    expect(sent.every((e) => e.metadata.offline === true)).toBe(true);
    expect(queued()).toHaveLength(0);
  });

  it('a live event that gets through also sends what was waiting', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await logAttemptIntegrityEvent('att-1', 'window_blur', {}).catch(() => {});
    fetchMock.mockResolvedValue(json(201, { ok: true, leaveCount: 1 }));
    await logAttemptIntegrityEvent('att-1', 'window_focus', {});
    await vi.waitFor(() => expect(queued()).toHaveLength(0));
    expect(fetchMock.mock.calls.filter((c) => /integrity/.test(String(c[0]))).length).toBe(3);
  });

  it('stops replaying at the first failure and keeps the rest', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await logAttemptIntegrityEvent('att-1', 'visibility_hidden', {}).catch(() => {});
    await logAttemptIntegrityEvent('att-1', 'window_blur', {}).catch(() => {});
    await replayQueuedIntegrity('att-1');
    expect(queued()).toHaveLength(2);
  });

  it('drops the waiting events when the server says the attempt is closed', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await logAttemptIntegrityEvent('att-1', 'window_blur', {}).catch(() => {});
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(json(400, { message: 'Attempt is no longer open for answers' }));
    await replayQueuedIntegrity('att-1');
    expect(queued()).toHaveLength(0);
  });

  it('keeps at most 200', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    for (let i = 0; i < 230; i += 1) await logAttemptIntegrityEvent('att-1', 'window_blur', {}).catch(() => {});
    expect(queued()).toHaveLength(200);
  });

  it('are removed with the rest of the sitting, and stale ones are pruned', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await logAttemptIntegrityEvent('att-1', 'window_blur', {}).catch(() => {});
    clearQueuedIntegrity('att-1');
    expect(localStorage.getItem(KEY)).toBeNull();

    await logAttemptIntegrityEvent('att-1', 'window_blur', {}).catch(() => {});
    const stored = JSON.parse(localStorage.getItem(KEY));
    stored.touchedAt = Date.now() - 25 * 3_600_000;
    localStorage.setItem(KEY, JSON.stringify(stored));
    pruneJournals();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('events sent live are not queued', async () => {
    fetchMock.mockResolvedValue(json(201, { ok: true, leaveCount: 1 }));
    await logAttemptIntegrityEvent('att-1', 'window_blur', {});
    expect(queued()).toHaveLength(0);
  });
});
