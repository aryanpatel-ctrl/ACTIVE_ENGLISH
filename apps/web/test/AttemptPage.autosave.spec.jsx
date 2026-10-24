import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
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
  localStorage.clear(); // the exam keeps its own copy of an attempt here (plan 2.3)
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

describe('attempt page: answer autosave', () => {
  it('loads the attempt and renders the exam', async () => {
    await mount();
    expect(h.exam.current).not.toBeNull();
    expect(h.api.getAttempt).toHaveBeenCalledWith('att-1');
  });

  it('saves a changed answer 800ms after the last change', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));

    await tick(700);
    expect(h.api.autosaveAttemptAnswers).not.toHaveBeenCalled();
    await tick(200);

    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(1);
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledWith('att-1', [
      { questionId: 'q1', studentAnswer: answer('A') },
    ]);
    expect(status()).toBe('Saved');
  });

  it('coalesces rapid changes into one request carrying the newest value', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(300);
    act(() => h.exam.current.onAnswerChange('q1', answer('B')));
    act(() => h.exam.current.onAnswerChange('q2', answer('A')));
    await tick(900);

    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(1);
    const sent = h.api.autosaveAttemptAnswers.mock.calls[0][1];
    expect(sent).toEqual(
      expect.arrayContaining([
        { questionId: 'q1', studentAnswer: answer('B') },
        { questionId: 'q2', studentAnswer: answer('A') },
      ]),
    );
    expect(sent).toHaveLength(2);
  });

  it('keeps a failed save pending, reports the error, and resends it with the next change', async () => {
    h.api.autosaveAttemptAnswers.mockRejectedValueOnce(new Error('Network down'));
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900);
    expect(status()).toBe('Network down');

    act(() => h.exam.current.onAnswerChange('q2', answer('B')));
    await tick(900);

    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(2);
    expect(h.api.autosaveAttemptAnswers.mock.calls[1][1]).toEqual(
      expect.arrayContaining([
        { questionId: 'q1', studentAnswer: answer('A') },
        { questionId: 'q2', studentAnswer: answer('B') },
      ]),
    );
  });

  it('does not let a failed save overwrite a newer answer for the same question', async () => {
    let rejectFirst;
    h.api.autosaveAttemptAnswers.mockImplementationOnce(
      () => new Promise((_, reject) => { rejectFirst = reject; }),
    );
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900); // request for A is now in flight
    act(() => h.exam.current.onAnswerChange('q1', answer('B'))); // newer answer
    await act(async () => { rejectFirst(new Error('boom')); });
    await tick(900);

    const last = h.api.autosaveAttemptAnswers.mock.calls.at(-1)[1];
    expect(last).toEqual([{ questionId: 'q1', studentAnswer: answer('B') }]);
  });

  it('retries a failed save on its own, without another edit', async () => {
    h.api.autosaveAttemptAnswers.mockRejectedValueOnce(new Error('Network down'));
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900);
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(1);

    await tick(30_000); // no edits, no events: the student is just reading

    expect(h.api.autosaveAttemptAnswers.mock.calls.length).toBeGreaterThan(1);
  });
});

describe('attempt page: offline and reconnect', () => {
  it('does not call the API while offline, and says so', async () => {
    await mount();
    act(() => setOnline(false));
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900);

    expect(h.api.autosaveAttemptAnswers).not.toHaveBeenCalled();
    expect(status()).toMatch(/offline/i);
  });

  it('sends the held-back answers as soon as the connection returns', async () => {
    await mount();
    act(() => setOnline(false));
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900);

    act(() => setOnline(true));
    await tick(0);

    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledWith('att-1', [
      { questionId: 'q1', studentAnswer: answer('A') },
    ]);
  });

  // Plan 2.3 (owner decision 2026-10-24): offline, a submit is kept on the device and delivered when the
  // connection returns, instead of being refused. See AttemptPage.offline.spec.jsx for the full behaviour.
  it('does not send a submit while offline; it waits for the connection', async () => {
    await mount();
    act(() => setOnline(false));

    // 'pending' tells the shell the submit was kept for later, so it must not mark itself submitted.
    await expect(h.exam.current.onSubmitAttempt()).resolves.toBe('pending');
    expect(h.api.submitAttempt).not.toHaveBeenCalled();
  });
});

