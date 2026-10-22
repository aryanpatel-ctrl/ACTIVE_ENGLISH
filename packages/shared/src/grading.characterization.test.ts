import { describe, expect, it } from 'vitest';
import { gradeQuestion, marksPossibleForPayload } from './grading';
import { QuestionPrimitive } from './question-primitives';
import type { QuestionPayload, StudentAnswer } from './question-payload';

/**
 * Characterization tests for every question primitive. They pin the current
 * marks so any change to grading (docs/IMPROVEMENT_PLAN.md, Phase 3) is an
 * explicit, reviewed diff. "KNOWN ISSUE" cases describe behaviour that is
 * expected to change in the plan item named in the test.
 */

const radio: QuestionPayload = {
  primitive: QuestionPrimitive.RADIO_SELECT,
  prompt: 'Pick one',
  options: [
    { id: 'A', label: '1890' },
    { id: 'B', label: '1901' },
    { id: 'C', label: '1923' },
  ],
  correct_answer: 'B',
};

const multi: QuestionPayload = {
  primitive: QuestionPrimitive.CHECKBOX_MULTI,
  prompt: 'Pick two',
  options: [
    { id: 'A', label: 'a' },
    { id: 'B', label: 'b' },
    { id: 'C', label: 'c' },
    { id: 'D', label: 'd' },
  ],
  correct_answers: ['A', 'C'],
  required_selections: 2,
};

const blanks: QuestionPayload = {
  primitive: QuestionPrimitive.TEXT_BLANK,
  prompt: 'The bridge is made of (1) and (2).',
  blanks: [
    { id: '1', correct_answers: ['granite', 'grey granite'] },
    { id: '2', correct_answers: ['steel'] },
  ],
  word_limit: 2,
};

const dnd: QuestionPayload = {
  primitive: QuestionPrimitive.DRAG_DROP_BANK,
  prompt: 'Match',
  bank: [
    { id: 'i', label: 'Heading one' },
    { id: 'ii', label: 'Heading two' },
    { id: 'iii', label: 'Heading three' },
  ],
  blanks: [
    { id: '1', correct_answer: 'ii' },
    { id: '2', correct_answer: 'iii' },
  ],
};

const grid: QuestionPayload = {
  primitive: QuestionPrimitive.CLASSIFICATION_GRID,
  prompt: 'Classify',
  categories: [
    { id: 'A', label: 'Alpha' },
    { id: 'B', label: 'Beta' },
  ],
  items: [
    { id: '1', label: 'x', correct_category_id: 'A' },
    { id: '2', label: 'y', correct_category_id: 'B' },
    { id: '3', label: 'z', correct_category_id: 'A' },
  ],
};

const diagram: QuestionPayload = {
  primitive: QuestionPrimitive.DIAGRAM_LABEL,
  image_url: 'https://example.com/d.png',
  blanks: [
    { id: '1', position: { x_pct: 10, y_pct: 10 }, correct_answers: ['valve'] },
    { id: '2', position: { x_pct: 50, y_pct: 50 }, correct_answers: ['pump'] },
  ],
};

describe('marksPossibleForPayload', () => {
  it('is 1 for radio', () => {
    expect(marksPossibleForPayload(radio)).toBe(1);
  });
  it('is the number of correct answers for multi', () => {
    expect(marksPossibleForPayload(multi)).toBe(2);
  });
  it('uses answer_slots length for multi when present', () => {
    expect(
      marksPossibleForPayload({
        ...(multi as Extract<QuestionPayload, { primitive: 'checkbox_multi' }>),
        answer_slots: ['18', '19', '20'],
      }),
    ).toBe(3);
  });
  it('counts blanks / items for the other primitives', () => {
    expect(marksPossibleForPayload(blanks)).toBe(2);
    expect(marksPossibleForPayload(dnd)).toBe(2);
    expect(marksPossibleForPayload(grid)).toBe(3);
    expect(marksPossibleForPayload(diagram)).toBe(2);
  });
});

describe('gradeQuestion — shared behaviour', () => {
  const all: QuestionPayload[] = [radio, multi, blanks, dnd, grid, diagram];

  it('awards zero but keeps marksPossible for a missing answer', () => {
    for (const payload of all) {
      const r = gradeQuestion(payload, null);
      expect(r.marksAwarded).toBe(0);
      expect(r.isCorrect).toBe(false);
      expect(r.marksPossible).toBe(marksPossibleForPayload(payload));
    }
  });

  it('awards zero when the answer is for a different primitive', () => {
    const wrong: StudentAnswer = {
      primitive: QuestionPrimitive.RADIO_SELECT,
      selected_option_id: 'A',
    };
    for (const payload of [multi, blanks, dnd, grid, diagram]) {
      const r = gradeQuestion(payload, wrong);
      expect(r.marksAwarded).toBe(0);
      expect(r.marksPossible).toBe(marksPossibleForPayload(payload));
    }
  });
});

