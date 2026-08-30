import { describe, expect, it } from 'vitest';
import { QuestionPrimitive } from './question-primitives';
import { gradeQuestion } from './grading';
import type { QuestionPayload, StudentAnswer } from './question-payload';

const radio: QuestionPayload = {
  primitive: QuestionPrimitive.RADIO_SELECT,
  prompt: 'The writer says the river is…',
  options: [
    { id: 'TRUE', label: 'TRUE' },
    { id: 'FALSE', label: 'FALSE' },
    { id: 'NOT GIVEN', label: 'NOT GIVEN' },
  ],
  correct_answer: 'TRUE',
};

describe('gradeQuestion', () => {
  it('awards a mark for a matching radio selection', () => {
    const answer: StudentAnswer = {
      primitive: QuestionPrimitive.RADIO_SELECT,
      selected_option_id: 'TRUE',
    };
    const result = gradeQuestion(radio, answer);
    expect(result.marksPossible).toBe(1);
    expect(result.marksAwarded).toBe(1);
    expect(result.isCorrect).toBe(true);
  });

  it('awards zero for a wrong radio selection', () => {
    const answer: StudentAnswer = {
      primitive: QuestionPrimitive.RADIO_SELECT,
      selected_option_id: 'FALSE',
    };
    expect(gradeQuestion(radio, answer).marksAwarded).toBe(0);
    expect(gradeQuestion(radio, answer).isCorrect).toBe(false);
  });

  it('awards zero when the student left the item blank', () => {
    const result = gradeQuestion(radio, null);
    expect(result.marksPossible).toBe(1);
    expect(result.marksAwarded).toBe(0);
    expect(result.isCorrect).toBe(false);
  });
});
