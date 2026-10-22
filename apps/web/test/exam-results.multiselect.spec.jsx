import { describe, expect, it } from 'vitest';
import { buildResultRows } from '@/lib/exam-results';

/** docs/IMPROVEMENT_PLAN.md item 3.3: the results table shows a multi-select as one tick/cross per letter earned. */

const payload = {
  primitive: 'checkbox_multi',
  prompt: 'Which TWO?',
  options: ['A', 'B', 'C', 'D', 'E'].map((id) => ({ id, label: `Option ${id}` })),
  correct_answers: ['B', 'D'],
  required_selections: 2,
  answer_slots: ['18', '19'],
};
const slots = [
  { id: '18', number: 18, questionId: 'q1', payload, partNumber: 2, partIndex: 1 },
  { id: '19', number: 19, questionId: 'q1', payload, partNumber: 2, partIndex: 1 },
];
const answer = (ids) => ({ q1: { primitive: 'checkbox_multi', selected_option_ids: ids } });

describe('results rows for a multi-select question', () => {
  it('shows both slots correct when both letters are right', () => {
    expect(buildResultRows(slots, answer(['B', 'D'])).map((r) => r.correct)).toEqual([true, true]);
  });

  it('shows one tick and one cross when only one letter is right', () => {
    expect(buildResultRows(slots, answer(['B', 'E'])).map((r) => r.correct)).toEqual([true, false]);
  });

  it('shows two crosses when neither is right', () => {
    expect(buildResultRows(slots, answer(['A', 'C'])).map((r) => r.correct)).toEqual([false, false]);
  });

  it('shows two crosses and "not answered" when nothing was picked', () => {
    const rows = buildResultRows(slots, {});
    expect(rows.map((r) => r.correct)).toEqual([false, false]);
    expect(rows.every((r) => r.answered === false)).toBe(true);
  });
});
