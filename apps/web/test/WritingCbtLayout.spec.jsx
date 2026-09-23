import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WritingCbtLayout from '@/components/writing/WritingCbtLayout';

const writingPrompts = [
  { id: 'p1', taskType: 'task1', promptText: 'Describe the chart.', orderIndex: 1 },
  { id: 'p2', taskType: 'task2', promptText: 'Discuss both views.', orderIndex: 2 },
];

const base = {
  attemptId: 'a1',
  paperTitle: 'Writing Paper',
  writingPrompts,
  serverDeadline: new Date(Date.now() + 3_600_000).toISOString(),
};

const textareas = (c) => [...c.querySelectorAll('textarea')];

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('WritingCbtLayout candidate name', () => {
  it('falls back to "Candidate" when nobody is signed in', () => {
    render(<WritingCbtLayout {...base} />);
    expect(screen.getAllByText(/Candidate/i).length).toBeGreaterThan(0);
  });

  it('shows the signed-in name', () => {
    localStorage.setItem('ielts_auth_user', JSON.stringify({ fullName: 'Ravi Shah' }));
    render(<WritingCbtLayout {...base} />);
    expect(screen.getAllByText(/Ravi Shah/).length).toBeGreaterThan(0);
  });

  it('falls back to the email when there is no name', () => {
    localStorage.setItem('ielts_auth_user', JSON.stringify({ email: 'ravi@test.local' }));
    render(<WritingCbtLayout {...base} />);
    expect(screen.getAllByText(/ravi@test.local/).length).toBeGreaterThan(0);
  });

  it('survives corrupt stored auth', () => {
    localStorage.setItem('ielts_auth_user', 'not-json{{');
    render(<WritingCbtLayout {...base} />);
    expect(screen.getAllByText(/Candidate/i).length).toBeGreaterThan(0);
  });
});

describe('WritingCbtLayout restoring essays', () => {
  it('starts empty with no saved work', () => {
    const { container } = render(<WritingCbtLayout {...base} />);
    const areas = textareas(container);
    expect(areas.length).toBeGreaterThan(0);
    expect(areas.every((t) => t.value === '')).toBe(true);
  });

  it('restores a saved essay', () => {
    const { container } = render(
      <WritingCbtLayout {...base} initialEssays={{ task1: 'My chart answer.', task2: '' }} />,
    );
    expect(textareas(container).some((t) => t.value === 'My chart answer.')).toBe(true);
  });

  it('picks up an essay that arrives after the first render', () => {
    const { container, rerender } = render(
      <WritingCbtLayout {...base} initialEssays={{ task1: '', task2: '' }} />,
    );
    expect(textareas(container).some((t) => t.value === 'Restored later.')).toBe(false);

    // the attempt fetch resolving a moment after mount
    rerender(
      <WritingCbtLayout {...base} initialEssays={{ task1: 'Restored later.', task2: '' }} />,
    );
    expect(textareas(container).some((t) => t.value === 'Restored later.')).toBe(true);
  });

  it('does not clobber an unchanged essay when other props change', () => {
    const essays = { task1: 'Stable text.', task2: '' };
    const { container, rerender } = render(
      <WritingCbtLayout {...base} initialEssays={essays} saveStatus="saved" />,
    );
    rerender(<WritingCbtLayout {...base} initialEssays={essays} saveStatus="saving" />);
    expect(textareas(container).some((t) => t.value === 'Stable text.')).toBe(true);
  });

  it('is read only once the attempt is closed', () => {
    const { container } = render(
      <WritingCbtLayout {...base} initialEssays={{ task1: 'Done.', task2: '' }} readOnly />,
    );
    const areas = textareas(container);
    if (areas.length) expect(areas.every((t) => t.disabled || t.readOnly)).toBe(true);
  });
});
