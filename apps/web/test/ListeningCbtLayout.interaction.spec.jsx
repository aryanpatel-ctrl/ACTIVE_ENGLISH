import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ListeningCbtLayout from '@/components/listening/shell/ListeningCbtLayout';

/**
 * Covers the interaction surface the state tests do not touch: part
 * navigation, the answer palette, the submit flow, and the read-only chrome.
 * These are what a merge of the reading and listening shells could break
 * without any existing test noticing.
 */

const sections = [
  { id: 's1', orderIndex: 1, title: 'Passage One', passageText: '<p>First passage body.</p>', audioUrl: 'https://cdn.test/p1.mp3' },
  { id: 's2', orderIndex: 2, title: 'Passage Two', passageText: '<p>Second passage body.</p>', audioUrl: 'https://cdn.test/p2.mp3' },
];

const q = (id, sectionId, order, prompt) => ({
  orderIndex: order,
  sectionId,
  questionId: id,
  question: {
    id,
    payload: {
      primitive: 'radio_select',
      prompt,
      options: [
        { id: 'A', label: 'Option A' },
        { id: 'B', label: 'Option B' },
      ],
      correct_answer: 'B',
    },
  },
});

const questions = [
  q('q1', 's1', 1, 'Question one'),
  q('q2', 's1', 2, 'Question two'),
  q('q3', 's2', 3, 'Question three'),
];

// skill drives which pane the shell renders; without it the listening shell
// falls back to reading layout.
const base = { sections, questions, durationMinutes: 60, skill: 'listening' };

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('part navigation', () => {
  it('renders a part control for every section', () => {
    const { container } = render(<ListeningCbtLayout {...base} />);
    expect(container.textContent).toMatch(/Part\s*1/);
    expect(container.textContent).toMatch(/Part\s*2/);
  });

  it('starts on the first part', () => {
    const { container } = render(<ListeningCbtLayout {...base} />);
    const current = container.querySelector('.ielts-reading-palette-section.current');
    expect(current?.textContent).toMatch(/Part\s*1/);
  });

  it('moves to another part when its palette section is used', async () => {
    const { container } = render(<ListeningCbtLayout {...base} />);
    const sectionsUi = container.querySelectorAll('.ielts-reading-palette-section');
    expect(sectionsUi).toHaveLength(2);

    await userEvent.click(sectionsUi[1]);

    expect(container.innerHTML).toMatch(/p2\.mp3/);
  });

  it('keeps answers when switching parts', async () => {
    const onAnswerChange = vi.fn();
    const { container } = render(
      <ListeningCbtLayout {...base} onAnswerChange={onAnswerChange} />,
    );

    const firstRadio = container.querySelector('input[type="radio"]');
    await userEvent.click(firstRadio);
    expect(container.querySelectorAll('input[type="radio"]:checked')).toHaveLength(1);

    const sectionsUi = container.querySelectorAll('.ielts-reading-palette-section');
    await userEvent.click(sectionsUi[1]);
    await userEvent.click(sectionsUi[0]);

    expect(container.querySelectorAll('input[type="radio"]:checked')).toHaveLength(1);
  });
});

describe('answer palette', () => {
  it('shows a slot for every question in the paper', () => {
    const { container } = render(<ListeningCbtLayout {...base} />);
    const footer = container.querySelector('.ielts-reading-footer, footer') ?? container;
    for (const n of ['1', '2', '3']) {
      expect(within(footer).getAllByText(n).length).toBeGreaterThan(0);
    }
  });

  it('marks a slot answered once the question is answered', async () => {
    const { container } = render(<ListeningCbtLayout {...base} />);
    // The palette marks a done slot with .completed
    expect(container.querySelectorAll('.completed')).toHaveLength(0);

    await userEvent.click(container.querySelector('input[type="radio"]'));

    expect(container.querySelectorAll('.completed').length).toBeGreaterThan(0);
  });
});

