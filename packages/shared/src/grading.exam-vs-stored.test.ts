import { describe, expect, it } from 'vitest';
import { cmsBlocksToQuestions, type CmsBlock } from './cms-blocks';
import { gradeQuestion, marksPossibleForPayload } from './grading';

/**
 * The exam screen builds its questions live from the authored blocks, but marks are given against
 * the stored question. If the two disagree (a number, a letter, an option id) a perfectly answered
 * question loses marks. This builds both from the same blocks and checks the live perfect answer
 * earns every mark of the stored question. `npm run qa:exam-grading` runs the same check on a database.
 */
const opts = (n: number) => 'ABCDEFGHIJ'.slice(0, n).split('').map((id) => ({ id, text: `option ${id}` }));
const tf = (type: string, answers: string[]): CmsBlock => ({ id: type, type, config: { instruction: 'Do the statements agree?', questions: answers.map((a, i) => ({ number: i + 1, statement: `Statement ${i + 1}`, prompt: `Statement ${i + 1}`, answer: a })) } });

const BLOCKS: CmsBlock[] = [
  tf('TrueFalseNotGiven', ['TRUE', 'NOT GIVEN']),
  tf('YesNoNotGiven', ['NO', 'YES']),
  { id: 'mc', type: 'MultipleChoice', config: { instruction: 'Choose the correct letter.', questions: [{ id: 'q5', number: 5, text: 'Q', options: opts(4), answer: 'C' }, { id: 'q6', number: 6, text: 'Q', options: opts(4), answer: 'B' }] } },
  { id: 'cmc2', type: 'CheckboxMultipleChoice', config: { instruction: 'Choose TWO letters.', questions: [{ id: 'q7', limit: 2, numbers: [7, 8], options: opts(5), statement: 'Which TWO?', correctAnswers: ['A', 'E'] }] } },
  { id: 'cmc1', type: 'CheckboxMultipleChoice', config: { instruction: 'Choose TWO letters.', questions: [{ id: 'q9', limit: 2, marks: 1, numbers: [9], options: opts(5), statement: 'Which TWO?', correctAnswers: ['B', 'D'] }] } },
  { id: 'mt', type: 'MatchingTable', config: { instruction: 'Match each statement.', options: opts(5), statements: [{ id: 'q10', text: 'S1', number: 10, correctAnswer: 'D' }, { id: 'q11', text: 'S2', number: 11, correctAnswer: 'A' }] } },
  { id: 'hl', type: 'HeadingsList', config: { instruction: 'Choose headings.', options: ['i', 'ii', 'iii', 'iv'].map((id) => ({ id, text: `Heading ${id}` })), headings: ['i', 'ii', 'iii', 'iv'].map((id) => ({ id, text: `Heading ${id}` })), passageBlanks: ['q12', 'q13'], paragraphs: [{ label: 'Paragraph A', number: 12 }, { label: 'Paragraph B', number: 13 }], correctAnswers: { q12: 'iii', q13: 'i' } } },
  { id: 'fib', type: 'FillInTheBlanks', config: { instruction: 'Complete the notes.', templates: ['The {{q14}} and the {{q15}} met.'], correctAnswers: { q14: 'river / stream', q15: 'bridge' }, anyOrderGroups: [['q14', 'q15']] } },
  { id: 'dnd', type: 'DragAndDropSummary', config: { instruction: 'Complete the summary.', options: opts(6).map((o) => ({ ...o, label: o.text })), templates: ['Fate {{q16}} and {{q17}}.'], correctAnswers: { q16: 'B', q17: 'F' } } },
  { id: 'tc', type: 'TableCompletion', config: { instruction: 'Complete the table.', headers: ['A', 'B'], rows: [['{{q18}}', 'x'], ['{{q19}}', 'y']], correctAnswers: { q18: 'steel', q19: '1990' } } },
];

const perfect = (p: any): any => {
  switch (p.primitive) {
    case 'radio_select': return { primitive: p.primitive, selected_option_id: p.correct_answer };
    case 'checkbox_multi': return { primitive: p.primitive, selected_option_ids: p.correct_answers };
    case 'text_blank': case 'diagram_label': return { primitive: p.primitive, blanks: Object.fromEntries(p.blanks.map((b: any) => [b.id, b.correct_answers[0]])) };
    case 'drag_drop_bank': return { primitive: p.primitive, blanks: Object.fromEntries(p.blanks.map((b: any) => [b.id, b.correct_answer])) };
    case 'classification_grid': return { primitive: p.primitive, assignments: Object.fromEntries(p.items.map((i: any) => [i.id, i.correct_category_id])) };
    default: throw new Error(`unhandled primitive ${p.primitive}`);
  }
};

describe('exam screen vs stored question', () => {
  for (const startNumber of [1, 14, 28]) {
    it(`a perfectly answered live question earns every mark of the stored one (part starts at ${startNumber})`, () => {
      const stored = cmsBlocksToQuestions(structuredClone(BLOCKS), 1, { startNumber });
      const live = cmsBlocksToQuestions(structuredClone(BLOCKS), 1, { startNumber, renumber: true, passageHtml: '' });
      expect(live.map((q) => q.number)).toEqual(stored.map((q) => q.number));
      expect(stored.length).toBeGreaterThan(8);
      for (const d of live) {
        const st = stored.find((x) => x.number === d.number)!;
        const full = marksPossibleForPayload(st.payload as any);
        expect(gradeQuestion(st.payload as any, perfect(d.payload)).marksAwarded, `Q${d.number} ${d.questionType}`).toBe(full);
      }
    });
  }

  it('a wrong answer does not earn the marks (the check can fail)', () => {
    const stored = cmsBlocksToQuestions(structuredClone(BLOCKS), 1, { startNumber: 1 });
    const radio = stored.find((q) => (q.payload as any).primitive === 'radio_select')!;
    const wrong = { primitive: 'radio_select', selected_option_id: 'ZZ' };
    expect(gradeQuestion(radio.payload as any, wrong).marksAwarded).toBe(0);
  });
});