describe('gradeQuestion — radio_select', () => {
  const ans = (id: string): StudentAnswer => ({
    primitive: QuestionPrimitive.RADIO_SELECT,
    selected_option_id: id,
  });

  it('accepts the correct id', () => {
    expect(gradeQuestion(radio, ans('B')).marksAwarded).toBe(1);
  });
  it('accepts the correct id regardless of case/space', () => {
    expect(gradeQuestion(radio, ans(' b ')).marksAwarded).toBe(1);
  });
  it('accepts the label of the correct option', () => {
    expect(gradeQuestion(radio, ans('1901')).marksAwarded).toBe(1);
  });
  it('rejects a wrong option', () => {
    expect(gradeQuestion(radio, ans('A')).marksAwarded).toBe(0);
  });
  it('rejects an empty selection', () => {
    expect(gradeQuestion(radio, ans('')).marksAwarded).toBe(0);
  });
  it('reports a single slot result', () => {
    expect(gradeQuestion(radio, ans('B')).slotResults).toEqual([
      { slotId: '1', correct: true },
    ]);
  });
});

describe('gradeQuestion — checkbox_multi (one mark per correct letter)', () => {
  const ans = (ids: string[]): StudentAnswer => ({
    primitive: QuestionPrimitive.CHECKBOX_MULTI,
    selected_option_ids: ids,
  });

  it('awards all marks for the exact set, in any order', () => {
    const r = gradeQuestion(multi, ans(['C', 'A']));
    expect(r.marksAwarded).toBe(2);
    expect(r.marksPossible).toBe(2);
    expect(r.isCorrect).toBe(true);
  });

  // Changed from all-or-nothing in Phase 3 (item 3.3, owner-approved 2026-10-22):
  // a "choose TWO" question is worth two marks, one per correct letter.
  it('awards one mark for one of the two correct letters', () => {
    const r = gradeQuestion(multi, ans(['A']));
    expect(r.marksAwarded).toBe(1);
    expect(r.marksPossible).toBe(2);
    expect(r.isCorrect).toBe(false);
  });

  it('a correct letter plus a wrong one earns the one mark for the correct letter', () => {
    const r = gradeQuestion(multi, ans(['A', 'B']));
    expect(r.marksAwarded).toBe(1);
    expect(r.isCorrect).toBe(false);
  });

  it('two wrong letters earn nothing', () => {
    expect(gradeQuestion(multi, ans(['B', 'D'])).marksAwarded).toBe(0);
  });

  it('shows earned marks as the first slots, so "1 of 2" is a tick and a cross', () => {
    const r = gradeQuestion(multi, ans(['A']));
    expect(r.slotResults.map((s) => s.correct)).toEqual([true, false]);
    expect(gradeQuestion(multi, ans(['A', 'C'])).slotResults.map((s) => s.correct)).toEqual([true, true]);
    expect(gradeQuestion(multi, ans([])).slotResults.map((s) => s.correct)).toEqual([false, false]);
  });

  it('awards zero for no selection', () => {
    expect(gradeQuestion(multi, ans([])).marksAwarded).toBe(0);
  });

  it('ignores case and spacing in the picked letters', () => {
    expect(gradeQuestion(multi, ans([' a ', 'c'])).marksAwarded).toBe(2);
  });

  it('counts a letter picked twice once', () => {
    expect(gradeQuestion(multi, ans(['A', 'A'])).marksAwarded).toBe(1);
  });

  it('counts only as many picks as the question allows, like the exam screen', () => {
    // "Choose TWO": the screen blocks a third pick, so a third (correct) letter
    // slipped in by other means cannot raise the score.
    const three: QuestionPayload = { ...(multi as Extract<QuestionPayload, { primitive: 'checkbox_multi' }>), correct_answers: ['A', 'C', 'E'], required_selections: 2 };
    const r = gradeQuestion(three, ans(['A', 'C', 'E']));
    expect(r.marksAwarded).toBe(2);
  });

  it('a letter listed twice in the answer key is worth one mark', () => {
    const dup: QuestionPayload = { ...(multi as Extract<QuestionPayload, { primitive: 'checkbox_multi' }>), correct_answers: ['A', 'A'] };
    expect(gradeQuestion(dup, ans(['A'])).marksAwarded).toBe(1);
    expect(gradeQuestion(dup, ans(['A', 'B'])).marksAwarded).toBe(1);
  });

  it('uses the answer-sheet slots for the marks and the result rows', () => {
    const slotted: QuestionPayload = {
      ...(multi as Extract<QuestionPayload, { primitive: 'checkbox_multi' }>),
      answer_slots: ['18', '19'],
    };
    const r = gradeQuestion(slotted, ans(['A']));
    expect(r.marksPossible).toBe(2);
    expect(r.slotResults).toEqual([
      { slotId: '18', correct: true },
      { slotId: '19', correct: false },
    ]);
  });

  it('can never award more than the question is worth', () => {
    const r = gradeQuestion(multi, ans(['A', 'C', 'B', 'D']));
    expect(r.marksAwarded).toBeLessThanOrEqual(r.marksPossible);
  });
});

