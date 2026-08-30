import { describe, expect, it } from 'vitest';
import { cmsBlocksToQuestions } from './cms-blocks';
import { QuestionPrimitive } from './question-primitives';
import { gradeQuestion } from './grading';

describe('cmsBlocksToQuestions', () => {
  it('converts True/False/Not Given authoring blocks into RADIO_SELECT items', () => {
    const mapped = cmsBlocksToQuestions(
      [
        {
          id: 'b1',
          type: 'TrueFalseNotGiven',
          config: {
            instruction: 'Do the following statements agree with the text?',
            questions: [
              { number: 1, statement: 'The river floods every year.', correctAnswer: 'TRUE' },
              { number: 2, statement: 'The town was founded in 1901.', correctAnswer: 'NOT GIVEN' },
            ],
          },
        },
      ],
      1,
    );

    expect(mapped).toHaveLength(2);
    expect(mapped[0].payload.primitive).toBe(QuestionPrimitive.RADIO_SELECT);
    expect(mapped[0].payload).toMatchObject({
      primitive: QuestionPrimitive.RADIO_SELECT,
      correct_answer: 'TRUE',
    });
    expect(mapped[1].payload).toMatchObject({
      primitive: QuestionPrimitive.RADIO_SELECT,
      correct_answer: 'NOT GIVEN',
    });

    const graded = gradeQuestion(mapped[0].payload, {
      primitive: QuestionPrimitive.RADIO_SELECT,
      selected_option_id: 'TRUE',
    });
    expect(graded.isCorrect).toBe(true);
  });
});
