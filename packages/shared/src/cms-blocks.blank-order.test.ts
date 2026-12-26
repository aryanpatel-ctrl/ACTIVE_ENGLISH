import { describe, expect, it } from 'vitest';
import { cmsBlocksToQuestions, renumberCmsBlocksWithPassage, type CmsBlock } from './cms-blocks';

/**
 * Some tests number their blanks down the columns of a table (35, 36, 37 in one column, then
 * 38, 39, 40 in the next) so the blanks do not appear in numeric order. Renumbering used to
 * hand out numbers by position, so the blank authored as 38 showed as 35. The authored order
 * is kept now, as long as the numbers are distinct.
 */
const table = (cells: string[][]): CmsBlock[] => [
  {
    id: 't',
    type: 'TableCompletion',
    config: {
      instruction: 'Complete the table.',
      headers: ['Method', 'Light', 'Wavelength', 'Material'],
      rows: cells,
      correctAnswers: { q35: 'UV', q36: 'less than 34', q37: 'less than 25', q38: 'nitrogen', q39: 'water', q40: 'mirrors' },
    },
  },
];

const columnNumbered = table([
  ['Lithography', 'Ultraviolet', '193 nm', 'air or {{q38}}'],
  ['Immersion', '{{q35}}', '{{q36}}', '{{q39}}'],
  ['X-ray', 'X-rays', '{{q37}}', '{{q40}}'],
]);

const cellOf = (blocks: CmsBlock[], row: number, col: number) => String((blocks[0].config as any).rows[row][col]);

describe('renumbering blanks that are authored out of reading order', () => {
  it('keeps the authored order of the numbers', () => {
    const { blocks } = renumberCmsBlocksWithPassage(columnNumbered, '', 35);
    expect(cellOf(blocks, 0, 3)).toBe('air or {{q38}}');
    expect(cellOf(blocks, 1, 1)).toBe('{{q35}}');
    expect(cellOf(blocks, 1, 2)).toBe('{{q36}}');
    expect(cellOf(blocks, 1, 3)).toBe('{{q39}}');
    expect(cellOf(blocks, 2, 2)).toBe('{{q37}}');
    expect(cellOf(blocks, 2, 3)).toBe('{{q40}}');
  });

  it('shifts them together when the block starts at another number', () => {
    const { blocks } = renumberCmsBlocksWithPassage(columnNumbered, '', 1);
    expect(cellOf(blocks, 0, 3)).toBe('air or {{q4}}');
    expect(cellOf(blocks, 1, 1)).toBe('{{q1}}');
    expect(cellOf(blocks, 2, 3)).toBe('{{q6}}');
  });

  it('every answer stays with its own blank', () => {
    const [q] = cmsBlocksToQuestions(columnNumbered, 3, { startNumber: 35 });
    const answers = Object.fromEntries((q.payload as any).blanks.map((b: any) => [b.id, b.correct_answers[0]]));
    expect(answers).toEqual({ '35': 'UV', '36': 'less than 34', '37': 'less than 25', '38': 'nitrogen', '39': 'water', '40': 'mirrors' });
    expect(q.numbers.sort((a, b) => a - b)).toEqual([35, 36, 37, 38, 39, 40]);
    expect(q.number).toBe(35); // the question starts at its lowest number
  });

  it('blocks already in order are unchanged', () => {
    const inOrder = table([
      ['a', '{{q35}}', '{{q36}}', '{{q37}}'],
      ['b', '{{q38}}', '{{q39}}', '{{q40}}'],
    ]);
    const { blocks } = renumberCmsBlocksWithPassage(inOrder, '', 10);
    expect(cellOf(blocks, 0, 1)).toBe('{{q10}}');
    expect(cellOf(blocks, 1, 3)).toBe('{{q15}}');
  });

  it('falls back to reading order when the numbers are not distinct numbers', () => {
    const odd = table([['a', '{{qa}}', '{{qb}}', '{{qa}}']]);
    const { blocks } = renumberCmsBlocksWithPassage(odd, '', 5);
    expect([cellOf(blocks, 0, 1), cellOf(blocks, 0, 2), cellOf(blocks, 0, 3)]).toEqual(['{{q5}}', '{{q6}}', '{{q7}}']);
  });

  it('works for a fill-in block too', () => {
    const fib: CmsBlock[] = [{ id: 'f', type: 'FillInTheBlanks', config: { instruction: 'x', templates: ['{{q33}} {{q35}} {{q37}} {{q34}} {{q36}}'], correctAnswers: { q33: 'a', q34: 'b', q35: 'c', q36: 'd', q37: 'e' } } }];
    const { blocks } = renumberCmsBlocksWithPassage(fib, '', 33);
    expect((blocks[0].config as any).templates[0]).toBe('{{q33}} {{q35}} {{q37}} {{q34}} {{q36}}');
  });
});
