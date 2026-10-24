import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phase 2.3: sitting the exam without a connection. (Harness copied from AttemptPage.autosave.spec.)
 * Phase 0 safety net for docs/IMPROVEMENT_PLAN.md items 2.9-2.11: the save,
 * offline, retry and leave behaviour of the student attempt page. The API client
 * and router are mocked, and the exam components are replaced by stubs that
 * expose the callbacks the page hands them (those components have their own
 * tests). "[KNOWN BUG -> plan X.Y]" tests use `it.fails`: they pass while the
 * bug exists and turn red once it is fixed — then switch them to plain `it`.
 */

const h = vi.hoisted(() => ({
  current: null,
  exam: { current: null },
  writing: { current: null },
  api: {
    fetchMe: vi.fn(),
    getAttempt: vi.fn(),
    getAttemptRemaining: vi.fn(),
    heartbeatAttempt: vi.fn(),
    autosaveAttemptAnswers: vi.fn(),
    autosaveAttemptEssay: vi.fn(),
    submitAttempt: vi.fn(),
    beaconLeaveAttempt: vi.fn(),
    logoutRequest: vi.fn(),
    startAttempt: vi.fn(),
    clearQueuedIntegrity: vi.fn(),
    replayQueuedIntegrity: vi.fn(),
    lateSyncAttempt: vi.fn(),
  },
}));

// Next returns a stable router/params across renders; the page's boot effect
// depends on them, so a fresh object per call would re-run it forever.
vi.mock('next/navigation', () => {
  const params = { id: 'att-1' };
  const router = { replace: vi.fn(), push: vi.fn() };
  return { useParams: () => params, useRouter: () => router };
});
vi.mock('@/lib/auth-client', () => h.api);
vi.mock('@/hooks/useAttemptIntegrity', () => ({ useAttemptIntegrity: () => undefined }));
vi.mock('@/components/exam/CbtExamView', () => ({
  default: (props) => {
    h.exam.current = props;
    return <div data-testid="status">{props.saveStatus}</div>;
  },
}));
vi.mock('@/components/writing/WritingCbtLayout', () => ({
  default: (props) => {
    h.writing.current = props;
    return <div data-testid="status">{props.saveStatus}</div>;
  },
}));

import StudentAttemptPage from '@/app/(portals)/student/attempts/[id]/page';

const readingAttempt = {
  id: 'att-1',
  status: 'in_progress',
  paperId: 'p1',
  serverDeadline: new Date(Date.now() + 3_600_000).toISOString(),
  answers: {},
  paper: { skill: 'reading', title: 'R', sections: [], paperQuestions: [] },
};
const writingAttempt = {
  ...readingAttempt,
  paper: { skill: 'writing', title: 'W', writingPrompts: [] },
  essays: { task1: '', task2: '' },
};

const answer = (id) => ({ primitive: 'radio_select', selected_option_id: id });
let online = true;
const setOnline = (value) => {
  online = value;
  window.dispatchEvent(new Event(value ? 'online' : 'offline'));
};
const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const flush = () => act(async () => { await Promise.resolve(); });
const status = () => screen.getByTestId('status').textContent;

