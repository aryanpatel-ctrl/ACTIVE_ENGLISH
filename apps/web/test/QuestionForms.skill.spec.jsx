import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import QuestionForms from '@/components/admin/question-forms/QuestionForms';
import ReadingBuilderForms from '@/components/admin/reading-builder/ReadingBuilderForms';
import ListeningBuilderForms from '@/components/admin/listening-builder/ListeningBuilderForms';

vi.mock('next/dynamic', () => ({ default: () => () => null }));

/** docs/IMPROVEMENT_PLAN.md 6.1: one block editor, and the Reading/Listening differences kept. */
afterEach(cleanup);

describe('QuestionForms', () => {
  it('uses the wording of the skill for True / False / Not Given', () => {
    const { unmount } = render(<ReadingBuilderForms type="TrueFalseNotGiven" config={{}} onChange={() => {}} />);
    expect(screen.getByPlaceholderText('Do the following statements agree with the information in the text?')).toBeTruthy();
    unmount();
    render(<ListeningBuilderForms type="TrueFalseNotGiven" config={{}} onChange={() => {}} />);
    expect(screen.getByPlaceholderText('Do the following statements agree with the audio information?')).toBeTruthy();
  });

  it('Reading headings are mirrored into options and list the drop zones of the passage; Listening are not', () => {
    const onReading = vi.fn();
    const { unmount } = render(
      <QuestionForms skill="reading" type="HeadingsList" config={{ headings: [{ id: 'i', text: 'One' }], paragraphs: [] }} passageHtml="<p>{{q1}}</p>" onChange={onReading} />,
    );
    expect(screen.getByText('Correct Answers for Drop Zones in Passage')).toBeTruthy();
    fireEvent.click(screen.getByText('+ Add heading'));
    expect(onReading.mock.calls[0][0]).toHaveProperty('options');
    expect(screen.getByText('+ Add paragraph')).toBeTruthy();
    unmount();

    const onListening = vi.fn();
    render(
      <QuestionForms skill="listening" type="HeadingsList" config={{ headings: [{ id: 'i', text: 'One' }], paragraphs: [] }} passageHtml="<p>{{q1}}</p>" onChange={onListening} />,
    );
    expect(screen.queryByText('Correct Answers for Drop Zones in Passage')).toBeNull();
    fireEvent.click(screen.getByText('+ Add heading'));
    expect(onListening.mock.calls[0][0]).not.toHaveProperty('options');
    expect(screen.getByText('+ Add section')).toBeTruthy();
  });

  it('only Reading offers the paragraphs-only matching mode', () => {
    const { unmount } = render(<QuestionForms skill="reading" type="MatchingTable" config={{}} onChange={() => {}} />);
    expect(screen.getByText('Match Paragraphs (Letters Only)')).toBeTruthy();
    unmount();
    render(<QuestionForms skill="listening" type="MatchingTable" config={{}} onChange={() => {}} />);
    expect(screen.queryByText('Match Paragraphs (Letters Only)')).toBeNull();
  });
});
