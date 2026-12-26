import { describe, expect, it } from 'vitest';
import { cmsBlocksToQuestions, type CmsBlock } from './cms-blocks';
import { gradeQuestion } from './grading';
import { QuestionPrimitive } from './question-primitives';

/** "IN ANY ORDER" typed answers survive the block -> payload conversion, including renumbering. */

const notes = (extra: Record<string, unknown> = {}): CmsBlock[] => [
  {
    id: 'b1',
    type: 'FillInTheBlanks',
    config: {
      instruction: 'Complete the notes.',
      templates: ['<ul><li>{{q1}}</li><li>{{q2}}</li><li>{{q3}}</li></ul><p>Cost {{q4}}</p>'],
      correctAnswers: { q1: 'safe for children', q2: 'educational', q3: 'cheap', q4: 'electrics' },
      ...extra,
    },
  },
];

const convert = (blocks: CmsBlock[], startNumber = 25) => cmsBlocksToQuestions(blocks, 3, { startNumber });
const blanksOf = (blocks: CmsBlock[], startNumber?: number) => {
  const [q] = convert(blocks, startNumber);
  return (q.payload as { blanks: Array<{ id: string; order_group?: string }> }).blanks;
};

describe('anyOrderGroups', () => {
  it('marks the listed blanks as one group and leaves the rest alone', () => {
    const blanks = blanksOf(notes({ anyOrderGroups: [['q1', 'q2', 'q3']] }));
    expect(blanks.map((b) => [b.id, b.order_group])).toEqual([
      ['25', 'any-order-1'],
      ['26', 'any-order-1'],
      ['27', 'any-order-1'],
      ['28', undefined],
    ]);
  });

  it('follows the blanks when they are renumbered', () => {
    // authored as q1..q4 but published as questions 25-28: the group must still point at the right blanks
    const blanks = blanksOf(notes({ anyOrderGroups: [['q2', 'q3']] }), 25);
    expect(blanks.filter((b) => b.order_group).map((b) => b.id)).toEqual(['26', '27']);
  });

  it('keeps separate groups separate', () => {
    const blanks = blanksOf(notes({ anyOrderGroups: [['q1', 'q2'], ['q3', 'q4']] }));
    expect(blanks.map((b) => b.order_group)).toEqual(['any-order-1', 'any-order-1', 'any-order-2', 'any-order-2']);
  });

  it('adds nothing when no group is authored', () => {
    expect(blanksOf(notes()).every((b) => !('order_group' in b))).toBe(true);
  });

  it('works for table completion too', () => {
    const blocks: CmsBlock[] = [
      {
        id: 'b2',
        type: 'TableCompletion',
        config: {
          instruction: 'Complete the table.',
          headers: ['A', 'B'],
          rows: [['{{q1}}', '{{q2}}']],
          correctAnswers: { q1: 'socks', q2: 'boots' },
          anyOrderGroups: [['q1', 'q2']],
        },
      },
    ];
    expect(blanksOf(blocks, 16).map((b) => b.order_group)).toEqual(['any-order-1', 'any-order-1']);
  });

  it('end to end: authored block, converted payload, answers typed in a different order', () => {
    const [q] = convert(notes({ anyOrderGroups: [['q1', 'q2', 'q3']] }));
    const shuffled = { primitive: QuestionPrimitive.TEXT_BLANK, blanks: { '25': 'cheap', '26': 'safe for children', '27': 'educational', '28': 'electrics' } };
    expect(gradeQuestion(q.payload, shuffled as never).marksAwarded).toBe(4);
    const strict = convert(notes())[0];
    expect(gradeQuestion(strict.payload, shuffled as never).marksAwarded).toBe(1);
  });
});