async function mount(attempt = readingAttempt) {
  h.current = attempt;
  h.api.getAttempt.mockResolvedValue(attempt);
  render(<StudentAttemptPage />);
  await tick(0);
  await tick(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  online = true;
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  for (const fn of Object.values(h.api)) fn.mockReset();
  h.current = null;
  h.exam.current = null;
  h.writing.current = null;
  h.api.replayQueuedIntegrity.mockResolvedValue(undefined);
  h.api.fetchMe.mockResolvedValue({ role: 'student' });
  h.api.getAttemptRemaining.mockResolvedValue({ status: 'in_progress', serverDeadline: readingAttempt.serverDeadline });
  h.api.heartbeatAttempt.mockResolvedValue({ ok: true });
  h.api.autosaveAttemptAnswers.mockResolvedValue({});
  h.api.autosaveAttemptEssay.mockResolvedValue({});
  // The real API returns the whole attempt, not just the score fields.
  h.api.submitAttempt.mockImplementation(async () => ({
    ...(h.current ?? readingAttempt),
    status: 'submitted',
    rawScore: 1,
    maxScore: 1,
    bandScore: 5,
  }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});


const netErr = (msg = 'Failed to fetch') => Object.assign(new Error(msg), { network: true });
const journalKey = 'ielts_exam_journal:att-1';
const banner = () => screen.queryByTestId('connection-banner');
const overlay = () => screen.queryByTestId('submit-pending');
const stored = () => JSON.parse(localStorage.getItem(journalKey) || 'null');

beforeEach(() => {
  localStorage.clear();
  h.api.lateSyncAttempt.mockResolvedValue({ ok: true, accepted: 1, ignored: 0 });
});

describe('sitting the exam without a connection', () => {
  it('keeps every answer on the device first, whatever the network does', async () => {
    await mount();
    act(() => setOnline(false));
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    act(() => h.exam.current.onAnswerChange('q2', answer('B')));

    expect(Object.keys(stored().answers).sort()).toEqual(['q1', 'q2']);
    expect(stored().answers.q1.sent).toBe(false);
  });

  it('tells the student to keep going, and counts what is waiting', async () => {
    await mount();
    act(() => setOnline(false));
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900);

    expect(banner().textContent).toMatch(/connection lost/i);
    expect(banner().textContent).toMatch(/saved on this device/i);
    expect(banner().textContent).toMatch(/1/);
    expect(h.exam.current.readOnly).toBe(false); // still sitting the exam
  });

  it('a save that cannot reach the server counts as a dropped connection even if the browser says online', async () => {
    h.api.autosaveAttemptAnswers.mockRejectedValue(netErr());
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900);
    expect(banner()).not.toBeNull();
    expect(stored().answers.q1.sent).toBe(false);
  });

  it('sends everything when the connection returns and clears the banner', async () => {
    await mount();
    act(() => setOnline(false));
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    act(() => h.exam.current.onAnswerChange('q2', answer('B')));
    await tick(900);

    act(() => setOnline(true));
    await tick(0);

    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledWith('att-1', expect.arrayContaining([
      { questionId: 'q1', studentAnswer: answer('A') },
      { questionId: 'q2', studentAnswer: answer('B') },
    ]));
    expect(stored().answers.q1.sent).toBe(true);
    expect(banner()?.textContent ?? '').not.toMatch(/connection lost/i);
  });

  it('with a good connection it saves straight away and shows no banner', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900);
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(1);
    expect(stored().answers.q1.sent).toBe(true);
    expect(banner()).toBeNull();
  });

  it('essays typed offline are kept and sent later', async () => {
    await mount(writingAttempt);
    act(() => setOnline(false));
    act(() => h.writing.current.onEssayChange('task1', 'a long essay typed offline', 5));
    await tick(900);
    expect(stored().essays.task1.essayText).toBe('a long essay typed offline');

    act(() => setOnline(true));
    await tick(0);
    expect(h.api.autosaveAttemptEssay).toHaveBeenCalledWith('att-1', 'task1', 'a long essay typed offline', 5);
    expect(stored().essays.task1.sent).toBe(true);
  });

  it('after a crash (no leave was reported) the unsent answers come back and are sent', async () => {
    localStorage.setItem(journalKey, JSON.stringify({
      answers: { q7: { value: answer('C'), at: Date.now() - 5000, v: 1, sent: false } }, essays: {}, submitRequestedAt: null, touchedAt: Date.now(),
    }));
    await mount();
    expect(h.exam.current.initialAnswers.q7).toEqual(answer('C'));
    await tick(900);
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledWith('att-1', [{ questionId: 'q7', studentAnswer: answer('C') }]);
  });

  it('a journal that belongs to a finished attempt is discarded', async () => {
    localStorage.setItem(journalKey, JSON.stringify({ answers: { q1: { value: answer('A'), at: 1, v: 1, sent: false } }, essays: {}, submitRequestedAt: null }));
    await mount({ ...readingAttempt, status: 'submitted', rawScore: 1, maxScore: 2, bandScore: 5 });
    expect(localStorage.getItem(journalKey)).toBeNull();
  });
});

