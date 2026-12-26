import { describe, expect, it } from 'vitest';
import { findMissingAnswerKeys, findOverfullMultiSelect, type CmsBlock } from './cms-blocks';

/**
 * docs/IMPROVEMENT_PLAN.md item 3.4. A question with no authored answer cannot be
 * scored: a typed blank's key becomes the placeholder "_", and a choice question
 * silently takes its first option as the answer. findMissingAnswerKeys lists the
 * question numbers that have none, so publishing can be refused.
 */

const opts = (...ids: string[]) => ids.map((id) => ({ id, text: `Option ${id}` }));
const block = (type: string, config: Record<string, unknown>): CmsBlock[] => [{ id: 'b', type, config }];

describe('findMissingAnswerKeys', () => {
  describe('choice questions', () => {
    it('is empty when every question has an answer', () => {
      const blocks = block('TrueFalseNotGiven', {
        questions: [
          { id: 'q1', number: 1, statement: 's', correctAnswer: 'TRUE' },
          { id: 'q2', number: 2, statement: 's', answer: 'FALSE' },
        ],
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([]);
    });

    it('lists true/false questions with no answer', () => {
      const blocks = block('TrueFalseNotGiven', {
        questions: [
          { id: 'q1', number: 1, statement: 's', correctAnswer: 'TRUE' },
          { id: 'q2', number: 2, statement: 's', correctAnswer: '' },
          { id: 'q3', number: 3, statement: 's' },
        ],
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([2, 3]);
    });

    it('treats a blank-looking answer as missing', () => {
      const blocks = block('MultipleChoice', {
        questions: [{ id: 'q1', number: 1, prompt: 'p', options: opts('A', 'B'), correctAnswer: '   ' }],
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([1]);
    });

    it('catches the silent first-option fallback (multiple choice with no answer)', () => {
      const blocks = block('MultipleChoice', {
        questions: [
          { id: 'q1', number: 1, prompt: 'p', options: opts('A', 'B', 'C'), correctAnswer: 'C' },
          { id: 'q2', number: 2, prompt: 'p', options: opts('A', 'B', 'C') },
        ],
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([2]);
    });

    it('lists matching statements with no answer', () => {
      const blocks = block('MatchingTable', {
        options: opts('A', 'B'),
        statements: [
          { id: 's1', number: 1, text: 't', correctAnswer: 'A' },
          { id: 's2', number: 2, text: 't' },
        ],
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([2]);
    });

    it('lists the missing letters of a multi-select', () => {
      const blocks = block('CheckboxMultipleChoice', {
        questions: [{ id: 'q', limit: 2, statement: 's', options: opts('A', 'B', 'C', 'D'), correctAnswers: ['B'] }],
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([2]);
      expect(
        findMissingAnswerKeys(
          block('CheckboxMultipleChoice', {
            questions: [{ id: 'q', limit: 2, statement: 's', options: opts('A', 'B', 'C', 'D'), correctAnswers: ['B', 'D'] }],
          }),
        ),
      ).toEqual([]);
    });
  });

  describe('typed and drag-and-drop blanks', () => {
    it('lists typed blanks whose answer is empty', () => {
      const blocks = block('FillInTheBlanks', {
        templates: ['The {{q1}} and the {{q2}} and the {{q3}}.'],
        correctAnswers: { q1: 'bridge', q2: '', q3: '  ' },
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([2, 3]);
    });

    it('lists blanks that have no entry at all', () => {
      const blocks = block('FillInTheBlanks', {
        templates: ['The {{q1}} and the {{q2}}.'],
        correctAnswers: { q1: 'bridge' },
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([2]);
    });

    it('is empty when all blanks are answered', () => {
      const blocks = block('FillInTheBlanks', {
        templates: ['The {{q1}} and the {{q2}}.'],
        correctAnswers: { q1: 'bridge', q2: 'river' },
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([]);
    });

    it('checks table completion cells', () => {
      const blocks = block('TableCompletion', {
        headers: ['a', 'b'],
        rows: [['x', '{{q1}}'], ['y', '{{q2}}']],
        correctAnswers: { q1: 'ten', q2: '' },
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([2]);
    });

    it('checks drag-and-drop blanks', () => {
      const blocks = block('DragAndDropSummary', {
        options: opts('A', 'B', 'C'),
        templates: ['<p>{{q1}} and {{q2}}</p>'],
        correctAnswers: { q1: 'C', q2: '' },
      });
      expect(findMissingAnswerKeys(blocks)).toEqual([2]);
    });

    it('accepts a heading answered through the paragraph', () => {
      const blocks = block('HeadingsList', {
        headings: opts('i', 'ii'),
        paragraphs: [
          { label: 'Paragraph A', number: 1, answer: 'ii' },
          { label: 'Paragraph B', number: 2, answer: '' },
        ],
      });
      expect(findMissingAnswerKeys(blocks, 1, '<p>none</p>')).toEqual([2]);
    });
  });

  describe('numbering', () => {
    it('follows the start number the paper will use', () => {
      const blocks = block('FillInTheBlanks', {
        templates: ['{{q1}} and {{q2}}'],
        correctAnswers: { q1: 'a', q2: '' },
      });
      expect(findMissingAnswerKeys(blocks, 1)).toEqual([2]);
      expect(findMissingAnswerKeys(blocks, 14)).toEqual([15]);
    });

    it('covers several blocks in one part', () => {
      const blocks: CmsBlock[] = [
        { id: 'a', type: 'TrueFalseNotGiven', config: { questions: [{ id: 'q', number: 1, statement: 's', correctAnswer: 'TRUE' }] } },
        { id: 'b', type: 'FillInTheBlanks', config: { templates: ['{{q9}}'], correctAnswers: { q9: '' } } },
      ];
      expect(findMissingAnswerKeys(blocks)).toEqual([2]);
    });
  });

  it('is safe on empty, unknown or malformed input', () => {
    expect(findMissingAnswerKeys(null)).toEqual([]);
    expect(findMissingAnswerKeys([])).toEqual([]);
    expect(findMissingAnswerKeys([{ id: 'x', type: 'SomethingNew', config: {} }])).toEqual([]);
    expect(findMissingAnswerKeys('nope')).toEqual([]);
  });
});

describe('findOverfullMultiSelect', () => {
  const block = (limit: number, correct: string[]) => ({
    id: 'b1',
    type: 'CheckboxMultipleChoice',
    config: {
      questions: [{
        id: 'q1', number: 1, numbers: Array.from({ length: limit }, (_, i) => i + 1), limit,
        statement: 'Which?', options: ['A', 'B', 'C', 'D', 'E'].map((id) => ({ id, text: id })), correctAnswers: correct,
      }],
    },
  });

  it('flags a choose-TWO question with three correct letters, and names the first number', () => {
    expect(findOverfullMultiSelect([block(2, ['A', 'C', 'D'])])).toEqual([{ number: 1, correct: 3, limit: 2 }]);
  });

  it('accepts exactly N, fewer (a separate missing-key check handles that) and repeated letters', () => {
    expect(findOverfullMultiSelect([block(2, ['A', 'C'])])).toEqual([]);
    expect(findOverfullMultiSelect([block(3, ['A', 'C'])])).toEqual([]);
    expect(findOverfullMultiSelect([block(2, ['A', 'A', 'C'])])).toEqual([]);
  });
});

describe('matching headings by paragraph row (no {{qN}} in the passage)', () => {
  // The builder saves the heading chosen for a paragraph as `correctAnswer`. Publishing used to read
  // only `answer`, so the author's choice was ignored and the block could never be published.
  const block = (key: string): CmsBlock[] => [{
    id: 'h', type: 'HeadingsList',
    config: {
      headings: opts('i', 'ii', 'iii'),
      paragraphs: [
        { label: 'Paragraph A', number: 1, [key]: 'iii' },
        { label: 'Paragraph B', number: 2, [key]: 'ii' },
      ],
    },
  }];

  it.each(['correctAnswer', 'answer'])('counts the heading saved as %s as an answer key', (key) => {
    expect(findMissingAnswerKeys(block(key), 1, '<p>No placeholders here.</p>')).toEqual([]);
  });

  it('still reports a paragraph row with no heading chosen', () => {
    const missing = findMissingAnswerKeys(
      [{ id: 'h', type: 'HeadingsList', config: { headings: opts('i', 'ii'), paragraphs: [{ label: 'A', number: 1, correctAnswer: 'ii' }, { label: 'B', number: 2 }] } }],
      1,
      '<p>No placeholders here.</p>',
    );
    expect(missing).toEqual([2]);
  });
});
