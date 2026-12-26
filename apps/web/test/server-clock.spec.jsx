import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServerClock } from '@/lib/server-clock';
import ReadingCbtLayout from '@/components/reading/shell/ReadingCbtLayout';
import WritingCbtLayout from '@/components/writing/WritingCbtLayout';

/**
 * docs/IMPROVEMENT_PLAN.md 2.3. Offline, the exam is timed by the device. If that used the device's
 * calendar clock, setting it back would add time. The server clock counts elapsed time with the
 * browser's monotonic timer from the last moment the server told us the time, which changing the
 * system clock does not move.
 */
const NOW = new Date('2026-01-01T10:00:00.000Z');
const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW); localStorage.clear(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('createServerClock', () => {
  it('follows the device until the server has told it the time', () => {
    const clock = createServerClock();
    expect(Math.abs(clock.now() - Date.now())).toBeLessThan(50);
    expect(clock.hasAnchor()).toBe(false);
  });

  it('counts from the server time it was given', async () => {
    const clock = createServerClock();
    clock.note(NOW.getTime() + 60_000); // the device is a minute behind the server
    expect(clock.now()).toBe(NOW.getTime() + 60_000);
    await tick(5000);
    expect(clock.now()).toBe(NOW.getTime() + 65_000);
  });

  it('is not moved by changing the system clock', async () => {
    const clock = createServerClock();
    clock.note(NOW.getTime());
    await tick(10_000);
    vi.setSystemTime(new Date(NOW.getTime() - 30 * 60_000)); // someone sets the clock back half an hour
    await tick(5000);
    expect(clock.now()).toBe(NOW.getTime() + 15_000);
  });

  it('takes a newer server time when the connection is back', async () => {
    const clock = createServerClock();
    clock.note(NOW.getTime());
    await tick(20_000);
    clock.note(NOW.getTime() + 21_000);
    expect(clock.now()).toBe(NOW.getTime() + 21_000);
  });

  it('ignores a server time that is not a number', () => {
    const clock = createServerClock();
    clock.note(Number.NaN);
    expect(clock.hasAnchor()).toBe(false);
  });
});

describe('the exam screens count down on the server clock', () => {
  const sections = [{ id: 's1', orderIndex: 1, title: 'Passage One', passageText: '<p>Body.</p>' }];
  const questions = [{ orderIndex: 1, sectionId: 's1', questionId: 'q1', question: { id: 'q1', payload: { primitive: 'radio_select', prompt: 'Q', options: [{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }] } } }];
  const writingPrompts = [{ id: 'p1', taskType: 'task1', promptText: 'Describe.', orderIndex: 1 }, { id: 'p2', taskType: 'task2', promptText: 'Discuss.', orderIndex: 2 }];

  it('reading: setting the device clock back does not buy time', async () => {
    const clock = createServerClock();
    clock.note(NOW.getTime());
    const onSubmitAttempt = vi.fn().mockResolvedValue({});
    render(<ReadingCbtLayout sections={sections} questions={questions} durationMinutes={60} serverDeadline={new Date(NOW.getTime() + 8000).toISOString()} getNow={clock.now} onSubmitAttempt={onSubmitAttempt} />);

    await tick(3000);
    vi.setSystemTime(new Date(NOW.getTime() - 60 * 60_000)); // an hour back
    await tick(6000); // 9 s of real time have passed; the deadline was at 8 s

    expect(onSubmitAttempt).toHaveBeenCalled();
  });

  it('writing: the same', async () => {
    const clock = createServerClock();
    clock.note(NOW.getTime());
    const onSubmitAttempt = vi.fn().mockResolvedValue({});
    const { container } = render(<WritingCbtLayout attemptId="a1" paperTitle="W" writingPrompts={writingPrompts} serverDeadline={new Date(NOW.getTime() + 8000).toISOString()} getNow={clock.now} onSubmitAttempt={onSubmitAttempt} />);

    await tick(3000);
    vi.setSystemTime(new Date(NOW.getTime() - 60 * 60_000));
    await tick(6000);

    expect(onSubmitAttempt).toHaveBeenCalled();
    expect(container.querySelector('textarea').readOnly).toBe(true);
  });

  it('without the server clock they behave as before (the device clock)', async () => {
    const onSubmitAttempt = vi.fn().mockResolvedValue({});
    render(<ReadingCbtLayout sections={sections} questions={questions} durationMinutes={60} serverDeadline={new Date(NOW.getTime() + 8000).toISOString()} onSubmitAttempt={onSubmitAttempt} />);
    await tick(9000);
    expect(onSubmitAttempt).toHaveBeenCalled();
  });
});
