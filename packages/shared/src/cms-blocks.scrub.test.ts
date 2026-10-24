import { describe, expect, it } from 'vitest';
import {
  cmsBlocksToQuestions,
  defaultCmsBlockConfig,
  scrubCmsBlocksForStudent,
  type CmsBlock,
} from './cms-blocks';

/**
 * scrubCmsBlocksForStudent hides the answers from CMS blocks sent to a student
 * mid-sitting (docs/IMPROVEMENT_PLAN.md item 1.1). The exam rebuilds its
 * questions from those blocks, so two things must hold for every block type:
 *  1. no planted answer survives the scrub;
 *  2. cmsBlocksToQuestions yields the SAME questions from the scrubbed blocks
 *     as from the originals — everything except the answer fields.
 */

const opts = (...ids: string[]) => ids.map((id) => ({ id, text: `Option ${id}` }));

/**
 * Real answers are chosen so they are never the first option (the scrubber's
 * dummy), and text answers are SECRET_* tokens, so a leak cannot hide behind a
 * coincidence. Choice answers are valid options because the payload schema
 * rejects an answer that is not one.
 */
const SAMPLE_BLOCKS: Record<string, { blocks: CmsBlock[]; passageHtml?: string; real: string[] }> = {
  TrueFalseNotGiven: {
    real: ['FALSE', 'NOT GIVEN'],
    blocks: [{
      id: 'b1', type: 'TrueFalseNotGiven',
      config: {
        instruction: 'Do the statements agree?',
        questions: [
          { id: 'q1', number: 1, statement: 'First statement', correctAnswer: 'FALSE' },
          { id: 'q2', number: 2, statement: 'Second statement', correctAnswer: 'NOT GIVEN' },
        ],
      },
    }],
  },
  YesNoNotGiven: {
    real: ['NO'],
    blocks: [{
      id: 'b1', type: 'YesNoNotGiven',
      config: { questions: [{ id: 'q1', number: 1, statement: 'Writer agrees', answer: 'NO' }] },
    }],
  },
  MultipleChoice: {
    real: ['D', 'C'],
    blocks: [{
      id: 'b1', type: 'MultipleChoice',
      config: {
        instruction: 'Choose the correct letter.',
        questions: [
          { id: 'q1', number: 1, prompt: 'What is true?', options: opts('A', 'B', 'C', 'D'), correctAnswer: 'D' },
          { id: 'q2', number: 2, prompt: 'And then?', options: opts('A', 'B', 'C'), correctAnswer: 'C' },
        ],
      },
    }],
  },
  CheckboxMultipleChoice: {
    real: ['D', 'E'],
    blocks: [{
      id: 'b1', type: 'CheckboxMultipleChoice',
      config: {
        instruction: 'Choose TWO letters.',
        questions: [{
          id: 'q1', limit: 2, statement: 'Which two?', options: opts('A', 'B', 'C', 'D', 'E'),
          correctAnswers: ['D', 'E'],
        }],
      },
    }],
  },
  MatchingTable: {
    real: ['C', 'B'],
    blocks: [{
      id: 'b1', type: 'MatchingTable',
      config: {
        instruction: 'Match each statement.',
        options: opts('A', 'B', 'C'),
        statements: [
          { id: 's1', number: 1, text: 'Said one thing', correctAnswer: 'C' },
          { id: 's2', number: 2, text: 'Said another', correctAnswer: 'B' },
        ],
      },
    }],
  },
  FillInTheBlanks: {
    real: ['SECRET_FB_1', 'SECRET_FB_2', 'SECRET_FB_3'],
    blocks: [{
      id: 'b1', type: 'FillInTheBlanks',
      config: {
        instruction: 'Write ONE WORD.',
        templates: ['The bridge is made of {{q1}} and {{q2}}.', 'It opened in {{q3}}.'],
        correctAnswers: { q1: 'SECRET_FB_1', q2: 'SECRET_FB_2', q3: 'SECRET_FB_3' },
      },
    }],
  },
  TableCompletion: {
    real: ['SECRET_TC_1', 'SECRET_TC_2'],
    blocks: [{
      id: 'b1', type: 'TableCompletion',
      config: {
        headers: ['Item', 'Detail'],
        rows: [['Cost', '{{q1}}'], ['Place', '{{q2}}']],
        correctAnswers: { q1: 'SECRET_TC_1', q2: 'SECRET_TC_2' },
      },
    }],
  },
  DragAndDropSummary: {
    real: ['D', 'C'],
    blocks: [{
      id: 'b1', type: 'DragAndDropSummary',
      config: {
        instruction: 'Complete the summary.',
        options: opts('A', 'B', 'C', 'D'),
        templates: ['<p>The {{q1}} grew while the {{q2}} fell.</p>'],
        correctAnswers: { q1: 'D', q2: 'C' },
      },
    }],
  },
  'HeadingsList (passage placeholders)': {
    real: ['iv', 'iii'],
    blocks: [{
      id: 'b1', type: 'HeadingsList',
      config: {
        headings: opts('i', 'ii', 'iii', 'iv'),
        correctAnswers: { q1: 'iv', q2: 'iii' },
      },
    }],
    passageHtml: '<p>{{q1}}</p><p>First paragraph.</p><p>{{q2}}</p><p>Second paragraph.</p>',
  },
  'HeadingsList (paragraph answers)': {
    real: ['iii', 'ii'],
    blocks: [{
      id: 'b1', type: 'HeadingsList',
      config: {
        headings: opts('i', 'ii', 'iii'),
        paragraphs: [
          { label: 'Paragraph A', number: 1, answer: 'iii' },
          { label: 'Paragraph B', number: 2, answer: 'ii' },
        ],
      },
    }],
    passageHtml: '<p>No placeholders here.</p>',
  },
  'flattened block (no config wrapper)': {
    real: ['FALSE'],
    blocks: [{
      id: 'b1', type: 'TrueFalseNotGiven',
      questions: [{ id: 'q1', number: 1, statement: 'Flat', correctAnswer: 'FALSE' }],
    } as unknown as CmsBlock],
  },
};

