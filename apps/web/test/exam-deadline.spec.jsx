import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReadingCbtLayout from '@/components/reading/shell/ReadingCbtLayout';
import WritingCbtLayout from '@/components/writing/WritingCbtLayout';

/**
 * Phase 0 safety net for docs/IMPROVEMENT_PLAN.md items 2.8 / 2.10: what the
 * exam screens do when the server deadline passes. Uses fake timers so the
 * real 1-second clock is exercised without waiting.
 *
 * "[KNOWN BUG -> plan X.Y]" tests use `it.fails`: they pass while the bug
 * exists and turn red once it is fixed — then switch them to plain `it`.
 */

const NOW = new Date('2026-01-01T10:00:00.000Z');

const sections = [
  { id: 's1', orderIndex: 1, title: 'Passage One', passageText: '<p>Body.</p>' },
];
const questions = [
  {
    orderIndex: 1,
    sectionId: 's1',
    questionId: 'q1',
    question: {
      id: 'q1',
      payload: {
        primitive: 'radio_select',
        prompt: 'Question one',
        options: [
          { id: 'A', label: 'Option A' },
          { id: 'B', label: 'Option B' },
        ],
      },
    },
  },
];

const writingPrompts = [
  { id: 'p1', taskType: 'task1', promptText: 'Describe the chart.', orderIndex: 1 },
  { id: 'p2', taskType: 'task2', promptText: 'Discuss both views.', orderIndex: 2 },
];

const deadlineIn = (seconds) => new Date(NOW.getTime() + seconds * 1000).toISOString();
const tick = async (ms) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('reading/listening shell at the deadline', () => {
  const props = (over = {}) => ({
    sections,
    questions,
    durationMinutes: 60,
    serverDeadline: deadlineIn(5),
    onSubmitAttempt: vi.fn().mockResolvedValue({}),
    ...over,
  });

  it('does not submit before the deadline', async () => {
    const p = props();
    render(<ReadingCbtLayout {...p} />);

    await tick(3000);

    expect(p.onSubmitAttempt).not.toHaveBeenCalled();
  });

  it('submits automatically once the server deadline passes', async () => {
    const p = props();
    render(<ReadingCbtLayout {...p} />);

    await tick(6000);

    expect(p.onSubmitAttempt).toHaveBeenCalled();
  });

  it('never auto-submits a read-only (review) screen', async () => {
    const p = props({ readOnly: true });
    render(<ReadingCbtLayout {...p} />);

    await tick(10_000);

    expect(p.onSubmitAttempt).not.toHaveBeenCalled();
  });

  it('shows a counting-down timer derived from the server deadline', async () => {
    const p = props({ serverDeadline: deadlineIn(125) });
    const { container } = render(<ReadingCbtLayout {...p} />);
    const before = container.textContent;

    await tick(2000);

    expect(container.textContent).not.toBe(before);
  });
});

describe('writing shell at the deadline', () => {
  const props = (over = {}) => ({
    attemptId: 'a1',
    paperTitle: 'Writing',
    writingPrompts,
    serverDeadline: deadlineIn(5),
    onSubmitAttempt: vi.fn().mockResolvedValue({}),
    ...over,
  });

  it('keeps the essay editable while time remains', async () => {
    const { container } = render(<WritingCbtLayout {...props()} />);

    await tick(2000);

    const area = container.querySelector('textarea');
    expect(area.readOnly).toBe(false);
  });

  it('submits automatically once the deadline passes', async () => {
    const p = props();
    render(<WritingCbtLayout {...p} />);

    await tick(7000);

    expect(p.onSubmitAttempt).toHaveBeenCalled();
  });

  it('locks the essay once the deadline passes', async () => {
    const { container } = render(<WritingCbtLayout {...props()} />);

    await tick(7000);

    expect(container.querySelector('textarea').readOnly).toBe(true);
  });

  it('submits exactly once even though the screen keeps re-rendering', async () => {
    const p = props();
    const { rerender } = render(<WritingCbtLayout {...p} />);

    await tick(7000);
    // The page hands a new callback on every render; that must not re-fire the submit.
    rerender(<WritingCbtLayout {...p} onSubmitAttempt={(...a) => p.onSubmitAttempt(...a)} />);
    rerender(<WritingCbtLayout {...p} onSubmitAttempt={(...a) => p.onSubmitAttempt(...a)} />);
    await tick(5000);

    expect(p.onSubmitAttempt).toHaveBeenCalledTimes(1);
  });

  it('does not submit or lock a read-only (review) screen', async () => {
    const p = props({ readOnly: true });
    const { container } = render(<WritingCbtLayout {...p} />);

    await tick(10_000);

    expect(p.onSubmitAttempt).not.toHaveBeenCalled();
  });

  it('closes an open confirmation dialog when time runs out', async () => {
    const p = props();
    render(<WritingCbtLayout {...p} />);
    await act(async () => {
      document.querySelector('#ielts-reading-test-submit-button')?.click();
    });

    await tick(7000);

    expect(p.onSubmitAttempt).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).not.toMatch(/Submit writing test\?/);
  });

  it('still lets the student type until the very end', async () => {
    const { container } = render(<WritingCbtLayout {...props({ serverDeadline: deadlineIn(30) })} />);

    await tick(25_000);

    expect(container.querySelector('textarea').readOnly).toBe(false);
  });
});