describe('answering', () => {
  it('reports each change to the attempt so it can be autosaved', async () => {
    const onAnswerChange = vi.fn();
    const { container } = render(
      <ListeningCbtLayout {...base} onAnswerChange={onAnswerChange} />,
    );

    await userEvent.click(container.querySelector('input[type="radio"]'));

    expect(onAnswerChange).toHaveBeenCalledTimes(1);
    const [questionId, value] = onAnswerChange.mock.calls[0];
    expect(questionId).toBe('q1');
    expect(value).toMatchObject({ primitive: 'radio_select' });
  });

  it('does not report changes in read-only mode', async () => {
    const onAnswerChange = vi.fn();
    const { container } = render(
      <ListeningCbtLayout {...base} readOnly onAnswerChange={onAnswerChange} />,
    );

    const radio = container.querySelector('input[type="radio"]');
    await userEvent.click(radio);

    expect(onAnswerChange).not.toHaveBeenCalled();
  });
});

describe('submit flow', () => {
  it('asks for confirmation instead of submitting straight away', async () => {
    const onSubmitAttempt = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <ListeningCbtLayout {...base} onSubmitAttempt={onSubmitAttempt} />,
    );

    const submit = screen.getAllByRole('button', { name: /submit/i })[0];
    await userEvent.click(submit);

    // The attempt must not be submitted by the first click.
    expect(onSubmitAttempt).not.toHaveBeenCalled();
    expect(container.textContent).toMatch(/submit/i);
  });

  it('submits the collected answers once confirmed', async () => {
    const onSubmitAttempt = vi.fn().mockResolvedValue(undefined);
    const { container } = render(
      <ListeningCbtLayout {...base} onSubmitAttempt={onSubmitAttempt} />,
    );

    await userEvent.click(container.querySelector('input[type="radio"]'));
    await userEvent.click(screen.getAllByRole('button', { name: /submit/i })[0]);

    const buttons = screen.getAllByRole('button', { name: /submit|confirm|yes/i });
    await userEvent.click(buttons[buttons.length - 1]);

    expect(onSubmitAttempt).toHaveBeenCalledTimes(1);
    expect(onSubmitAttempt.mock.calls[0][0]).toHaveProperty('q1');
  });

  it('offers no submit control when the attempt is read only', () => {
    render(<ListeningCbtLayout {...base} readOnly result={{ bandScore: 7 }} />);
    const submits = screen.queryAllByRole('button', { name: /^submit$/i });
    expect(submits).toHaveLength(0);
  });
});

describe('timer', () => {
  it('shows the remaining time', () => {
    const { container } = render(
      <ListeningCbtLayout
        {...base}
        serverDeadline={new Date(Date.now() + 45 * 60_000).toISOString()}
      />,
    );
    // Same rule as reading: seconds appear at five minutes or less. Listening
    // reads short here because the audio has not loaded, so the duration is
    // still the placeholder rather than the combined recording length.
    expect(container.textContent).toMatch(/\d+\s*minutes?\s*\d+\s*seconds?/);
  });
});

describe('transcript pane', () => {
  it('is absent during a normal sitting', () => {
    // hasLeftColumn = showTranscript, which is off by default: the transcript
    // is a review/admin affordance, not something a candidate sees.
    const { container } = render(<ListeningCbtLayout {...base} />);
    expect(container.querySelectorAll('.ielts-reading-test-transcripts')).toHaveLength(0);
  });

  it('shows a single active pane when a transcript is requested', () => {
    const { container } = render(<ListeningCbtLayout {...base} showTranscript />);
    // Real difference from reading, which keeps every part mounted: listening
    // renders only the active one. A merge must preserve both behaviours.
    expect(container.querySelectorAll('.ielts-reading-transcript')).toHaveLength(1);
  });
});

describe('listening audio', () => {
  it('mounts an audio element for the active part', () => {
    const { container } = render(<ListeningCbtLayout {...base} />);
    const audio = container.querySelector('audio');
    expect(audio).not.toBeNull();
  });

  it('points the player at the part\u2019s own recording', () => {
    const { container } = render(<ListeningCbtLayout {...base} />);
    const html = container.innerHTML;
    expect(html).toMatch(/p1\.mp3/);
  });

  it('follows the student to another part', async () => {
    const { container } = render(<ListeningCbtLayout {...base} />);
    const sectionsUi = container.querySelectorAll('.ielts-reading-palette-section');
    await userEvent.click(sectionsUi[1]);
    expect(container.innerHTML).toMatch(/p2\.mp3/);
  });
});