describe('attempt page: submit', () => {
  it('flushes pending answers first, then submits, then shows the result', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));

    await act(async () => { await h.exam.current.onSubmitAttempt(); });

    const saveOrder = h.api.autosaveAttemptAnswers.mock.invocationCallOrder[0];
    const submitOrder = h.api.submitAttempt.mock.invocationCallOrder[0];
    expect(saveOrder).toBeLessThan(submitOrder);
    expect(h.exam.current.result).toMatchObject({ bandScore: 5, rawScore: 1 });
    expect(h.exam.current.readOnly).toBe(true);
  });

  it('locks the exam once a stored attempt is already finished', async () => {
    await mount({ ...readingAttempt, status: 'submitted', rawScore: 1, maxScore: 2, bandScore: 5 });
    expect(h.exam.current.readOnly).toBe(true);
    expect(h.exam.current.onAnswerChange).toBeNull();
    expect(h.exam.current.onSubmitAttempt).toBeNull();
  });
});

describe('attempt page: heartbeat and leaving', () => {
  it('sends a heartbeat on load and then every 20 seconds', async () => {
    await mount();
    expect(h.api.heartbeatAttempt).toHaveBeenCalledTimes(1);

    await tick(20_000);
    await tick(20_000);

    expect(h.api.heartbeatAttempt).toHaveBeenCalledTimes(3);
  });

  it('keeps going when a heartbeat fails', async () => {
    h.api.heartbeatAttempt.mockRejectedValue(new Error('flaky'));
    await mount();
    await tick(20_000);
    expect(h.api.heartbeatAttempt).toHaveBeenCalledTimes(2);
    expect(h.exam.current).not.toBeNull();
  });

  // KNOWN ISSUE -> plan 2.11: hiding the page abandons the sitting server-side.
  it('KNOWN ISSUE: pagehide tells the server the student left (which expires the attempt)', async () => {
    await mount();
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(h.api.beaconLeaveAttempt).toHaveBeenCalledWith('att-1');
  });

  it('does not report leaving after the attempt was submitted', async () => {
    await mount();
    await act(async () => { await h.exam.current.onSubmitAttempt(); });
    h.api.beaconLeaveAttempt.mockClear();

    act(() => window.dispatchEvent(new Event('pagehide')));

    expect(h.api.beaconLeaveAttempt).not.toHaveBeenCalled();
  });

  it('follows the server when it closes the attempt', async () => {
    await mount();
    h.api.getAttemptRemaining.mockResolvedValue({ status: 'auto_submitted', serverDeadline: readingAttempt.serverDeadline });
    h.api.getAttempt.mockResolvedValue({ ...readingAttempt, status: 'auto_submitted', rawScore: 0, maxScore: 1, bandScore: 1 });

    await tick(15_000);

    expect(h.exam.current.result).toMatchObject({ status: 'auto_submitted' });
    expect(h.exam.current.readOnly).toBe(true);
  });
});

describe('attempt page: essay autosave (writing)', () => {
  const type = (task, text) =>
    act(() => h.writing.current.onEssayChange(task, text, text.split(/\s+/).length));

  it('saves an essay 800ms after typing', async () => {
    await mount(writingAttempt);
    type('task1', 'My essay');
    await tick(900);

    expect(h.api.autosaveAttemptEssay).toHaveBeenCalledWith('att-1', 'task1', 'My essay', 2);
  });

  it('submits a writing attempt after flushing the essay', async () => {
    await mount(writingAttempt);
    type('task2', 'Some words here');

    await act(async () => { await h.writing.current.onSubmitAttempt(); });

    expect(h.api.autosaveAttemptEssay.mock.invocationCallOrder[0]).toBeLessThan(
      h.api.submitAttempt.mock.invocationCallOrder[0],
    );
  });

  it('a failed essay save does not overwrite newer typing', async () => {
    let rejectFirst;
    h.api.autosaveAttemptEssay.mockImplementationOnce(
      () => new Promise((_, reject) => { rejectFirst = reject; }),
    );
    await mount(writingAttempt);
    type('task1', 'first draft');
    await tick(900); // save of "first draft" in flight
    type('task1', 'first draft plus newer words'); // typed while it was in flight
    await act(async () => { rejectFirst(new Error('boom')); });

    act(() => setOnline(true)); // any later flush
    await tick(0);

    const last = h.api.autosaveAttemptEssay.mock.calls.at(-1);
    expect(last[2]).toBe('first draft plus newer words');
  });

  it('a failed Task 1 save is not dropped when Task 2 is edited', async () => {
    h.api.autosaveAttemptEssay.mockRejectedValue(new Error('Network down'));
    await mount(writingAttempt);
    type('task1', 'task one text');
    await tick(900); // fails, task 1 stays pending
    type('task2', 'task two text'); // single pending slot is replaced
    await tick(900);

    h.api.autosaveAttemptEssay.mockResolvedValue({});
    act(() => setOnline(true));
    await tick(0);
    await act(async () => { await h.writing.current.onSubmitAttempt(); });

    const sentTexts = h.api.autosaveAttemptEssay.mock.calls
      .filter((c, i) => i >= 2)
      .map((c) => c[2]);
    expect(sentTexts).toContain('task one text');
  });
});

