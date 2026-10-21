import { describe, expect, it } from 'vitest';
import { gradeQuestion } from './grading';
import {
  dedupePtpQuestions,
  getAnswerSheetSlots,
  mapPtpPaper,
  mapPtpQuestion,
  type PtpPaper,
  type PtpQuestion,
} from './ptp-mapper';
import { QuestionPrimitive } from './question-primitives';
import type { QuestionPayload } from './question-payload';

/**
 * Characterization tests for the PTP importer's mapper and the answer-sheet slot
 * helper (docs/IMPROVEMENT_PLAN.md item 0.1). They pin what the code does TODAY
 * on small realistic samples; "KNOWN ISSUE" cases are quirks worth a decision
 * before the corpus is re-imported, not endorsements.
 */

const q = (over: Partial<PtpQuestion> & Pick<PtpQuestion, 'number' | 'question_type_code'>): PtpQuestion => ({
  part: 1,
  ...over,
});

const paper = (questions: PtpQuestion[], over: Partial<PtpPaper> = {}): PtpPaper => ({
  id: 'ptp-test',
  title: ' Test  Paper ',
  module: 'reading',
  parts: [{ part: 1, passage_md: 'Passage body' }],
  questions,
  ...over,
});

describe('getAnswerSheetSlots (used by the exam palette at runtime)', () => {
  it('returns the item ids for a classification grid', () => {
    const payload: QuestionPayload = {
      primitive: QuestionPrimitive.CLASSIFICATION_GRID,
      prompt: 'p',
      categories: [
        { id: 'A', label: 'a' },
        { id: 'B', label: 'b' },
      ],
      items: [
        { id: '7', label: 'x', correct_category_id: 'A' },
        { id: '8', label: 'y', correct_category_id: 'B' },
      ],
    };
    expect(getAnswerSheetSlots(payload)).toEqual(['7', '8']);
  });

  it('returns the blank ids for text, drag-drop and diagram payloads', () => {
    const text: QuestionPayload = {
      primitive: QuestionPrimitive.TEXT_BLANK,
      prompt: 'p',
      blanks: [{ id: '3', correct_answers: ['a'] }, { id: '4', correct_answers: ['b'] }],
    };
    const dnd: QuestionPayload = {
      primitive: QuestionPrimitive.DRAG_DROP_BANK,
      prompt: 'p',
      bank: [{ id: 'i', label: 'x' }, { id: 'ii', label: 'y' }],
      blanks: [{ id: '5', correct_answer: 'i' }],
    };
    const diagram: QuestionPayload = {
      primitive: QuestionPrimitive.DIAGRAM_LABEL,
      image_url: 'https://example.com/d.png',
      blanks: [{ id: '6', position: { x_pct: 1, y_pct: 1 }, correct_answers: ['v'] }],
    };
    expect(getAnswerSheetSlots(text)).toEqual(['3', '4']);
    expect(getAnswerSheetSlots(dnd)).toEqual(['5']);
    expect(getAnswerSheetSlots(diagram)).toEqual(['6']);
  });

  it('returns answer_slots for a multi-select, or [] when none are declared', () => {
    const base = {
      primitive: QuestionPrimitive.CHECKBOX_MULTI,
      prompt: 'p',
      options: [{ id: 'A', label: 'a' }, { id: 'B', label: 'b' }],
      correct_answers: ['A'],
      required_selections: 1,
    } as const;
    expect(getAnswerSheetSlots({ ...base, answer_slots: ['18', '19'] })).toEqual(['18', '19']);
    expect(getAnswerSheetSlots({ ...base })).toEqual([]);
  });

  it('returns [] for a single radio (its slot is the question number)', () => {
    const radio: QuestionPayload = {
      primitive: QuestionPrimitive.RADIO_SELECT,
      prompt: 'p',
      options: [{ id: 'A', label: 'a' }, { id: 'B', label: 'b' }],
      correct_answer: 'A',
    };
    expect(getAnswerSheetSlots(radio)).toEqual([]);
  });
});

