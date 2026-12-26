import { describe, expect, it } from 'vitest';
import { gradeQuestion } from './grading';
import { QuestionPrimitive } from './question-primitives';
import type { QuestionPayload } from './question-payload';

/**
 * "Choose TWO letters", worth ONE mark (Recent Actual Tests list "A & E" under a single
 * question number). Both letters are needed for that mark: picking one of the two
 * must not earn it. Ordinary "choose TWO" = two marks is covered elsewhere.
 */
const twoLettersOneMark = {
  primitive: QuestionPrimitive.CHECKBOX_MULTI,
  prompt: 'Which TWO ideas?',
  options: ['A', 'B', 'C', 'D', 'E'].map((id) => ({ id, label: `option ${id}` })),
  correct_answers: ['A', 'E'],
  required_selections: 2,
  answer_slots: ['28'],
} as unknown as QuestionPayload;

const pick = (...ids: string[]) => ({ primitive: QuestionPrimitive.CHECKBOX_MULTI, selected_option_ids: ids }) as never;

describe('two letters for one mark', () => {
  it('is worth one mark in total', () => {
    expect(gradeQuestion(twoLettersOneMark, pick('A', 'E')).marksPossible).toBe(1);
  });
  it('both letters earn the mark, in either order', () => {
    expect(gradeQuestion(twoLettersOneMark, pick('A', 'E')).marksAwarded).toBe(1);
    expect(gradeQuestion(twoLettersOneMark, pick('E', 'A')).marksAwarded).toBe(1);
  });
  it('one correct letter alone earns nothing', () => {
    expect(gradeQuestion(twoLettersOneMark, pick('A')).marksAwarded).toBe(0);
  });
  it('one correct and one wrong letter earns nothing', () => {
    expect(gradeQuestion(twoLettersOneMark, pick('A', 'B')).marksAwarded).toBe(0);
  });
  it('no answer earns nothing', () => {
    expect(gradeQuestion(twoLettersOneMark, pick()).marksAwarded).toBe(0);
  });
  it('a normal choose-two question still earns a mark per correct letter', () => {
    const normal = { ...(twoLettersOneMark as object), answer_slots: ['28', '29'] } as unknown as QuestionPayload;
    expect(gradeQuestion(normal, pick('A', 'B')).marksAwarded).toBe(1);
    expect(gradeQuestion(normal, pick('A', 'E')).marksAwarded).toBe(2);
  });
});