describe('submitting without a connection', () => {
  it('queues the submit, locks the exam and says it will be sent', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    act(() => setOnline(false));

    await act(async () => { await h.exam.current.onSubmitAttempt(); }); // resolves: it is queued, not lost

    expect(h.api.submitAttempt).not.toHaveBeenCalled();
    expect(overlay().textContent).toMatch(/sent automatically/i);
    expect(overlay().textContent).toMatch(/keep this page open/i);
    expect(stored().submitRequestedAt).not.toBeNull();
  });

  it('delivers the answers, then the submit, as soon as the connection returns, then shows the result', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    act(() => setOnline(false));
    await act(async () => { await h.exam.current.onSubmitAttempt(); });

    act(() => setOnline(true));
    await tick(0);
    await tick(6_000);

    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalled();
    expect(h.api.submitAttempt).toHaveBeenCalledTimes(1);
    expect(h.api.autosaveAttemptAnswers.mock.invocationCallOrder[0]).toBeLessThan(h.api.submitAttempt.mock.invocationCallOrder[0]);
    expect(overlay()).toBeNull();
    expect(h.exam.current.result).toMatchObject({ bandScore: 5 });
    expect(localStorage.getItem(journalKey)).toBeNull(); // nothing left to send
  });

  it('keeps trying while the connection is still bad', async () => {
    h.api.submitAttempt.mockRejectedValueOnce(netErr()).mockRejectedValueOnce(netErr());
    await mount();
    act(() => setOnline(false));
    await act(async () => { await h.exam.current.onSubmitAttempt(); });
    act(() => setOnline(true));
    await tick(20_000);
    expect(h.api.submitAttempt.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(h.exam.current.result).toMatchObject({ bandScore: 5 });
  });

  it('a queued submit that meets a 5xx from the server keeps waiting and tries again, instead of giving up', async () => {
    h.api.submitAttempt.mockRejectedValueOnce(Object.assign(new Error('Bad gateway'), { status: 502 }));
    await mount();
    act(() => setOnline(false));
    await act(async () => { await h.exam.current.onSubmitAttempt(); });
    act(() => setOnline(true));
    await tick(0);
    await tick(20_000);
    expect(h.api.submitAttempt.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(h.exam.current.result).toMatchObject({ bandScore: 5 });
    expect(overlay()).toBeNull();
  });

  it('a queued submit that is refused for a real reason (not the connection, not a 5xx) stops waiting', async () => {
    h.api.submitAttempt.mockRejectedValue(Object.assign(new Error('You cannot submit this'), { status: 403 }));
    await mount();
    act(() => setOnline(false));
    await act(async () => { await h.exam.current.onSubmitAttempt(); });
    act(() => setOnline(true));
    await tick(0);
    await tick(6_000);
    expect(overlay()).toBeNull();
    expect(h.exam.current.result).toBeNull();
    expect(stored().submitRequestedAt).toBeNull();
  });

  it('when the timer closed the attempt in the meantime, it sends what was captured for the server to accept', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    h.api.autosaveAttemptAnswers.mockRejectedValue(Object.assign(new Error('Attempt is no longer open for answers'), { status: 400 }));
    h.api.submitAttempt.mockRejectedValue(Object.assign(new Error('Attempt is no longer open for answers'), { status: 400 }));
    h.api.getAttempt.mockResolvedValue({ ...readingAttempt, status: 'auto_submitted', rawScore: 1, maxScore: 1, bandScore: 5 });
    act(() => setOnline(false));
    await act(async () => { await h.exam.current.onSubmitAttempt(); });
    act(() => setOnline(true));
    await tick(0);
    await tick(6_000);

    expect(h.api.lateSyncAttempt).toHaveBeenCalledTimes(1);
    const [id, body] = h.api.lateSyncAttempt.mock.calls[0];
    expect(id).toBe('att-1');
    expect(body.answers).toEqual([expect.objectContaining({ questionId: 'q1', studentAnswer: answer('A'), capturedAt: expect.any(String) })]);
    expect(overlay()).toBeNull();
    expect(h.exam.current.result).toMatchObject({ status: 'auto_submitted' });
  });

  it('a server refusal that is not about the connection is reported, not retried for ever', async () => {
    h.api.submitAttempt.mockRejectedValue(Object.assign(new Error('Something is wrong'), { status: 500 }));
    await mount();
    await expect(h.exam.current.onSubmitAttempt()).rejects.toThrow(/something is wrong/i);
    expect(overlay()).toBeNull();
  });

  it('an essay submit offline sends the essays captured, in the late sync if the timer already closed it', async () => {
    await mount(writingAttempt);
    act(() => h.writing.current.onEssayChange('task1', 'the whole essay', 3));
    h.api.autosaveAttemptEssay.mockRejectedValue(Object.assign(new Error('Attempt is no longer open for answers'), { status: 400 }));
    h.api.submitAttempt.mockRejectedValue(Object.assign(new Error('Attempt is no longer open for answers'), { status: 400 }));
    h.api.getAttempt.mockResolvedValue({ ...writingAttempt, status: 'auto_submitted' });
    act(() => setOnline(false));
    await act(async () => { await h.writing.current.onSubmitAttempt(); });
    act(() => setOnline(true));
    await tick(0);
    await tick(6_000);

    const body = h.api.lateSyncAttempt.mock.calls[0][1];
    expect(body.essays.task1).toMatchObject({ essayText: 'the whole essay', capturedAt: expect.any(String) });
  });
});