describe('mapPtpQuestion', () => {
  it('maps yes/no/not given to a radio with the three options', () => {
    const m = mapPtpQuestion(
      q({ number: 1, question_type_code: 'yes_no_not_given', accepted: ['YES'], question_data: { statement: 'The author agrees.' } }),
    );
    expect(m).toMatchObject({ number: 1, numbers: [1], questionType: 'yes_no_not_given', marks: 1 });
    expect(m.payload).toMatchObject({
      primitive: 'radio_select',
      prompt: 'The author agrees.',
      correct_answer: 'YES',
    });
    expect((m.payload as { options: unknown[] }).options).toEqual([
      { id: 'YES', label: 'YES' },
      { id: 'NO', label: 'NO' },
      { id: 'NOT GIVEN', label: 'NOT GIVEN' },
    ]);
  });

  it('maps a multiple-choice question and prefixes option labels with their letter', () => {
    const m = mapPtpQuestion(
      q({
        number: 3,
        question_type_code: 'multiple_choice',
        instruction: 'Choose the correct letter, A, B, C or D.',
        accepted: ['B'],
        question_data: {
          statement: 'What is true?',
          options: [
            { code: 'A', label: 'one' },
            { code: 'B', label: 'two' },
            { code: 'C', label: 'three' },
            { code: 'D', label: 'four' },
          ],
        },
      }),
    );
    expect(m.questionType).toBe('multiple_choice_one');
    expect(m.payload).toMatchObject({ primitive: 'radio_select', correct_answer: 'B' });
    expect((m.payload as { options: Array<{ label: string }> }).options.map((o) => o.label)).toEqual([
      'A  one',
      'B  two',
      'C  three',
      'D  four',
    ]);
  });

  it('maps a sentence completion to a text blank numbered by the question', () => {
    const m = mapPtpQuestion(
      q({
        number: 4,
        question_type_code: 'sentence_completion',
        instruction: 'Write ONE WORD ONLY.',
        accepted: ['granite'],
        question_data: { statement: 'The bridge is made of ______.' },
      }),
    );
    expect(m.payload).toMatchObject({
      primitive: 'text_blank',
      blanks: [{ id: '4', correct_answers: ['granite'] }],
      word_limit: 1,
    });
  });

  it('throws a clear error for an unsupported question type', () => {
    expect(() =>
      mapPtpQuestion(q({ number: 5, question_type_code: 'bogus' })),
    ).toThrow('Q5: unsupported PTP type "bogus"');
  });

  it('produces a payload the grader accepts and scores', () => {
    const m = mapPtpQuestion(
      q({ number: 1, question_type_code: 'true_false_not_given', accepted: ['TRUE'], question_data: { statement: 's' } }),
    );
    const right = gradeQuestion(m.payload, { primitive: QuestionPrimitive.RADIO_SELECT, selected_option_id: 'TRUE' });
    const wrong = gradeQuestion(m.payload, { primitive: QuestionPrimitive.RADIO_SELECT, selected_option_id: 'FALSE' });
    expect(right.marksAwarded).toBe(1);
    expect(wrong.marksAwarded).toBe(0);
  });

  // KNOWN ISSUE: an "NG" answer key is added to the option list as its own
  // option next to "NOT GIVEN", and TFNG options come out alphabetical.
  // Grading still works (the matcher aliases NG to "not given").
  it('KNOWN ISSUE: an NG answer key adds a duplicate "NG" option and the options are alphabetical', () => {
    const m = mapPtpQuestion(
      q({ number: 2, question_type_code: 'true_false_not_given', accepted: ['NG'], question_data: { statement: 'It rained.' } }),
    );
    const ids = (m.payload as { options: Array<{ id: string }> }).options.map((o) => o.id);
    expect(ids).toEqual(['FALSE', 'NG', 'NOT GIVEN', 'TRUE']);
    const graded = gradeQuestion(m.payload, { primitive: QuestionPrimitive.RADIO_SELECT, selected_option_id: 'NOT GIVEN' });
    expect(graded.marksAwarded).toBe(1);
  });
});