const ANSWER_KEYS = new Set(['correctAnswer', 'answer', 'correctAnswers', 'answers']);

/** Every value stored under an answer-looking key, anywhere in the blocks. */
function answerValues(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((v) => answerValues(v, found));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (ANSWER_KEYS.has(k)) {
        if (Array.isArray(v)) found.push(...v.map(String));
        else if (v && typeof v === 'object') found.push(...Object.values(v as object).map(String));
        else found.push(String(v));
      } else answerValues(v, found);
    }
  }
  return found;
}

/** Remove the answer fields from converted payloads so the rest can be compared. */
function withoutAnswers(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutAnswers);
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (k === 'correct_answer' || k === 'correct_category_id') continue;
    if (k === 'correct_answers' && Array.isArray(v)) {
      // text blanks hold one answer each; only the checkbox list length matters
      out[k] = { length: v.length };
      continue;
    }
    out[k] = withoutAnswers(v);
  }
  return out;
}

const convert = (blocks: CmsBlock[], passageHtml = '') =>
  cmsBlocksToQuestions(blocks, 1, { startNumber: 1, renumber: true, passageHtml });

describe('scrubCmsBlocksForStudent', () => {
  describe.each(Object.entries(SAMPLE_BLOCKS))('%s', (_name, sample) => {
    it('the original really holds the answers (so the check below means something)', () => {
      const values = answerValues(sample.blocks);
      for (const real of sample.real) expect(values).toContain(real);
    });

    it('removes every real answer from the answer fields', () => {
      const values = answerValues(scrubCmsBlocksForStudent(sample.blocks));
      for (const real of sample.real) expect(values).not.toContain(real);
      expect(JSON.stringify(scrubCmsBlocksForStudent(sample.blocks))).not.toContain('SECRET_');
    });

    it('does not mutate the original blocks', () => {
      const before = JSON.stringify(sample.blocks);
      scrubCmsBlocksForStudent(sample.blocks);
      expect(JSON.stringify(sample.blocks)).toBe(before);
    });

    it('yields the same questions, numbers and options as the original', () => {
      const original = convert(sample.blocks, sample.passageHtml);
      const scrubbed = convert(scrubCmsBlocksForStudent(sample.blocks), sample.passageHtml);

      expect(original.length).toBeGreaterThan(0);
      expect(scrubbed.length).toBe(original.length);
      expect(withoutAnswers(scrubbed)).toEqual(withoutAnswers(original));
    });
  });

  describe('behaves exactly like the original, including for content with wrong answers', () => {
    /** Convert both ways and require the same outcome: same questions, or both fail. */
    const sameBehaviour = (blocks: CmsBlock[], passageHtml = '') => {
      const run = (b: CmsBlock[]) => {
        try {
          return { ok: true as const, out: withoutAnswers(convert(b, passageHtml)) };
        } catch {
          return { ok: false as const };
        }
      };
      const original = run(blocks);
      const scrubbed = run(scrubCmsBlocksForStudent(blocks));
      expect(scrubbed.ok).toBe(original.ok);
      if (original.ok && scrubbed.ok) expect(scrubbed.out).toEqual(original.out);
      return original.ok;
    };

    // Found by running the scrubber over a real authored database: matching
    // tables keep their answers under `answer`, not `correctAnswer`, and an
    // empty string there is rejected by the payload schema.
    it('matching table authored with an `answer` field', () => {
      const blocks = [{
        id: 'm', type: 'MatchingTable',
        config: {
          options: opts('A', 'B', 'C', 'D', 'E'),
          statements: [
            { text: 'First', answer: 'B', number: 1 },
            { text: 'Second', answer: 'D', number: 2 },
          ],
        },
      }] as CmsBlock[];
      expect(sameBehaviour(blocks)).toBe(true);
      expect(answerValues(scrubCmsBlocksForStudent(blocks))).not.toContain('D');
    });

    it('matching table with an answer that is not an option still fails the same way', () => {
      const blocks = [{
        id: 'm', type: 'MatchingTable',
        config: { options: opts('A', 'B'), statements: [{ text: 'x', answer: 'Z', number: 1 }] },
      }] as CmsBlock[];
      expect(sameBehaviour(blocks)).toBe(false);
    });

    it('heading whose answer is not in the heading list still fails the same way', () => {
      const blocks = [{
        id: 'h', type: 'HeadingsList',
        config: { headings: opts('i', 'ii', 'iii'), correctAnswers: { q1: 'viii', q2: 'ii' } },
      }] as CmsBlock[];
      expect(sameBehaviour(blocks, '<p>{{q1}}</p><p>{{q2}}</p>')).toBe(false);
    });

    it('drag-and-drop blank with an answer that is not a bank word still fails the same way', () => {
      const blocks = [{
        id: 'd', type: 'DragAndDropSummary',
        config: {
          options: opts('A', 'B', 'C'),
          templates: ['<p>The {{q1}} and {{q2}}.</p>'],
          correctAnswers: { q1: 'Sneezed', q2: 'B' },
        },
      }] as CmsBlock[];
      expect(sameBehaviour(blocks)).toBe(false);
    });

    it('drag-and-drop blank left without an answer still fails the same way', () => {
      const blocks = [{
        id: 'd', type: 'DragAndDropSummary',
        config: { options: opts('A', 'B'), templates: ['<p>The {{q1}}.</p>'], correctAnswers: {} },
      }] as CmsBlock[];
      expect(sameBehaviour(blocks)).toBe(false);
    });

    it('checkbox with an answer that is not an option still fails the same way', () => {
      const blocks = [{
        id: 'c', type: 'CheckboxMultipleChoice',
        config: { questions: [{ id: 'q', limit: 2, options: opts('A', 'B', 'C'), correctAnswers: ['A', 'Z'] }] },
      }] as CmsBlock[];
      expect(sameBehaviour(blocks)).toBe(false);
    });

    it('a heading answered through the paragraph still matches the original', () => {
      const blocks = [{
        id: 'h', type: 'HeadingsList',
        config: {
          headings: opts('i', 'ii', 'iii'),
          correctAnswers: { q1: '', q2: '' },
          paragraphs: [
            { label: 'Paragraph A', number: 1, answer: 'ii' },
            { label: 'Paragraph B', number: 2, answer: 'iii' },
          ],
        },
      }] as CmsBlock[];
      expect(sameBehaviour(blocks, '<p>No placeholders.</p>')).toBe(true);
    });
  });

  it('keeps the checkbox answer list the same length and non-empty', () => {
    const scrubbed = scrubCmsBlocksForStudent(SAMPLE_BLOCKS.CheckboxMultipleChoice.blocks);
    const list = (scrubbed[0].config.questions as Array<{ correctAnswers: string[] }>)[0].correctAnswers;
    expect(list).toEqual(['A', 'B']);
  });

  it('keeps the correctAnswers keys because the question count is derived from them', () => {
    const scrubbed = scrubCmsBlocksForStudent(SAMPLE_BLOCKS.FillInTheBlanks.blocks);
    expect(scrubbed[0].config.correctAnswers).toEqual({ q1: '', q2: '', q3: '' });
  });

  it('uses the same dummy for every blank so nothing is revealed', () => {
    const scrubbed = scrubCmsBlocksForStudent(SAMPLE_BLOCKS.DragAndDropSummary.blocks);
    expect(scrubbed[0].config.correctAnswers).toEqual({ q1: 'A', q2: 'A' });
  });

  it('leaves everything a student needs untouched', () => {
    const scrubbed = scrubCmsBlocksForStudent(SAMPLE_BLOCKS.MultipleChoice.blocks);
    const q = (scrubbed[0].config.questions as Array<Record<string, unknown>>)[0];
    expect(q.prompt).toBe('What is true?');
    expect(q.options).toEqual(opts('A', 'B', 'C', 'D'));
    expect(scrubbed[0].config.instruction).toBe('Choose the correct letter.');
  });

  it('deletes answer-only fields (variants, explanations) the converter never reads', () => {
    const blocks = [{
      id: 'v', type: 'FillInTheBlanks',
      config: {
        templates: ['It is {{q1}}.'],
        correctAnswers: { q1: 'SECRET_ANS' },
        acceptableVariants: { q1: ['SECRET_VAR'] },
        explanation: 'SECRET_WHY',
      },
    }] as CmsBlock[];
    const scrubbed = scrubCmsBlocksForStudent(blocks);
    expect(JSON.stringify(scrubbed)).not.toContain('SECRET_');
    expect(withoutAnswers(convert(scrubbed))).toEqual(withoutAnswers(convert(blocks)));
  });

  it('blanks answer fields on a block type it does not know', () => {
    const scrubbed = scrubCmsBlocksForStudent([
      { id: 'x', type: 'FutureBlock', config: { correctAnswer: 'SECRET_X', correctAnswers: ['SECRET_Y'], keep: 'me' } },
    ]);
    expect(JSON.stringify(scrubbed)).not.toContain('SECRET_');
    expect((scrubbed[0] as CmsBlock).config.keep).toBe('me');
  });

  it('is safe on empty or malformed input', () => {
    expect(scrubCmsBlocksForStudent(null)).toBeNull();
    expect(scrubCmsBlocksForStudent(undefined)).toBeUndefined();
    expect(scrubCmsBlocksForStudent([])).toEqual([]);
    expect(scrubCmsBlocksForStudent('text')).toBe('text');
    expect(scrubCmsBlocksForStudent([{ id: 'x', type: 'Unknown', config: {} }])).toEqual([
      { id: 'x', type: 'Unknown', config: {} },
    ]);
    expect(scrubCmsBlocksForStudent([{ id: 'x', type: 'MultipleChoice', config: {} }])).toEqual([
      { id: 'x', type: 'MultipleChoice', config: { questions: [] } },
    ]);
  });

  it('converts the stock default config of every block type identically', () => {
    const types = [
      'TrueFalseNotGiven', 'YesNoNotGiven', 'MultipleChoice', 'CheckboxMultipleChoice',
      'MatchingTable', 'HeadingsList', 'TableCompletion', 'FillInTheBlanks', 'DragAndDropSummary',
    ] as const;
    for (const type of types) {
      const block = { id: 'd', type, config: defaultCmsBlockConfig(type) } as CmsBlock;
      const original = convert([block]);
      const scrubbed = convert(scrubCmsBlocksForStudent([block]));
      expect(scrubbed.length, type).toBe(original.length);
      expect(withoutAnswers(scrubbed), type).toEqual(withoutAnswers(original));
    }
  });
});