describe('the clock keeps running offline', () => {
  it('the answer time sent to the server is corrected by the clock offset learned while online', async () => {
    h.api.heartbeatAttempt.mockResolvedValue({ ok: true, serverNow: new Date(Date.now() + 60_000).toISOString() }); // device is 60 s behind
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    h.api.autosaveAttemptAnswers.mockRejectedValue(Object.assign(new Error('Attempt is no longer open for answers'), { status: 400 }));
    h.api.submitAttempt.mockRejectedValue(Object.assign(new Error('Attempt is no longer open for answers'), { status: 400 }));
    h.api.getAttempt.mockResolvedValue({ ...readingAttempt, status: 'auto_submitted', rawScore: 0, maxScore: 1, bandScore: 1 });
    await act(async () => { await h.exam.current.onSubmitAttempt(); });
    await tick(6_000);

    const capturedAt = Date.parse(h.api.lateSyncAttempt.mock.calls[0][1].answers[0].capturedAt);
    expect(capturedAt - Date.now()).toBeGreaterThan(50_000); // moved ahead by roughly the offset
  });
});

const leaveDialog = () => screen.queryByTestId('leave-confirm');
const press = (key, extra = {}) => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra })); });

describe('leaving the exam by mistake', () => {
  it('asks before the page is refreshed or closed', async () => {
    await mount();
    const event = new Event('beforeunload', { cancelable: true });
    act(() => { window.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
  });

  it('does not ask once the attempt is submitted', async () => {
    await mount();
    await act(async () => { await h.exam.current.onSubmitAttempt(); });
    const event = new Event('beforeunload', { cancelable: true });
    act(() => { window.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(false);
  });

  it('does not ask on a finished attempt that is only being looked at', async () => {
    await mount({ ...readingAttempt, status: 'submitted', rawScore: 1, maxScore: 2, bandScore: 5 });
    const event = new Event('beforeunload', { cancelable: true });
    act(() => { window.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(false);
  });

  it('the browser Back button opens a confirmation instead of leaving', async () => {
    await mount();
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(leaveDialog()).not.toBeNull();
    expect(leaveDialog().textContent).toMatch(/leave this exam/i);
    expect(leaveDialog().textContent).toMatch(/sitting ends/i);
    expect(h.api.beaconLeaveAttempt).not.toHaveBeenCalled();
  });

  it.each([
    ['F5', { key: 'F5' }],
    ['Ctrl+R', { key: 'r', ctrlKey: true }],
    ['Cmd+R', { key: 'r', metaKey: true }],
  ])('%s opens the confirmation instead of reloading', async (_name, keys) => {
    await mount();
    const event = new KeyboardEvent('keydown', { ...keys, bubbles: true, cancelable: true });
    act(() => { window.dispatchEvent(event); });
    expect(event.defaultPrevented).toBe(true);
    expect(leaveDialog()).not.toBeNull();
  });

  it('staying in the exam closes the confirmation and changes nothing', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    act(() => screen.getByRole('button', { name: /stay in the exam/i }).click());
    expect(leaveDialog()).toBeNull();
    expect(h.api.beaconLeaveAttempt).not.toHaveBeenCalled();
    expect(stored().answers.q1).toBeTruthy();
    expect(h.exam.current.readOnly).toBe(false);
  });

  it('leaving ends the sitting and wipes the copy on this device', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    act(() => screen.getByRole('button', { name: /leave and end my sitting/i }).click());

    expect(h.api.beaconLeaveAttempt).toHaveBeenCalledWith('att-1');
    expect(localStorage.getItem(journalKey)).toBeNull();
    const router = (await import('next/navigation')).useRouter();
    expect(router.replace).toHaveBeenCalledWith('/student');
    // and the page unmounting afterwards does not tell the server twice
    await tick(2000);
    expect(h.api.beaconLeaveAttempt).toHaveBeenCalledTimes(1);
  });

  it('warns more strongly when answers have not reached the server yet', async () => {
    await mount();
    act(() => setOnline(false));
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    act(() => { window.dispatchEvent(new PopStateEvent('popstate')); });
    expect(leaveDialog().textContent).toMatch(/not (yet )?reached the server|not been sent/i);
  });

  it('closing the page for real wipes the copy on this device too', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    expect(h.api.beaconLeaveAttempt).toHaveBeenCalledWith('att-1');
    expect(localStorage.getItem(journalKey)).toBeNull();
  });

  it('a cancelled "leave site?" prompt does not end the sitting (only the page really going away does)', async () => {
    await mount();
    act(() => { window.dispatchEvent(new Event('beforeunload', { cancelable: true })); });
    expect(h.api.beaconLeaveAttempt).not.toHaveBeenCalled();
  });
});