describe('dedupePtpQuestions', () => {
  it('keeps one entry per number, preferring the richer duplicate, sorted by number', () => {
    const out = dedupePtpQuestions([
      q({ number: 2, question_type_code: 'yes_no_not_given', accepted: ['NO'] }),
      q({ number: 1, question_type_code: 'yes_no_not_given', accepted: [] }),
      q({ number: 1, question_type_code: 'yes_no_not_given', accepted: ['YES'], question_data: { statement: 'richer' } }),
    ]);
    expect(out.map((x) => [x.number, x.accepted])).toEqual([
      [1, ['YES']],
      [2, ['NO']],
    ]);
  });
});

describe('mapPtpPaper', () => {
  it('maps a reading paper: trimmed title, sorted sections, ordered questions', () => {
    const r = mapPtpPaper(
      paper(
        [
          q({ number: 2, question_type_code: 'true_false_not_given', accepted: ['FALSE'], question_data: { statement: 's2' } }),
          q({ number: 1, question_type_code: 'true_false_not_given', accepted: ['TRUE'], question_data: { statement: 's1' } }),
        ],
        {
          parts: [
            { part: 2, passage_md: 'B' },
            { part: 1, title: 'One', passage_md: 'A' },
          ],
          duration_minutes: 60,
        },
      ),
    );
    expect(r).toMatchObject({ sourceKey: 'ptp-test', title: 'Test Paper', skill: 'reading', durationMinutes: 60 });
    expect(r.sections.map((s) => [s.orderIndex, s.title, s.passageText])).toEqual([
      [1, 'One', 'A'],
      [2, 'Passage 2', 'B'],
    ]);
    expect(r.questions.map((x) => x.number)).toEqual([1, 2]);
  });

  it('uses "Part N" titles and carries audio details for a listening paper', () => {
    const r = mapPtpPaper(
      paper(
        [q({ number: 1, question_type_code: 'sentence_completion', accepted: ['lake'], question_data: { statement: 'It is a ______.' } })],
        {
          module: 'listening',
          parts: [{ part: 1, audio_url: 'https://example.com/a.mp3', transcript_md: 'hello', duration_seconds: 300 }],
        },
      ),
    );
    expect(r.skill).toBe('listening');
    expect(r.sections[0]).toMatchObject({
      orderIndex: 1,
      title: 'Part 1',
      audioUrl: 'https://example.com/a.mp3',
      transcriptText: 'hello',
      durationSeconds: 300,
    });
  });

  it('rejects modules other than reading and listening', () => {
    expect(() => mapPtpPaper(paper([], { module: 'speaking' }))).toThrow('Unsupported module: speaking');
  });

  it('groups "complete the sentences" into one text block with a blank per question', () => {
    const instruction = 'Complete the sentences below. Write ONE WORD ONLY.';
    const r = mapPtpPaper(
      paper([
        q({ number: 1, question_type_code: 'sentence_completion', instruction, accepted: ['red'], question_data: { statement: 'The door is ______.' } }),
        q({ number: 2, question_type_code: 'sentence_completion', instruction, accepted: ['big'], question_data: { statement: 'The house is ______.' } }),
      ]),
    );
    expect(r.questions).toHaveLength(1);
    expect(r.questions[0]).toMatchObject({ number: 1, numbers: [1, 2], marks: 2 });
    expect(getAnswerSheetSlots(r.questions[0].payload)).toEqual(['1', '2']);
  });

  it('groups list-of-headings questions into one classification grid, one item per question', () => {
    const options = [
      { code: 'i', label: 'Heading one' },
      { code: 'ii', label: 'Heading two' },
      { code: 'iii', label: 'Heading three' },
    ];
    const instruction = 'Choose the correct heading for each section.';
    const r = mapPtpPaper(
      paper([
        q({ number: 1, question_type_code: 'list_of_headings', instruction, accepted: ['ii'], question_data: { statement: 'Section A', options } }),
        q({ number: 2, question_type_code: 'list_of_headings', instruction, accepted: ['iii'], question_data: { statement: 'Section B', options } }),
      ]),
    );
    expect(r.questions).toHaveLength(1);
    const m = r.questions[0];
    expect(m).toMatchObject({ questionType: 'matching_headings', numbers: [1, 2], marks: 2 });
    expect(m.payload).toMatchObject({ primitive: 'classification_grid' });
    const items = (m.payload as { items: Array<{ id: string; correct_category_id: string }> }).items;
    expect(items.map((i) => [i.id, i.correct_category_id])).toEqual([['1', 'ii'], ['2', 'iii']]);
    // The corpus answer sheet grades correctly through the real grader.
    const full = gradeQuestion(m.payload, {
      primitive: QuestionPrimitive.CLASSIFICATION_GRID,
      assignments: { '1': 'ii', '2': 'iii' },
    });
    expect(full.marksAwarded).toBe(2);
  });

  // KNOWN ISSUE: single-letter codes are upper-cased, so the roman numeral
  // "i" becomes the category "I" while "ii"/"iii" stay lower case. Grading is
  // case-insensitive so scores are unaffected, but the heading labels differ.
  it('KNOWN ISSUE: roman numeral "i" is upper-cased to "I" in the heading categories', () => {
    const options = [
      { code: 'i', label: 'Heading one' },
      { code: 'ii', label: 'Heading two' },
    ];
    const r = mapPtpPaper(
      paper([
        q({ number: 1, question_type_code: 'list_of_headings', instruction: 'Choose.', accepted: ['ii'], question_data: { statement: 'A', options } }),
      ]),
    );
    const cats = (r.questions[0].payload as { categories: Array<{ id: string }> }).categories.map((c) => c.id);
    expect(cats).toEqual(['I', 'ii']);
  });

  it('groups "choose TWO letters" questions into one multi-select covering both numbers', () => {
    const options = ['A', 'B', 'C', 'D', 'E'].map((c) => ({ code: c, label: `${c.toLowerCase()}1` }));
    const instruction = 'Choose TWO letters, A–E.';
    const r = mapPtpPaper(
      paper([
        q({ number: 1, question_type_code: 'multiple_choice', instruction, accepted: ['A'], question_data: { statement: 'Which two?', options } }),
        q({ number: 2, question_type_code: 'multiple_choice', instruction, accepted: ['C'], question_data: { statement: 'Which two?', options } }),
      ]),
    );
    expect(r.questions).toHaveLength(1);
    const m = r.questions[0];
    expect(m).toMatchObject({ questionType: 'multiple_choice_multi', numbers: [1, 2], marks: 2 });
    expect((m.payload as { correct_answers: string[] }).correct_answers).toEqual(['A', 'C']);
    expect(getAnswerSheetSlots(m.payload)).toEqual(['1', '2']);
  });

  it('every mapped payload in a mixed paper is valid and gradable', () => {
    const r = mapPtpPaper(
      paper([
        q({ number: 1, question_type_code: 'yes_no_not_given', accepted: ['YES'], question_data: { statement: 'a' } }),
        q({ number: 2, question_type_code: 'true_false_not_given', accepted: ['TRUE'], question_data: { statement: 'b' } }),
        q({ number: 3, question_type_code: 'sentence_completion', accepted: ['lake'], question_data: { statement: 'A ______.' } }),
      ]),
    );
    for (const m of r.questions) {
      const graded = gradeQuestion(m.payload, null);
      expect(graded.marksPossible).toBe(m.marks);
    }
  });
});
