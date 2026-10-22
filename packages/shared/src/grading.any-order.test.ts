import { describe, expect, it } from 'vitest';
import { gradeQuestion } from './grading';
import { QuestionPrimitive } from './question-primitives';
import type { QuestionPayload } from './question-payload';

/**
 * Cambridge "IN ANY ORDER" answers (e.g. Book 3 Test 3, questions 25-27): the
 * blanks share one pool of correct answers, so each distinct answer earns one
 * mark whichever box it is typed in, and a repeated answer earns one mark only.
 */

const payload = (over: Partial<Record<string, unknown>> = {}) =>
  ({
    primitive: QuestionPrimitive.TEXT_BLANK,
    prompt: 'Special features: 25 26 27 Cost: 28',
    blanks: [
      { id: '25', correct_answers: ['safe for children / safe (for) kids'], order_group: 'g1' },
      { id: '26', correct_answers: ['educational'], order_group: 'g1' },
      { id: '27', correct_answers: ['price good / inexpensive / cheap'], order_group: 'g1' },
      { id: '28', correct_answers: ['electrics'] },
    ],
    ...over,
  }) as unknown as QuestionPayload;

const answer = (blanks: Record<string, string>) => ({ primitive: QuestionPrimitive.TEXT_BLANK, blanks }) as never;

describe('any-order typed answers', () => {
  it('full marks when the right answers are typed in the printed order', () => {
    const r = gradeQuestion(payload(), answer({ '25': 'safe for children', '26': 'educational', '27': 'cheap', '28': 'electrics' }));
    expect(r.marksAwarded).toBe(4);
    expect(r.marksPossible).toBe(4);
  });

  it('full marks when the same answers are typed in a different order', () => {
    const r = gradeQuestion(payload(), answer({ '25': 'cheap', '26': 'safe for children', '27': 'educational', '28': 'electrics' }));
    expect(r.marksAwarded).toBe(4);
    expect(r.slotResults.every((s) => s.correct)).toBe(true);
  });

  it('the same correct answer typed in every box earns one mark, not three', () => {
    const r = gradeQuestion(payload(), answer({ '25': 'educational', '26': 'educational', '27': 'educational', '28': 'electrics' }));
    expect(r.marksAwarded).toBe(2); // one for "educational", one for the ungrouped blank
    expect(r.slotResults.filter((s) => s.correct).map((s) => s.slotId).sort()).toHaveLength(2);
  });

  it('a partial answer earns one mark per distinct correct answer', () => {
    const r = gradeQuestion(payload(), answer({ '25': 'educational', '26': 'wrong', '27': 'cheap', '28': '' }));
    expect(r.marksAwarded).toBe(2);
    expect(r.slotResults.find((s) => s.slotId === '26')?.correct).toBe(false);
  });

  it('wrong answers earn nothing', () => {
    const r = gradeQuestion(payload(), answer({ '25': 'a', '26': 'b', '27': 'c', '28': 'd' }));
    expect(r.marksAwarded).toBe(0);
  });

  it('an alternative spelling still counts for its own answer', () => {
    const r = gradeQuestion(payload(), answer({ '25': 'inexpensive', '26': 'safe kids', '27': 'educational', '28': 'electrics' }));
    // "safe kids" is not an accepted variant; the other three are right
    expect(r.marksAwarded).toBe(3);
  });

  it('an answer that fits two boxes is placed so the most marks are earned', () => {
    // Both boxes accept "cheap", but box 2 also accepts "free": typing cheap+free must score 2.
    const p = payload({
      blanks: [
        { id: '1', correct_answers: ['cheap'], order_group: 'g' },
        { id: '2', correct_answers: ['cheap / free'], order_group: 'g' },
      ],
    });
    expect(gradeQuestion(p, answer({ '1': 'cheap', '2': 'free' })).marksAwarded).toBe(2);
    expect(gradeQuestion(p, answer({ '1': 'free', '2': 'cheap' })).marksAwarded).toBe(2);
  });

  it('two separate groups do not share answers', () => {
    const p = payload({
      blanks: [
        { id: '1', correct_answers: ['socks'], order_group: 'a' },
        { id: '2', correct_answers: ['boots'], order_group: 'a' },
        { id: '3', correct_answers: ['snakes'], order_group: 'b' },
        { id: '4', correct_answers: ['plants'], order_group: 'b' },
      ],
    });
    expect(gradeQuestion(p, answer({ '1': 'boots', '2': 'socks', '3': 'plants', '4': 'snakes' })).marksAwarded).toBe(4);
    expect(gradeQuestion(p, answer({ '1': 'snakes', '2': 'plants', '3': 'boots', '4': 'socks' })).marksAwarded).toBe(0);
  });

  it('blanks without a group are still graded strictly in place', () => {
    const p = payload({
      blanks: [
        { id: '1', correct_answers: ['socks'] },
        { id: '2', correct_answers: ['boots'] },
      ],
    });
    expect(gradeQuestion(p, answer({ '1': 'boots', '2': 'socks' })).marksAwarded).toBe(0);
  });

  it('a missing answer sheet is still zero marks of the full total', () => {
    const r = gradeQuestion(payload(), undefined);
    expect(r.marksAwarded).toBe(0);
    expect(r.marksPossible).toBe(4);
  });
});
