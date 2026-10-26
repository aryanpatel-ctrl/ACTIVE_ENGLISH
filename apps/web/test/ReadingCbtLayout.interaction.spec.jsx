import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReadingCbtLayout from '@/components/reading/shell/ReadingCbtLayout';

/**
 * Covers the interaction surface the state tests do not touch: part
 * navigation, the answer palette, the submit flow, and the read-only chrome.
 * These are what a merge of the reading and listening shells could break
 * without any existing test noticing.
 */

const sections = [
  { id: 's1', orderIndex: 1, title: 'Passage One', passageText: '<p>First passage body.</p>' },
  { id: 's2', orderIndex: 2, title: 'Passage Two', passageText: '<p>Second passage body.</p>' },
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

const base = { sections, questions, durationMinutes: 60 };

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('part navigation', () => {
  it('renders a part control for every section', () => {
    const { container } = render(<ReadingCbtLayout {...base} />);
    expect(container.textContent).toMatch(/Part\s*1/);
    expect(container.textContent).toMatch(/Part\s*2/);
  });

  it('starts on the first part', () => {
    const { container } = render(<ReadingCbtLayout {...base} />);
    const current = container.querySelector('.ielts-reading-transcript.current');
    expect(current?.getAttribute('data-part-number')).toBe('1');
  });

  it('moves to another part when its palette section is used', async () => {
    const { container } = render(<ReadingCbtLayout {...base} />);
    const sectionsUi = container.querySelectorAll('.ielts-reading-palette-section');
    expect(sectionsUi).toHaveLength(2);

    await userEvent.click(sectionsUi[1]);

    const current = container.querySelector('.ielts-reading-transcript.current');
    expect(current?.getAttribute('data-part-number')).toBe('2');
  });

  it('keeps answers when switching parts', async () => {
    const onAnswerChange = vi.fn();
    const { container } = render(
      <ReadingCbtLayout {...base} onAnswerChange={onAnswerChange} />,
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
    const { container } = render(<ReadingCbtLayout {...base} />);
    const footer = container.querySelector('.ielts-reading-footer, footer') ?? container;
    for (const n of ['1', '2', '3']) {
      expect(within(footer).getAllByText(n).length).toBeGreaterThan(0);
    }
  });

  it('marks a slot answered once the question is answered', async () => {
    const { container } = render(<ReadingCbtLayout {...base} />);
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
      <ReadingCbtLayout {...base} onAnswerChange={onAnswerChange} />,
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
      <ReadingCbtLayout {...base} readOnly onAnswerChange={onAnswerChange} />,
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
      <ReadingCbtLayout {...base} onSubmitAttempt={onSubmitAttempt} />,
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
      <ReadingCbtLayout {...base} onSubmitAttempt={onSubmitAttempt} />,
    );

    await userEvent.click(container.querySelector('input[type="radio"]'));
    await userEvent.click(screen.getAllByRole('button', { name: /submit/i })[0]);

    const buttons = screen.getAllByRole('button', { name: /submit|confirm|yes/i });
    await userEvent.click(buttons[buttons.length - 1]);

    expect(onSubmitAttempt).toHaveBeenCalledTimes(1);
    expect(onSubmitAttempt.mock.calls[0][0]).toHaveProperty('q1');
  });

  it('offers no submit control when the attempt is read only', () => {
    render(<ReadingCbtLayout {...base} readOnly result={{ bandScore: 7 }} />);
    const submits = screen.queryAllByRole('button', { name: /^submit$/i });
    expect(submits).toHaveLength(0);
  });

  it('closes the results overlay when clicking the close button without errors', async () => {
    render(<ReadingCbtLayout {...base} readOnly result={{ bandScore: 7 }} />);
    const closeBtn = screen.getByRole('button', { name: /close results/i });
    expect(closeBtn).toBeTruthy();

    await userEvent.click(closeBtn);

    expect(screen.queryByRole('dialog', { name: /test results/i })).toBeNull();
  });

  it('reopens the results overlay when clicking the view results button', async () => {
    render(<ReadingCbtLayout {...base} readOnly result={{ bandScore: 7 }} />);
    const closeBtn = screen.getByRole('button', { name: /close results/i });
    await userEvent.click(closeBtn);
    expect(screen.queryByRole('dialog', { name: /test results/i })).toBeNull();

    const viewResultsBtn = screen.getByRole('button', { name: /view results/i });
    expect(viewResultsBtn).toBeTruthy();

    await userEvent.click(viewResultsBtn);
    expect(screen.getByRole('dialog', { name: /test results/i })).toBeTruthy();
  });
});

describe('timer', () => {
  it('shows the remaining time', () => {
    const { container } = render(
      <ReadingCbtLayout
        {...base}
        serverDeadline={new Date(Date.now() + 45 * 60_000).toISOString()}
      />,
    );
    // The header states the remaining whole minutes rather than a mm:ss clock.
    expect(container.textContent).toMatch(/4[45]\s*minutes/);
  });
});

describe('passage panes', () => {
  it('renders every passage but marks only the active one current', () => {
    const { container } = render(<ReadingCbtLayout {...base} />);
    // All parts stay mounted so scroll position survives; CSS shows the current
    // one. A merge must preserve that, not start unmounting the others.
    const panes = container.querySelectorAll('.ielts-reading-transcript');
    expect(panes).toHaveLength(2);
    expect(container.querySelectorAll('.ielts-reading-transcript.current')).toHaveLength(1);
  });
});

describe('the footer follows the question being answered', () => {
  const blankQuestion = {
    orderIndex: 1,
    sectionId: 's1',
    questionId: 'qb',
    question: {
      id: 'qb',
      payload: {
        primitive: 'text_blank',
        prompt: 'First (1) then (2) and lastly (3) done.',
        blanks: [
          { id: '1', correct_answers: ['a'] },
          { id: '2', correct_answers: ['b'] },
          { id: '3', correct_answers: ['c'] },
        ],
      },
    },
  };
  const blankBase = { sections: [sections[0]], questions: [blankQuestion], durationMinutes: 60 };
  const activeNumber = (container) =>
    container.querySelector('.ielts-reading-palette-item a.active')?.textContent;

  it('outlines the number of the blank the student clicks into', async () => {
    const { container } = render(<ReadingCbtLayout {...blankBase} />);
    expect(activeNumber(container)).toBe('1');

    const boxes = screen.getAllByRole('textbox');
    await userEvent.click(boxes[2]);
    expect(activeNumber(container)).toBe('3');

    await userEvent.click(boxes[1]);
    expect(activeNumber(container)).toBe('2');
  });

  it('draws each progress segment above its own number, green only for answered ones', async () => {
    const { container } = render(<ReadingCbtLayout {...blankBase} />);
    const boxes = screen.getAllByRole('textbox');
    await userEvent.type(boxes[1], 'b');
    await userEvent.type(boxes[2], 'c');

    const numbers = [...container.querySelectorAll('.ielts-reading-palette-item a')].map((a) => a.textContent);
    const segments = [...container.querySelectorAll('.ielts-reading-palette-progress span')];
    expect(numbers).toEqual(['1', '2', '3']);
    expect(segments).toHaveLength(3);
    expect(segments.map((s) => s.classList.contains('done'))).toEqual([false, true, true]);
    expect([...container.querySelectorAll('.ielts-reading-palette-item a.completed')].map((a) => a.textContent)).toEqual(['2', '3']);
  });
});
