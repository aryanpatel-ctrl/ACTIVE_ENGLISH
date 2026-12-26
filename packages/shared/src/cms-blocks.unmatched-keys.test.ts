import { describe, expect, it } from 'vitest';
import { findUnmatchedAnswerKeys, type CmsBlock } from './cms-blocks';

/**
 * An authored answer that is not one of the options (a typo, "Z" for A-D) is turned into the first
 * option when the question is built, so the question is scored against a key nobody wrote. Publishing
 * must be able to find these and refuse.
 */
const opts = ['A', 'B', 'C', 'D'].map((id) => ({ id, text: `Option ${id}` }));
const mc = (answer: string): CmsBlock[] => [
  { id: 'm', type: 'MultipleChoice', config: { questions: [{ id: 'm0', number: 1, prompt: 'Q', options: opts, correctAnswer: answer }] } },
];

describe('findUnmatchedAnswerKeys', () => {
  it('finds a multiple-choice answer that is not an option', () => {
    expect(findUnmatchedAnswerKeys(mc('Z'))).toEqual([{ number: 1, answer: 'Z' }]);
  });
  it('accepts a real option, in either case, and a slashed list that contains one', () => {
    expect(findUnmatchedAnswerKeys(mc('C'))).toEqual([]);
    expect(findUnmatchedAnswerKeys(mc('c'))).toEqual([]);
    expect(findUnmatchedAnswerKeys(mc('B/C'))).toEqual([]);
  });
  it('leaves a missing answer to findMissingAnswerKeys', () => {
    expect(findUnmatchedAnswerKeys(mc(''))).toEqual([]);
  });
  it('finds a true/false answer that is not TRUE, FALSE or NOT GIVEN', () => {
    const tf = (answer: string): CmsBlock[] => [{ id: 't', type: 'TrueFalseNotGiven', config: { questions: [{ number: 1, statement: 'S', answer }] } }];
    expect(findUnmatchedAnswerKeys(tf('TRUE'))).toEqual([]);
    expect(findUnmatchedAnswerKeys(tf('MAYBE'))).toEqual([{ number: 1, answer: 'MAYBE' }]);
    expect(findUnmatchedAnswerKeys(tf('YES'))).toEqual([{ number: 1, answer: 'YES' }]);
  });
  it('finds a yes/no answer that is not YES, NO or NOT GIVEN', () => {
    const yn: CmsBlock[] = [{ id: 'y', type: 'YesNoNotGiven', config: { questions: [{ number: 1, statement: 'S', answer: 'TRUE' }] } }];
    expect(findUnmatchedAnswerKeys(yn)).toEqual([{ number: 1, answer: 'TRUE' }]);
  });
  it('finds a matching answer that is not one of the listed options', () => {
    const mt = (answer: string): CmsBlock[] => [{ id: 'x', type: 'MatchingTable', config: { options: opts, statements: [{ id: 's1', text: 'S', number: 1, correctAnswer: answer }, { id: 's2', text: 'S2', number: 2, correctAnswer: 'A' }] } }];
    expect(findUnmatchedAnswerKeys(mt('Q'))).toEqual([{ number: 1, answer: 'Q' }]);
    expect(findUnmatchedAnswerKeys(mt('D'))).toEqual([]);
  });
});