describe('gradeQuestion — text_blank', () => {
  const ans = (b: Record<string, string>): StudentAnswer => ({
    primitive: QuestionPrimitive.TEXT_BLANK,
    blanks: b,
  });

  it('awards one mark per correct blank', () => {
    const r = gradeQuestion(blanks, ans({ '1': 'Granite', '2': 'wood' }));
    expect(r.marksAwarded).toBe(1);
    expect(r.marksPossible).toBe(2);
    expect(r.isCorrect).toBe(false);
    expect(r.slotResults).toEqual([
      { slotId: '1', correct: true },
      { slotId: '2', correct: false },
    ]);
  });

  it('is correct only when every blank is correct', () => {
    const r = gradeQuestion(blanks, ans({ '1': 'grey granite', '2': 'steel.' }));
    expect(r.marksAwarded).toBe(2);
    expect(r.isCorrect).toBe(true);
  });

  it('treats a missing blank as wrong', () => {
    expect(gradeQuestion(blanks, ans({ '1': 'granite' })).marksAwarded).toBe(1);
  });

  // KNOWN ISSUE -> plan item 3.2: word_limit is declared but never enforced.
  it('KNOWN ISSUE: word_limit (2) is not enforced', () => {
    const limited: QuestionPayload = {
      ...(blanks as Extract<QuestionPayload, { primitive: 'text_blank' }>),
      blanks: [{ id: '1', correct_answers: ['granite'] }],
      word_limit: 1,
    };
    // "granite" is the key; a longer answer fails only because it does not
    // match, never because it exceeds the limit. Pin the no-enforcement fact
    // with an answer that matches an over-limit key.
    const overLimitKey: QuestionPayload = {
      ...(limited as Extract<QuestionPayload, { primitive: 'text_blank' }>),
      blanks: [{ id: '1', correct_answers: ['very old grey granite'] }],
    };
    expect(
      gradeQuestion(overLimitKey, ans({ '1': 'very old grey granite' })).marksAwarded,
    ).toBe(1);
  });
});

describe('gradeQuestion — drag_drop_bank', () => {
  const ans = (b: Record<string, string>): StudentAnswer => ({
    primitive: QuestionPrimitive.DRAG_DROP_BANK,
    blanks: b,
  });

  it('awards one mark per correct blank', () => {
    const r = gradeQuestion(dnd, ans({ '1': 'ii', '2': 'i' }));
    expect(r.marksAwarded).toBe(1);
    expect(r.marksPossible).toBe(2);
  });
  it('accepts the bank label instead of the id', () => {
    const r = gradeQuestion(dnd, ans({ '1': 'Heading two', '2': 'Heading three' }));
    expect(r.marksAwarded).toBe(2);
    expect(r.isCorrect).toBe(true);
  });
  it('awards zero for empty blanks', () => {
    expect(gradeQuestion(dnd, ans({})).marksAwarded).toBe(0);
  });
});

describe('gradeQuestion — classification_grid', () => {
  const ans = (a: Record<string, string>): StudentAnswer => ({
    primitive: QuestionPrimitive.CLASSIFICATION_GRID,
    assignments: a,
  });

  it('awards one mark per correctly classified item', () => {
    const r = gradeQuestion(grid, ans({ '1': 'A', '2': 'A', '3': 'A' }));
    expect(r.marksAwarded).toBe(2);
    expect(r.marksPossible).toBe(3);
    expect(r.isCorrect).toBe(false);
  });
  it('is correct when all items match', () => {
    const r = gradeQuestion(grid, ans({ '1': 'a', '2': 'B', '3': 'A' }));
    expect(r.marksAwarded).toBe(3);
    expect(r.isCorrect).toBe(true);
  });
});

describe('gradeQuestion — diagram_label', () => {
  const ans = (b: Record<string, string>): StudentAnswer => ({
    primitive: QuestionPrimitive.DIAGRAM_LABEL,
    blanks: b,
  });

  it('grades each label with text matching', () => {
    const r = gradeQuestion(diagram, ans({ '1': 'Valve', '2': 'motor' }));
    expect(r.marksAwarded).toBe(1);
    expect(r.slotResults).toEqual([
      { slotId: '1', correct: true },
      { slotId: '2', correct: false },
    ]);
  });
});
