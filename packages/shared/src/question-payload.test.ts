import { describe, expect, it } from 'vitest';
import { safeParseQuestionPayload } from './question-payload';
import { QuestionPrimitive } from './question-primitives';

/**
 * Guards the truncated-option-list failure. The importers capped banks at
 * [A-I], multi-selects at [A-G] and single choices at [A-D]; anything past the
 * cap vanished, leaving keys that pointed at options no candidate could see.
 */
describe('question payload answerability', () => {
  const bank = (ids: string[]) => ids.map((id) => ({ id, label: `option ${id}` }));

  it('accepts a drag-drop bank that contains every keyed answer', () => {
    const result = safeParseQuestionPayload({
      primitive: QuestionPrimitive.DRAG_DROP_BANK,
      prompt: 'The value of art (27) and also (28).',
      bank: bank(['A', 'B', 'L']),
      blanks: [
        { id: '27', correct_answer: 'B' },
        { id: '28', correct_answer: 'L' },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('rejects a bank truncated before the keyed answer', () => {
    const result = safeParseQuestionPayload({
      primitive: QuestionPrimitive.DRAG_DROP_BANK,
      prompt: 'The value of art (27) and also (28).',
      bank: bank(['A', 'B']), // L was dropped by the [A-I] cap
      blanks: [
        { id: '27', correct_answer: 'B' },
        { id: '28', correct_answer: 'L' },
      ],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0].message).toContain('L');
    }
  });

  it('rejects a single-choice answer outside its options', () => {
    const result = safeParseQuestionPayload({
      primitive: QuestionPrimitive.RADIO_SELECT,
      prompt: 'Which title suits the passage?',
      options: bank(['A', 'B', 'C', 'D']), // E was dropped by the [A-D] cap
      correct_answer: 'E',
    });
    expect(result.success).toBe(false);
  });

  it('rejects a multi-select answer outside its options', () => {
    const result = safeParseQuestionPayload({
      primitive: QuestionPrimitive.CHECKBOX_MULTI,
      prompt: 'Which THREE are mentioned?',
      options: bank(['A', 'B', 'C', 'D', 'E', 'F', 'G']), // H dropped by [A-G]
      correct_answers: ['B', 'D', 'H'],
      required_selections: 3,
    });
    expect(result.success).toBe(false);
  });

  it('leaves typed-answer questions alone, since they have no option list', () => {
    const result = safeParseQuestionPayload({
      primitive: QuestionPrimitive.TEXT_BLANK,
      prompt: 'The bark keeps the trunk at (6).',
      blanks: [{ id: '6', correct_answers: ['20°C'] }],
    });
    expect(result.success).toBe(true);
  });
});

/**
 * Table completions have no sentence — their blanks sit in table cells. The
 * schema demanded a non-empty prompt, so 21 of them failed to parse, and
 * `gradeAttempt` skips any question it cannot parse: those marks disappeared
 * from the total without any error a student or admin would see.
 */
describe('typed-answer questions without a sentence', () => {
  const blanks = [{ id: '15', correct_answers: ['ears'] }];

  it('accepts a table completion whose prompt is empty', () => {
    const result = safeParseQuestionPayload({
      primitive: QuestionPrimitive.TEXT_BLANK,
      prompt: '',
      blanks,
      table: { headers: ['SENSE', 'ABILITY'], rows: [['Taste', '(15)']] },
    });
    expect(result.success).toBe(true);
  });

  it('accepts a labelled figure whose prompt is empty', () => {
    const result = safeParseQuestionPayload({
      primitive: QuestionPrimitive.TEXT_BLANK,
      prompt: '',
      blanks,
      image_urls: ['https://res.cloudinary.com/demo/diagram.webp'],
    });
    expect(result.success).toBe(true);
  });

  it('still rejects one with nowhere to put its blanks', () => {
    const result = safeParseQuestionPayload({
      primitive: QuestionPrimitive.TEXT_BLANK,
      prompt: '   ',
      blanks,
    });
    expect(result.success).toBe(false);
  });
});
