import { describe, expect, it } from 'vitest';
import { cmsBlocksToQuestions, type CmsBlock } from './cms-blocks';

/**
 * What the student reads above a question, and the pictures shown with it.
 *  - A word-list summary used to get a hard-coded "A-G" line even for a list A-L, and a repeat of
 *    what the instruction already says.
 *  - The same diagram, uploaded more than once (only the Cloudinary version differs), was drawn twice.
 */
const bank = (last: string) => 'ABCDEFGHIJKL'.slice(0, 'ABCDEFGHIJKL'.indexOf(last) + 1).split('').map((id) => ({ id, text: `word ${id}` }));
const summary = (extra: Record<string, unknown>, instruction: string, last = 'L'): CmsBlock[] => [
  { id: 's', type: 'DragAndDropSummary', config: { instruction, options: bank(last), templates: ['Fate {{q1}} and {{q2}}.'], correctAnswers: { q1: 'A', q2: 'B' }, ...extra } },
];
const only = (blocks: CmsBlock[]) => cmsBlocksToQuestions(blocks, 3, { startNumber: 36 })[0].payload as any;

describe('summary instructions', () => {
  it('adds no extra line when the instruction already tells the student what to write', () => {
    const p = only(summary({}, 'Complete the summary using the list of words, A–L, below.\n\nWrite the correct letter, A–L, in boxes 36–37 on your answer sheet.'));
    expect(p.sub_instruction).toBeUndefined();
    expect(p.instructions).toBe('Complete the summary using the list of words, A–L, below.\n\nWrite the correct letter, A–L, in boxes 36–37 on your answer sheet.');
  });

  it('never shows the old fixed "A-G" line for a longer list', () => {
    const p = only(summary({ subInstruction: 'Write the correct letter, A-G, in boxes on your answer sheet.' }, 'Complete the summary using the list of words, A–L, below.\n\nWrite the correct letter, A–L, in boxes 36–37 on your answer sheet.'));
    expect(String(p.instructions)).not.toContain('A-G');
    expect(p.sub_instruction).toBeUndefined();
  });

  it('when the instruction does not say it, the line names the real list', () => {
    const p = only(summary({}, 'Complete the summary using the list of words below.', 'L'));
    expect(p.sub_instruction).toBe('Write the correct letter, A–L, in boxes on your answer sheet.');
    const short = only(summary({}, 'Complete the summary using the list of words below.', 'F'));
    expect(short.sub_instruction).toBe('Write the correct letter, A–F, in boxes on your answer sheet.');
  });

  it('keeps an authored sub-line when the instruction lacks it', () => {
    const p = only(summary({ subInstruction: 'Use each word once.' }, 'Complete the summary using the list of words below.'));
    expect(p.sub_instruction).toBe('Use each word once.');
  });
});

describe('diagram pictures', () => {
  const v = (n: number, file = 'diagram_test-68.webp') => `https://res.cloudinary.com/x/image/upload/v${n}/ielts/reading/diagrams/${file}`;
  const diagram = (config: Record<string, unknown>): CmsBlock[] => [
    { id: 'd', type: 'FillInTheBlanks', config: { instruction: 'Label the diagram.', templates: ['{{q7}}\n{{q8}}'], correctAnswers: { q7: 'a', q8: 'b' }, ...config } },
  ];

  it('shows one picture when the same file is listed under two upload versions', () => {
    const p = only(diagram({ imageUrl: v(1790277191), image_urls: [v(1790275887), v(1790277191)] }));
    expect(p.image_urls).toEqual([v(1790277191)]);
  });

  it('keeps the newest upload of a repeated file', () => {
    const p = only(diagram({ image_urls: [v(1790277191), v(1790275887), v(1790277191)] }));
    expect(p.image_urls).toEqual([v(1790277191)]);
  });

  it('keeps different pictures', () => {
    const p = only(diagram({ image_urls: [v(1, 'one.webp'), v(2, 'two.webp')] }));
    expect(p.image_urls).toEqual([v(1, 'one.webp'), v(2, 'two.webp')]);
  });

  it('a single picture is unchanged', () => {
    const p = only(diagram({ image_urls: [v(5)] }));
    expect(p.image_urls).toEqual([v(5)]);
  });
});
