import { describe, expect, it } from 'vitest';
import { cmsBlocksToQuestions, countCmsQuestions, type CmsBlock } from './cms-blocks';

/**
 * A "choose TWO letters" block question is normally two marks (two question numbers).
 * Some tests number it once and give one mark for both letters; the optional `marks`
 * on the question says so. Without it nothing changes.
 */
const opts = ['A', 'B', 'C', 'D', 'E'].map((id) => ({ id, text: `Option ${id}` }));
const block = (extra: Record<string, unknown> = {}): CmsBlock[] => [
  {
    id: 'c1',
    type: 'CheckboxMultipleChoice',
    config: {
      instruction: 'Choose TWO letters, A-E.',
      questions: [
        { id: 'q1', limit: 2, numbers: [1], options: opts, statement: 'Which TWO?', correctAnswers: ['A', 'E'], ...extra },
        { id: 'q2', limit: 2, numbers: [2], options: opts, statement: 'Which TWO?', correctAnswers: ['B', 'C'] },
      ],
    },
  },
];

describe('checkbox question marks', () => {
  it('by default a choose-two question takes two question numbers', () => {
    const q = cmsBlocksToQuestions(block(), 3, { startNumber: 28 });
    expect(q.map((x) => x.numbers)).toEqual([[28, 29], [30, 31]]);
    expect(countCmsQuestions(block())).toBe(4);
  });

  it('with marks: 1 it takes one number, and one mark, but still asks for two letters', () => {
    const blocks = block({ marks: 1 });
    expect(countCmsQuestions(blocks)).toBe(3); // 1 + 2
    const q = cmsBlocksToQuestions(blocks, 3, { startNumber: 28 });
    expect(q.map((x) => x.numbers)).toEqual([[28], [29, 30]]);
    expect(q[0].marks).toBe(1);
    const p = q[0].payload as { required_selections: number; answer_slots: string[]; correct_answers: string[] };
    expect(p.required_selections).toBe(2);
    expect(p.answer_slots).toEqual(['28']);
    expect(p.correct_answers).toEqual(['A', 'E']);
  });
});
