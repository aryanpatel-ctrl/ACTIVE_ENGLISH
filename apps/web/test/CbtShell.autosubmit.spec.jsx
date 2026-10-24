import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReadingCbtLayout from '@/components/reading/shell/ReadingCbtLayout';

/**
 * docs/IMPROVEMENT_PLAN.md item 2.10. The reading/listening shell submits for the
 * student when the deadline passes. The effect depends on callbacks and answers
 * that change on every render, so it used to start a second submit as soon as the
 * screen re-rendered, and it marked the exam "Submitted" even when the submit failed.
 */

const NOW = new Date('2026-01-01T10:00:00.000Z');
const sections = [{ id: 's1', orderIndex: 1, title: 'Passage', passageText: '<p>Body.</p>' }];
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
const deadlineIn = (s) => new Date(NOW.getTime() + s * 1000).toISOString();
const tick = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const text = (c) => c.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('reading shell: automatic submit at the deadline', () => {
  it('submits once, even when the parent hands in a new callback on every render', async () => {
    const submit = vi.fn().mockResolvedValue({});
    const props = { sections, questions, durationMinutes: 60, serverDeadline: deadlineIn(3) };
    const { rerender } = render(<ReadingCbtLayout {...props} onSubmitAttempt={(...a) => submit(...a)} />);

    await tick(4000);
    for (let i = 0; i < 4; i += 1) {
      rerender(<ReadingCbtLayout {...props} onSubmitAttempt={(...a) => submit(...a)} />);
      await tick(500);
    }

    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('does not submit a second time while the first is still in flight', async () => {
    let finish;
    const submit = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    const props = { sections, questions, durationMinutes: 60, serverDeadline: deadlineIn(3) };
    const { rerender } = render(<ReadingCbtLayout {...props} onSubmitAttempt={submit} />);

    await tick(4000);
    expect(submit).toHaveBeenCalledTimes(1);
    // The parent re-renders (the save status changes) while the submit is pending.
    rerender(<ReadingCbtLayout {...props} onSubmitAttempt={(...a) => submit(...a)} saveStatus="Saving…" />);
    await tick(2000);
    expect(submit).toHaveBeenCalledTimes(1);

    finish({});
    await tick(0);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('shows the exam as submitted once the submit succeeded', async () => {
    const submit = vi.fn().mockResolvedValue({});
    const { container } = render(
      <ReadingCbtLayout sections={sections} questions={questions} durationMinutes={60} serverDeadline={deadlineIn(3)} onSubmitAttempt={submit} />,
    );

    await tick(4000);

    expect(text(container)).toMatch(/Submitted/);
  });

  it('does not claim the exam is submitted when the submit failed', async () => {
    const submit = vi.fn().mockRejectedValue(new Error('offline'));
    const { container } = render(
      <ReadingCbtLayout sections={sections} questions={questions} durationMinutes={60} serverDeadline={deadlineIn(3)} onSubmitAttempt={submit} />,
    );

    await tick(4000);

    expect(submit).toHaveBeenCalledTimes(1);
    expect(text(container)).not.toMatch(/Submitted/);
  });

  it("a submit the page kept for later ('pending', no connection) does not lock the exam as submitted", async () => {
    const submit = vi.fn().mockResolvedValue('pending');
    const { container } = render(
      <ReadingCbtLayout sections={sections} questions={questions} durationMinutes={60} serverDeadline={deadlineIn(3)} onSubmitAttempt={submit} />,
    );

    await tick(4000);

    expect(submit).toHaveBeenCalledTimes(1);
    // Still not "Submitted", and no Retake button: if the queued submit is refused later the student
    // must be able to act on an attempt that is still open.
    expect(text(container)).not.toMatch(/Submitted/);
    expect(container.querySelector('#ielts-reading-test-submit-button')?.textContent).not.toMatch(/Retake/i);
  });

  it('a manual submit still in flight when the clock runs out is not followed by a second submit', async () => {
    let settle;
    const submit = vi.fn(() => new Promise((resolve) => { settle = resolve; }));
    const { container } = render(
      <ReadingCbtLayout sections={sections} questions={questions} durationMinutes={60} serverDeadline={deadlineIn(5)} onSubmitAttempt={submit} />,
    );
    // The student presses Submit and confirms, with a few seconds left.
    await act(async () => { container.querySelector('#ielts-reading-test-submit-button').click(); });
    const confirm = [...document.querySelectorAll('button')].find((b) => /submit now/i.test(b.textContent));
    await act(async () => { confirm.click(); });
    expect(submit).toHaveBeenCalledTimes(1);

    await tick(8000); // the deadline passes while the request is still out
    expect(submit).toHaveBeenCalledTimes(1);

    settle({});
    await tick(0);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('if that manual submit fails and the time is already up, the automatic one then goes ahead', async () => {
    let fail;
    const submit = vi.fn()
      .mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }))
      .mockResolvedValue({});
    const { container } = render(
      <ReadingCbtLayout sections={sections} questions={questions} durationMinutes={60} serverDeadline={deadlineIn(5)} onSubmitAttempt={submit} />,
    );
    await act(async () => { container.querySelector('#ielts-reading-test-submit-button').click(); });
    await act(async () => { [...document.querySelectorAll('button')].find((b) => /submit now/i.test(b.textContent)).click(); });
    await tick(8000);
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    await act(async () => { fail(new Error('offline')); });
    await tick(100);
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it('does nothing before the deadline', async () => {
    const submit = vi.fn().mockResolvedValue({});
    render(
      <ReadingCbtLayout sections={sections} questions={questions} durationMinutes={60} serverDeadline={deadlineIn(60)} onSubmitAttempt={submit} />,
    );

    await tick(30_000);

    expect(submit).not.toHaveBeenCalled();
  });
});

describe('listening shell: automatic submit after the audio ends', () => {
  // The listening exam ends 60 seconds after the last recording finishes.
  const listeningSections = [
    { id: 's1', orderIndex: 1, title: 'Part 1', passageText: '<p>Body.</p>', audioUrl: 'https://cdn.test/p1.mp3' },
  ];

  async function endTheAudio(container) {
    const audio = container.querySelector('audio[autoplay]');
    await act(async () => {
      audio.dispatchEvent(new Event('ended'));
    });
  }

  it('submits once after the 60 second grace, and then shows the exam as submitted', async () => {
    const { default: ListeningCbtLayout } = await import('@/components/listening/shell/ListeningCbtLayout');
    const submit = vi.fn().mockResolvedValue({});
    const { container } = render(
      <ListeningCbtLayout sections={listeningSections} questions={questions} durationMinutes={30} onSubmitAttempt={submit} />,
    );

    await endTheAudio(container);
    await tick(30_000);
    expect(submit).not.toHaveBeenCalled();
    await tick(32_000);

    expect(submit).toHaveBeenCalledTimes(1);
    expect(text(container)).toMatch(/Submitted/);
  });

  it('does not claim the exam is submitted when that submit failed', async () => {
    const { default: ListeningCbtLayout } = await import('@/components/listening/shell/ListeningCbtLayout');
    const submit = vi.fn().mockRejectedValue(new Error('offline'));
    const { container } = render(
      <ListeningCbtLayout sections={listeningSections} questions={questions} durationMinutes={30} onSubmitAttempt={submit} />,
    );

    await endTheAudio(container);
    await tick(70_000);

    expect(submit).toHaveBeenCalledTimes(1);
    expect(text(container)).not.toMatch(/Submitted/);
  });
});