describe('matching headings: the heading chosen for a paragraph row', () => {
  // The builder saves it as `correctAnswer` (not `answer`); both names must be hidden.
  it.each(['correctAnswer', 'answer'])('is removed from the student view when saved as %s', (key) => {
    const blocks: CmsBlock[] = [{
      id: 'b1', type: 'HeadingsList',
      config: {
        headings: opts('i', 'ii', 'iii'),
        paragraphs: [
          { label: 'Paragraph A', number: 1, [key]: 'iii' },
          { label: 'Paragraph B', number: 2, [key]: 'ii' },
        ],
      },
    }];
    const shown = scrubCmsBlocksForStudent(blocks);
    const paragraphs = (shown[0] as any).config.paragraphs as Array<Record<string, unknown>>;
    expect(paragraphs.map((p) => p[key])).not.toContain('iii');
    expect(paragraphs.map((p) => p[key])).not.toContain('ii');
    // The rest of the paragraph row is untouched.
    expect(paragraphs.map((p) => p.label)).toEqual(['Paragraph A', 'Paragraph B']);
  });
});

describe('other answer-looking fields on known block types', () => {
  it('answerKey, alternates and isCorrect do not reach students', () => {
    const blocks: CmsBlock[] = [{
      id: 'b1', type: 'MultipleChoice',
      config: { questions: [{ id: 'q1', number: 1, prompt: 'P', options: opts('A', 'B', 'C'), correctAnswer: 'C', answerKey: 'SECRET_KEY', alternates: ['SECRET_ALT'], isCorrect: true }] },
    }];
    const text = JSON.stringify(scrubCmsBlocksForStudent(blocks));
    expect(text).not.toContain('SECRET_');
    expect(text).not.toContain('isCorrect');
  });
});