describe('attempt page: retrying and ordering saves', () => {
  it('waits longer between repeated failures (2s, then 4s)', async () => {
    h.api.autosaveAttemptAnswers.mockRejectedValue(new Error('Network down'));
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    // t=800ms: the debounce fires, the first try fails
    await tick(900);
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(1);

    await tick(1_850); // t=2750ms: the 2s retry (due at 2800) has not fired yet
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(1);
    await tick(100); // t=2850ms: second try, which also fails
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(2);

    await tick(3_900); // t=6750ms: the 4s retry (due at 6800) has not fired yet
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(2);
    await tick(200); // t=6950ms: third try
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(3);
  });

  it('stops retrying once a save gets through, and resends exactly what was pending', async () => {
    h.api.autosaveAttemptAnswers.mockRejectedValueOnce(new Error('Network down'));
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900);
    await tick(2_100); // the retry succeeds

    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(2);
    expect(h.api.autosaveAttemptAnswers.mock.calls[1][1]).toEqual([
      { questionId: 'q1', studentAnswer: answer('A') },
    ]);
    expect(status()).toBe('Saved');

    await tick(60_000);
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(2); // nothing left to send
  });

  it('does not retry while offline, and sends as soon as the connection returns', async () => {
    h.api.autosaveAttemptAnswers.mockRejectedValueOnce(new Error('Network down'));
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900);
    act(() => setOnline(false));
    await tick(10_000);
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(1);

    act(() => setOnline(true));
    await tick(0);
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(2);
  });

  it('stops retrying when the page is closed', async () => {
    h.api.autosaveAttemptAnswers.mockRejectedValue(new Error('Network down'));
    const { unmount } = (await mount(), { unmount: () => cleanup() });
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(900);
    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(1);

    unmount();
    await tick(60_000);

    expect(h.api.autosaveAttemptAnswers).toHaveBeenCalledTimes(1);
  });

  it('never has two answer saves in flight at once, so an older one cannot land last', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const order = [];
    h.api.autosaveAttemptAnswers.mockImplementation(async (_id, payload) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      order.push(payload[0].studentAnswer.selected_option_id);
      await new Promise((r) => setTimeout(r, 500));
      inFlight -= 1;
      return {};
    });
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('A')));
    await tick(850); // first request starts
    act(() => h.exam.current.onAnswerChange('q1', answer('B'))); // typed while A is in flight
    await tick(850); // second flush fires while A is still in flight
    await tick(2_000);

    expect(maxInFlight).toBe(1);
    expect(order).toEqual(['A', 'B']); // sent in the order they were made
  });

  it('keeps Task 1 and Task 2 pending separately and saves both in one go', async () => {
    h.api.autosaveAttemptEssay.mockRejectedValue(new Error('Network down'));
    await mount(writingAttempt);
    act(() => h.writing.current.onEssayChange('task1', 'one', 1));
    await tick(900);
    act(() => h.writing.current.onEssayChange('task2', 'two', 1));
    await tick(900);

    h.api.autosaveAttemptEssay.mockReset();
    h.api.autosaveAttemptEssay.mockResolvedValue({});
    await tick(15_000); // the automatic retry

    const sent = h.api.autosaveAttemptEssay.mock.calls.map((c) => [c[1], c[2]]);
    expect(sent).toEqual(expect.arrayContaining([['task1', 'one'], ['task2', 'two']]));
    expect(status()).toBe('Saved');
  });
});

