import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { scrubCmsBlocksForStudent } from '@ielts/shared';
import CbtShell from '@/components/exam/CbtShell';

/**
 * docs/IMPROVEMENT_PLAN.md item 1.1: mid-sitting the API sends CMS blocks with
 * their answers scrubbed. The student must see exactly the same exam, so for
 * every block type the shell must render IDENTICAL markup from the scrubbed
 * blocks and from the originals (answers are never rendered during a sitting).
 */

const opts = (...ids) => ids.map((id) => ({ id, text: `Option ${id}` }));

const CASES = {
  TrueFalseNotGiven: {
    html: '<p>Passage text.</p>',
    block: {
      id: 'b1', type: 'TrueFalseNotGiven',
      config: { instruction: 'Do these agree?', questions: [
        { id: 'q1', number: 1, statement: 'First claim', correctAnswer: 'FALSE' },
        { id: 'q2', number: 2, statement: 'Second claim', correctAnswer: 'NOT GIVEN' },
      ] },
    },
  },
  YesNoNotGiven: {
    html: '<p>Passage text.</p>',
    block: {
      id: 'b1', type: 'YesNoNotGiven',
      config: { questions: [{ id: 'q1', number: 1, statement: 'Writer agrees', correctAnswer: 'NO' }] },
    },
  },
  MultipleChoice: {
    html: '<p>Passage text.</p>',
    block: {
      id: 'b1', type: 'MultipleChoice',
      config: { instruction: 'Choose the correct letter.', questions: [
        { id: 'q1', number: 1, prompt: 'What is true?', options: opts('A', 'B', 'C', 'D'), correctAnswer: 'D' },
      ] },
    },
  },
  CheckboxMultipleChoice: {
    html: '<p>Passage text.</p>',
    block: {
      id: 'b1', type: 'CheckboxMultipleChoice',
      config: { instruction: 'Choose TWO letters.', questions: [
        { id: 'q1', limit: 2, statement: 'Which two?', options: opts('A', 'B', 'C', 'D', 'E'), correctAnswers: ['D', 'E'] },
      ] },
    },
  },
  MatchingTable: {
    html: '<p>Passage text.</p>',
    block: {
      id: 'b1', type: 'MatchingTable',
      config: { instruction: 'Match each statement.', options: opts('A', 'B', 'C'), statements: [
        { id: 's1', number: 1, text: 'Said one thing', correctAnswer: 'C' },
        { id: 's2', number: 2, text: 'Said another', correctAnswer: 'B' },
      ] },
    },
  },
  FillInTheBlanks: {
    html: '<p>Passage text.</p>',
    block: {
      id: 'b1', type: 'FillInTheBlanks',
      config: {
        instruction: 'Write ONE WORD.',
        templates: ['The bridge is made of {{q1}} and {{q2}}.'],
        correctAnswers: { q1: 'granite', q2: 'steel' },
      },
    },
  },
  TableCompletion: {
    html: '<p>Passage text.</p>',
    block: {
      id: 'b1', type: 'TableCompletion',
      config: {
        headers: ['Item', 'Detail'],
        rows: [['Cost', '{{q1}}'], ['Place', '{{q2}}']],
        correctAnswers: { q1: 'ten', q2: 'Leeds' },
      },
    },
  },
  DragAndDropSummary: {
    html: '<p>Passage text.</p>',
    block: {
      id: 'b1', type: 'DragAndDropSummary',
      config: {
        instruction: 'Complete the summary.',
        options: opts('A', 'B', 'C', 'D'),
        templates: ['<p>The {{q1}} grew while the {{q2}} fell.</p>'],
        correctAnswers: { q1: 'D', q2: 'C' },
      },
    },
  },
  'HeadingsList (placeholders)': {
    html: '<p>{{q1}}</p><p>First paragraph.</p><p>{{q2}}</p><p>Second paragraph.</p>',
    block: {
      id: 'b1', type: 'HeadingsList',
      config: {
        instruction: 'Drag the headings.',
        headings: opts('i', 'ii', 'iii', 'iv'),
        passageBlanks: ['q1', 'q2'],
        correctAnswers: { q1: 'iv', q2: 'iii' },
      },
    },
  },
};

const sectionWith = (html, blocks) => [
  { id: 's1', orderIndex: 1, title: 'Passage', cmsPassage: { htmlContent: html, blocks } },
];

afterEach(cleanup);

describe('CbtShell with answer-scrubbed CMS blocks', () => {
  it.each(Object.entries(CASES))('%s renders identically to the original', (_name, c) => {
    const original = render(
      <CbtShell sections={sectionWith(c.html, [c.block])} questions={[]} skill="reading" />,
    );
    const originalHtml = original.container.innerHTML;
    original.unmount();

    const scrubbed = render(
      <CbtShell
        sections={sectionWith(c.html, scrubCmsBlocksForStudent([c.block]))}
        questions={[]}
        skill="reading"
      />,
    );

    // The exam must actually have rendered questions, or equality means nothing.
    expect(originalHtml.length).toBeGreaterThan(500);
    expect(scrubbed.container.innerHTML).toBe(originalHtml);
  });
});
