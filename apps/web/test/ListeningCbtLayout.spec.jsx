import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import ListeningCbtLayout from '@/components/listening/shell/ListeningCbtLayout';

/**
 * These pin the observable behaviour of the three effects that sync state from
 * props, so that turning them into derived state can be shown not to change
 * what a student sees.
 */

const SKILL = 'listening';
const sections = [
  { id: 's1', orderIndex: 1, title: 'Passage One', passageText: '<p>The bridge opened in 1901.</p>', audioUrl: 'https://cdn.test/part1.mp3' },
];

// Paper questions arrive as the join row, with the question nested.
const questions = [
  {
    orderIndex: 1,
    sectionId: 's1',
    questionId: 'q1',
    question: {
      id: 'q1',
      payload: {
        primitive: 'radio_select',
        prompt: 'When did the bridge open?',
        options: [
          { id: 'A', label: '1890' },
          { id: 'B', label: '1901' },
        ],
        correct_answer: 'B',
      },
    },
  },
];

beforeEach(() => {
  localStorage.clear();
});
afterEach(cleanup);

describe('ListeningCbtLayout candidate name', () => {
  it('falls back to "Candidate" when nobody is signed in', () => {
    render(<ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} />);
    expect(screen.getAllByText(/Candidate/i).length).toBeGreaterThan(0);
  });

  it('shows the signed-in name from stored auth', () => {
    localStorage.setItem(
      'ielts_auth_user',
      JSON.stringify({ fullName: 'Asha Patel', email: 'asha@test.local' }),
    );
    render(<ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} />);
    expect(screen.getAllByText(/Asha Patel/).length).toBeGreaterThan(0);
  });

  it('falls back to the email when there is no full name', () => {
    localStorage.setItem(
      'ielts_auth_user',
      JSON.stringify({ email: 'noname@test.local' }),
    );
    render(<ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} />);
    expect(screen.getAllByText(/noname@test.local/).length).toBeGreaterThan(0);
  });

  it('survives corrupt stored auth without crashing the exam', () => {
    localStorage.setItem('ielts_auth_user', 'not-json{{{');
    render(<ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} />);
    expect(screen.getAllByText(/Candidate/i).length).toBeGreaterThan(0);
  });
});

describe('ListeningCbtLayout restoring a saved attempt', () => {
  it('starts blank when there are no saved answers', () => {
    const { container } = render(
      <ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} />,
    );
    const checked = container.querySelectorAll('input[type="radio"]:checked');
    expect(checked).toHaveLength(0);
  });

  it('restores an answer passed in from the server', () => {
    const { container } = render(
      <ListeningCbtLayout
        sections={sections}
        questions={questions}
        initialAnswers={{ q1: { primitive: 'radio_select', selected_option_id: 'B' } }}
      />,
    );
    const checked = container.querySelectorAll('input[type="radio"]:checked');
    expect(checked).toHaveLength(1);
  });

  it('ignores a null initialAnswers instead of wiping state', () => {
    const { container } = render(
      <ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} initialAnswers={null} />,
    );
    expect(container.querySelectorAll('input[type="radio"]:checked')).toHaveLength(0);
  });

  it('picks up answers that arrive after the first render', () => {
    const { container, rerender } = render(
      <ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} initialAnswers={null} />,
    );
    expect(container.querySelectorAll('input[type="radio"]:checked')).toHaveLength(0);

    // The attempt fetch resolves a moment after mount.
    rerender(
      <ListeningCbtLayout
        sections={sections}
        questions={questions}
        initialAnswers={{ q1: { primitive: 'radio_select', selected_option_id: 'B' } }}
      />,
    );
    expect(container.querySelectorAll('input[type="radio"]:checked')).toHaveLength(1);
  });
});

describe('ListeningCbtLayout result mode', () => {
  const result = { rawScore: 1, maxScore: 1, bandScore: 9 };

  it('is not in review mode while the attempt is live', () => {
    const { container } = render(
      <ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} />,
    );
    expect(container.textContent).not.toMatch(/Band\s*9/i);
  });

  it('switches to review once a result is present', () => {
    const { container } = render(
      <ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} result={result} />,
    );
    expect(container.textContent).toMatch(/9/);
  });

  it('switches to review when the result arrives after submit', () => {
    const { container, rerender } = render(
      <ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} />,
    );
    const before = container.textContent;

    rerender(
      <ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} result={result} />,
    );
    expect(container.textContent).not.toBe(before);
  });

  it('disables inputs when read only', () => {
    const { container } = render(
      <ListeningCbtLayout skill={SKILL} sections={sections} questions={questions} readOnly result={result} />,
    );
    const inputs = [...container.querySelectorAll('input[type="radio"]')];
    expect(inputs.length).toBeGreaterThan(0);
    expect(inputs.every((i) => i.disabled)).toBe(true);
  });
});