describe('attempt page: device clock that is wrong', () => {
  const MIN = 60_000;
  // What the exam screen counts down: the server deadline minus "now" on the server clock the page hands it.
  const remainingMs = (view = h.exam) => Date.parse(view.current.serverDeadline) - view.current.getNow();

  it('shows the full time when the device clock is 10 minutes behind the server', async () => {
    // The server's clock reads 10 minutes ahead of this device's, so a deadline
    // "1 hour from server-now" is 70 minutes away by the device's clock.
    const serverDeadline = new Date(Date.now() + 10 * MIN + 60 * MIN).toISOString();
    h.api.heartbeatAttempt.mockResolvedValue({ ok: true, serverNow: new Date(Date.now() + 10 * MIN).toISOString() });
    await mount({ ...readingAttempt, serverDeadline });

    expect(Math.abs(remainingMs() - 60 * MIN)).toBeLessThan(2_000);
  });

  it('shows the full time when the device clock is 10 minutes ahead of the server', async () => {
    const serverDeadline = new Date(Date.now() - 10 * MIN + 60 * MIN).toISOString();
    h.api.heartbeatAttempt.mockResolvedValue({ ok: true, serverNow: new Date(Date.now() - 10 * MIN).toISOString() });
    await mount({ ...readingAttempt, serverDeadline });

    expect(Math.abs(remainingMs() - 60 * MIN)).toBeLessThan(2_000);
  });

  it('also learns the offset from the status poll', async () => {
    const serverDeadline = new Date(Date.now() + 5 * MIN + 60 * MIN).toISOString();
    h.api.heartbeatAttempt.mockResolvedValue({ ok: true }); // no server time here
    // The server's clock keeps running, so its "now" is read when the poll is answered.
    h.api.getAttemptRemaining.mockImplementation(async () => ({
      status: 'in_progress',
      serverDeadline,
      serverNow: new Date(Date.now() + 5 * MIN).toISOString(),
    }));
    await mount({ ...readingAttempt, serverDeadline });
    expect(Math.abs(remainingMs() - 65 * MIN)).toBeLessThan(2_000); // not corrected yet

    await tick(15_000); // the poll runs

    expect(Math.abs(remainingMs() - (60 * MIN - 15_000))).toBeLessThan(2_000);
  });

  it('leaves the deadline alone when the clocks agree', async () => {
    const serverDeadline = new Date(Date.now() + 60 * MIN).toISOString();
    h.api.heartbeatAttempt.mockResolvedValue({ ok: true, serverNow: new Date(Date.now() + 200).toISOString() });
    await mount({ ...readingAttempt, serverDeadline });

    expect(h.exam.current.serverDeadline).toBe(serverDeadline);
  });

  it('ignores a missing or garbled server time', async () => {
    const serverDeadline = new Date(Date.now() + 60 * MIN).toISOString();
    h.api.heartbeatAttempt.mockResolvedValue({ ok: true, serverNow: 'not a date' });
    await mount({ ...readingAttempt, serverDeadline });

    expect(h.exam.current.serverDeadline).toBe(serverDeadline);
  });

  it('applies the correction to the writing exam too', async () => {
    const serverDeadline = new Date(Date.now() + 10 * MIN + 60 * MIN).toISOString();
    h.api.heartbeatAttempt.mockResolvedValue({ ok: true, serverNow: new Date(Date.now() + 10 * MIN).toISOString() });
    await mount({ ...writingAttempt, serverDeadline });

    expect(Math.abs(remainingMs(h.writing) - 60 * MIN)).toBeLessThan(2_000);
  });
});

describe('attempt page: answers the server cannot keep', () => {
  it('tells the student when some answers cannot be saved', async () => {
    h.api.autosaveAttemptAnswers.mockResolvedValue({ ok: true, ignoredQuestionIds: ['fake-live-5'] });
    await mount();
    act(() => h.exam.current.onAnswerChange('fake-live-5', answer('A')));
    await tick(900);

    expect(status()).toMatch(/cannot be saved/i);
    expect(status()).toMatch(/invigilator/i);
  });

  it('keeps showing the notice after later saves succeed', async () => {
    h.api.autosaveAttemptAnswers.mockResolvedValueOnce({ ok: true, ignoredQuestionIds: ['fake-live-5'] });
    await mount();
    act(() => h.exam.current.onAnswerChange('fake-live-5', answer('A')));
    await tick(900);
    h.api.autosaveAttemptAnswers.mockResolvedValue({ ok: true });
    act(() => h.exam.current.onAnswerChange('q1', answer('B')));
    await tick(900);

    expect(status()).toMatch(/^Saved/);
    expect(status()).toMatch(/cannot be saved/i);
  });

  it('shows nothing extra when every answer was kept', async () => {
    await mount();
    act(() => h.exam.current.onAnswerChange('q1', answer('B')));
    await tick(900);

    expect(status()).toBe('Saved');
  });
});
