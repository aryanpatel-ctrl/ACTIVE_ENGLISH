/**
 * IELTS_SO reading CMS block format → this platform's QuestionPayload primitives.
 *
 * Authoring stays in SO's block model (TrueFalseNotGiven, FillInTheBlanks, …).
 * Publish and live preview convert to the six CBT primitives students already sit.
 */

import { parseQuestionPayload, type QuestionPayload } from './question-payload';
import { QuestionPrimitive } from './question-primitives';

const CMS_BLOCK_TYPES = [
  'TrueFalseNotGiven',
  'YesNoNotGiven',
  'MultipleChoice',
  'CheckboxMultipleChoice',
  'MatchingTable',
  'HeadingsList',
  'TableCompletion',
  'FillInTheBlanks',
  'DragAndDropSummary',
] as const;

export type CmsBlockType = (typeof CMS_BLOCK_TYPES)[number];

export type CmsBlock = {
  id: string;
  type: CmsBlockType | string;
  config: Record<string, unknown>;
};

export type CmsMappedQuestion = {
  number: number;
  numbers: number[];
  part: number;
  questionType: string;
  payload: QuestionPayload;
  marks: number;
};

const TRUE_FALSE = [
  { id: 'TRUE', label: 'TRUE' },
  { id: 'FALSE', label: 'FALSE' },
  { id: 'NOT GIVEN', label: 'NOT GIVEN' },
];

const YES_NO = [
  { id: 'YES', label: 'YES' },
  { id: 'NO', label: 'NO' },
  { id: 'NOT GIVEN', label: 'NOT GIVEN' },
];

const PLACEHOLDER_RE = /\{\{([^}]+)\}\}/g;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function str(value: unknown, fallback = ''): string {
  return value == null ? fallback : String(value);
}

/** Accept SO `{ type, config }` blocks and flattened `{ type, questions, ... }` rows. */
function normalizeCmsBlock(block: unknown): CmsBlock {
  const raw = asRecord(block);
  const id = str(raw.id) || `block-${Math.random().toString(36).slice(2)}`;
  const type = str(raw.type);
  if (raw.config && typeof raw.config === 'object' && !Array.isArray(raw.config)) {
    return { id, type, config: asRecord(raw.config) };
  }
  const config = { ...raw };
  delete config.id;
  delete config.type;
  return { id, type, config };
}

function normalizeCmsBlocks(blocks: unknown): CmsBlock[] {
  return asArray(blocks).map(normalizeCmsBlock);
}

function placeholdersIn(text: string): string[] {
  const ids: string[] = [];
  const re = new RegExp(PLACEHOLDER_RE.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    ids.push(match[1].trim());
  }
  return ids;
}

function replacePlaceholders(text: string, idToNumber: Record<string, number>): string {
  return text.replace(PLACEHOLDER_RE, (_, rawId: string) => {
    const id = String(rawId).trim();
    const num = idToNumber[id];
    return num != null ? `(${num})` : `(${id.replace(/^q/i, '') || id})`;
  });
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<(?!\/?img\b)[^>]+>/gi, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countCmsQuestions(blocks: CmsBlock[]): number {
  let count = 0;
  for (const block of normalizeCmsBlocks(blocks)) {
    const config = asRecord(block.config);
    const type = String(block.type);
    if (
      type === 'TrueFalseNotGiven' ||
      type === 'YesNoNotGiven' ||
      type === 'MultipleChoice'
    ) {
      count += asArray(config.questions).length;
    } else if (type === 'CheckboxMultipleChoice') {
      count += asArray<Record<string, unknown>>(config.questions).reduce(
        (acc, q) => acc + (Number(q.limit) || 1),
        0,
      );
    } else if (type === 'MatchingTable') {
      count += asArray(config.statements).length;
    } else if (type === 'FillInTheBlanks' || type === 'DragAndDropSummary') {
      for (const template of asArray<string>(config.templates)) {
        count += placeholdersIn(str(template)).length;
      }
    } else if (type === 'HeadingsList') {
      if (Array.isArray(config.passageBlanks)) {
        count += config.passageBlanks.length;
      } else {
        count += Object.keys(asRecord(config.correctAnswers)).length;
      }
    } else if (type === 'TableCompletion') {
      for (const row of asArray(config.rows)) {
        const cells = Array.isArray(row)
          ? row
          : asArray((asRecord(row) as { cells?: unknown }).cells);
        for (const cell of cells) {
          count += placeholdersIn(str(cell)).length;
        }
      }
    }
  }
  return count;
}

type CmsConvertOptions = {
  /** Re-assign sequential numbers. Default true for publish. Live preview should pass false. */
  renumber?: boolean;
  /** First question number when `renumber` is true. Default 1. */
  startNumber?: number;
};

export function renumberCmsBlocks(blocks: CmsBlock[], startNumber = 1): CmsBlock[] {
  return renumberCmsBlocksWithPassage(blocks, '', startNumber).blocks;
}

export function renumberCmsBlocksWithPassage(
  blocks: CmsBlock[],
  passageHtml: string,
  startNumber = 1
): { blocks: CmsBlock[]; passageHtml: string } {
  let currentNum = startNumber;
  
  // First, find if we have a HeadingsList block to renumber the passage HTML
  let newPassageHtml = passageHtml || '';
  
  const renumberedBlocks = normalizeCmsBlocks(blocks).map((block) => {
    const config = { ...asRecord(block.config) };
    const type = String(block.type);

    if (
      type === 'TrueFalseNotGiven' ||
      type === 'YesNoNotGiven' ||
      type === 'MultipleChoice'
    ) {
      config.questions = asArray<Record<string, unknown>>(config.questions).map((q) => ({
        ...q,
        number: currentNum++,
      }));
    } else if (type === 'CheckboxMultipleChoice') {
      config.questions = asArray<Record<string, unknown>>(config.questions).map((q) => {
        const limit = Number(q.limit) || 1;
        const numbers: number[] = [];
        for (let i = 0; i < limit; i += 1) numbers.push(currentNum++);
        return { ...q, numbers };
      });
    } else if (type === 'MatchingTable') {
      config.statements = asArray<Record<string, unknown>>(config.statements).map((stmt) => ({
        ...stmt,
        number: currentNum++,
      }));
    } else if (type === 'FillInTheBlanks' || type === 'DragAndDropSummary') {
      const newCorrect: Record<string, string> = {};
      const oldCorrect = asRecord(config.correctAnswers);
      config.templates = asArray<string>(config.templates).map((template) =>
        str(template).replace(PLACEHOLDER_RE, (_match, oldId: string) => {
          const newId = `q${currentNum++}`;
          const prev = oldCorrect[String(oldId).trim()];
          if (prev !== undefined) newCorrect[newId] = str(prev);
          return `{{${newId}}}`;
        }),
      );
      config.correctAnswers = newCorrect;
    } else if (type === 'HeadingsList') {
      const newCorrect: Record<string, string> = {};
      const oldCorrect = asRecord(config.correctAnswers);
      const newBlanks: string[] = [];
      
      newPassageHtml = newPassageHtml.replace(PLACEHOLDER_RE, (_match, oldId: string) => {
        const newId = `q${currentNum++}`;
        const prev = oldCorrect[String(oldId).trim()];
        if (prev !== undefined) newCorrect[newId] = str(prev);
        newBlanks.push(newId);
        return `{{${newId}}}`;
      });
      config.correctAnswers = newCorrect;
      config.passageBlanks = newBlanks;
    } else if (type === 'TableCompletion') {
      const newCorrect: Record<string, string> = {};
      const oldCorrect = asRecord(config.correctAnswers);
      config.rows = asArray(config.rows).map((row) => {
        const cells = Array.isArray(row) ? row : asArray(asRecord(row).cells);
        return cells.map((cell) =>
          str(cell).replace(PLACEHOLDER_RE, (_match, oldId: string) => {
            const newId = `q${currentNum++}`;
            const prev = oldCorrect[String(oldId).trim()];
            if (prev !== undefined) newCorrect[newId] = str(prev);
            return `{{${newId}}}`;
          }),
        );
      });
      config.correctAnswers = newCorrect;
    }

    return { ...block, config };
  });
  
  return { blocks: renumberedBlocks, passageHtml: newPassageHtml };
}

function choiceLegend(instruction: string, isYesNo: boolean): string {
  const agree = isYesNo ? 'YES' : 'TRUE';
  const disagree = isYesNo ? 'NO' : 'FALSE';
  const claims = isYesNo ? 'claims of the writer' : 'information';
  if (/\b(TRUE|YES)\b/i.test(instruction) && /NOT GIVEN/i.test(instruction)) {
    return instruction;
  }
  const legend = [
    `${agree} if the statement agrees with the ${claims}`,
    `${disagree} if the statement contradicts the ${claims}`,
    'NOT GIVEN if it is impossible to say what the writer thinks about this',
  ].join('\n');
  const base = instruction.trim();
  return base ? `${base}\n${legend}` : legend;
}

function radioQuestion(
  number: number,
  part: number,
  questionType: string,
  prompt: string,
  options: Array<{ id: string; label: string }>,
  correct: string,
  instructions?: string,
): CmsMappedQuestion {
  const correctId =
    options.find((o) => o.id === correct)?.id ||
    options.find((o) => o.id.toLowerCase() === String(correct).toLowerCase())?.id ||
    correct;
  return {
    number,
    numbers: [number],
    part,
    questionType,
    marks: 1,
    payload: parseQuestionPayload({
      primitive: QuestionPrimitive.RADIO_SELECT,
      prompt: prompt || `Question ${number}`,
      options,
      correct_answer: correctId,
      instructions: instructions || undefined,
    }),
  };
}

export function cmsBlocksToQuestions(
  blocks: CmsBlock[],
  part: number,
  options: { startNumber?: number; renumber?: boolean; passageHtml?: string } = {},
): CmsMappedQuestion[] {
  const { startNumber = 1, renumber = true, passageHtml = '' } = options;
  let currentNum = startNumber;
  const numbered = renumber
    ? renumberCmsBlocksWithPassage(normalizeCmsBlocks(blocks), passageHtml, startNumber).blocks
    : normalizeCmsBlocks(blocks);
  const out: CmsMappedQuestion[] = [];

  for (const block of numbered) {
    const config = asRecord(block.config);
    const instruction = str(config.instruction);
    const type = String(block.type);

    if (type === 'TrueFalseNotGiven' || type === 'YesNoNotGiven') {
      const isYn = type === 'YesNoNotGiven';
      const options = isYn ? YES_NO : TRUE_FALSE;
      const questionType = isYn ? 'yes_no_not_given' : 'true_false_not_given';
      for (const q of asArray<Record<string, unknown>>(config.questions)) {
        const number = Number(q.number) || out.length + 1;
        out.push(
          radioQuestion(
            number,
            part,
            questionType,
            str(q.statement, `Question ${number}`),
            options,
            str(q.correctAnswer || q.answer, options[0].id),
            choiceLegend(instruction, isYn),
          ),
        );
      }
      continue;
    }

    if (type === 'MultipleChoice') {
      for (const q of asArray<Record<string, unknown>>(config.questions)) {
        const number = Number(q.number) || out.length + 1;
        const options = asArray<Record<string, unknown>>(q.options).map((opt) => ({
          id: str(opt.id),
          label: str(opt.text) || str(opt.label) || str(opt.id),
        }));
        if (options.length < 2) continue;
        out.push(
          radioQuestion(
            number,
            part,
            'multiple_choice_one',
            str(q.text, `Question ${number}`),
            options,
            str(q.correctAnswer || q.answer, options[0].id),
            instruction,
          ),
        );
      }
      continue;
    }

    if (type === 'CheckboxMultipleChoice') {
      for (const q of asArray<Record<string, unknown>>(config.questions)) {
        const numbers = asArray<number>(q.numbers).map(Number).filter((n) => n > 0);
        const limit = Number(q.limit) || numbers.length || 1;
        const slots =
          numbers.length >= limit
            ? numbers.slice(0, limit).map(String)
            : Array.from({ length: limit }, (_, i) => String((numbers[0] || out.length + 1) + i));
        const options = asArray<Record<string, unknown>>(q.options).map((opt) => ({
          id: str(opt.id),
          label: str(opt.text) || str(opt.label) || str(opt.id),
        }));
        if (options.length < 2) continue;
        const corrects = asArray<string>(q.correctAnswers || q.answers)
          .map(String)
          .filter(Boolean);
        if (!corrects.length) continue;
        const first = Number(slots[0]) || out.length + 1;
        out.push({
          number: first,
          numbers: slots.map(Number),
          part,
          questionType: 'multiple_choice_multi',
          marks: limit,
          payload: parseQuestionPayload({
            primitive: QuestionPrimitive.CHECKBOX_MULTI,
            prompt: str(q.statement) || str(q.text) || `Questions ${slots[0]}–${slots[slots.length - 1]}`,
            options,
            correct_answers: corrects,
            required_selections: limit,
            answer_slots: slots,
            instructions: instruction || undefined,
          }),
        });
      }
      continue;
    }

    if (type === 'MatchingTable') {
      const statements = asArray<Record<string, unknown>>(config.statements);
      const options = asArray<Record<string, unknown>>(config.options);
      if (statements.length < 1 || options.length < 2) continue;
      const hideBox = Boolean(config.hideOptionsBox);
      const categories = options.map((opt) => ({
        id: str(opt.id),
        label: hideBox ? str(opt.id) : str(opt.text) || str(opt.label) || str(opt.id),
      }));
      const items = statements.map((stmt) => {
        const number = Number(stmt.number);
        return {
          id: String(number),
          label: str(stmt.text, `Question ${number}`),
          correct_category_id: str(stmt.correctAnswer || stmt.answer, categories[0].id),
        };
      });
      const numbers = items.map((item) => Number(item.id));
      out.push({
        number: numbers[0],
        numbers,
        part,
        questionType: hideBox ? 'matching_information' : 'matching_features',
        marks: numbers.length,
        payload: parseQuestionPayload({
          primitive: QuestionPrimitive.CLASSIFICATION_GRID,
          prompt: instruction || 'Match each item to the correct option.',
          categories,
          items,
          instructions: instruction || undefined,
        }),
      });
      continue;
    }

    if (type === 'FillInTheBlanks') {
      const templates = asArray<string>(config.templates).map((t) => stripHtml(str(t)));
      const correct = asRecord(config.correctAnswers);
      const idToNumber: Record<string, number> = {};
      const blanks: Array<{ id: string; correct_answers: string[] }> = [];
      const numbers: number[] = [];
      for (const template of templates) {
        for (const oldId of placeholdersIn(template)) {
          const numMatch = oldId.match(/\d+/);
          const num = numMatch ? Number(numMatch[0]) : numbers.length + 1;
          idToNumber[oldId] = num;
          numbers.push(num);
          const ans = str(correct[oldId]).trim();
          blanks.push({
            id: String(num),
            correct_answers: ans ? [ans] : ['_'],
          });
        }
      }
      if (!blanks.length) continue;
      const prompt = templates.map((t) => replacePlaceholders(t, idToNumber)).join('\n');
      out.push({
        number: numbers[0],
        numbers,
        part,
        questionType: 'note_completion',
        marks: blanks.length,
        payload: parseQuestionPayload({
          primitive: QuestionPrimitive.TEXT_BLANK,
          prompt: prompt || 'Complete the notes.',
          blanks,
          layout: 'notes',
          instructions: instruction || undefined,
        }),
      });
      continue;
    }

    if (type === 'TableCompletion') {
      const correct = asRecord(config.correctAnswers);
      const headers = asArray<string>(config.headers).map((h) => str(h));
      const idToNumber: Record<string, number> = {};
      const blanks: Array<{ id: string; correct_answers: string[] }> = [];
      const numbers: number[] = [];
      const rows = asArray(config.rows).map((row) => {
        const cells = Array.isArray(row) ? row : asArray(asRecord(row).cells);
        return cells.map((cell) => {
          let text = str(cell);
          for (const oldId of placeholdersIn(text)) {
            if (idToNumber[oldId] == null) {
              const numMatch = oldId.match(/\d+/);
              const num = numMatch ? Number(numMatch[0]) : numbers.length + 1;
              idToNumber[oldId] = num;
              numbers.push(num);
              const ans = str(correct[oldId]).trim();
              blanks.push({
                id: String(num),
                correct_answers: ans ? [ans] : ['_'],
              });
            }
          }
          return replacePlaceholders(text, idToNumber);
        });
      });
      if (!blanks.length) continue;
      out.push({
        number: numbers[0],
        numbers,
        part,
        questionType: 'table_completion',
        marks: blanks.length,
        payload: parseQuestionPayload({
          primitive: QuestionPrimitive.TEXT_BLANK,
          prompt: instruction || 'Complete the table.',
          blanks,
          layout: 'table',
          table: { headers, rows },
          instructions: instruction || undefined,
        }),
      });
      continue;
    }

    if (type === 'DragAndDropSummary') {
      const templates = asArray<string>(config.templates).map((t) => str(t));
      const correct = asRecord(config.correctAnswers);
      const options = asArray<Record<string, unknown>>(config.options).map((opt) => ({
        id: str(opt.id),
        label: str(opt.text) || str(opt.label) || str(opt.id),
      }));
      if (options.length < 2) continue;
      const idToNumber: Record<string, number> = {};
      const blanks: Array<{ id: string; correct_answer: string }> = [];
      const numbers: number[] = [];
      const htmlTemplates = templates.map((template) =>
        str(template).replace(PLACEHOLDER_RE, (_match, oldId: string) => {
          const key = String(oldId).trim();
          if (idToNumber[key] == null) {
            const numMatch = key.match(/\d+/);
            const num = numMatch ? Number(numMatch[0]) : numbers.length + 1;
            idToNumber[key] = num;
            numbers.push(num);
            const ans = str(correct[key]).trim();
            blanks.push({
              id: String(num),
              correct_answer: ans || '_',
            });
          }
          return `{{${idToNumber[key]}}}`;
        }),
      );
      if (!blanks.length) continue;
      const plainPrompt =
        stripHtml(htmlTemplates.join('\n')) ||
        htmlTemplates.join('\n').replace(PLACEHOLDER_RE, '($1)') ||
        'Complete the summary.';
      const subInstruction =
        str(config.subInstruction) ||
        'Write the correct letter, A-G, in boxes on your answer sheet.';
      out.push({
        number: numbers[0],
        numbers,
        part,
        questionType: 'summary_completion_list',
        marks: blanks.length,
        payload: parseQuestionPayload({
          primitive: QuestionPrimitive.DRAG_DROP_BANK,
          prompt: plainPrompt,
          bank: options,
          blanks,
          layout: 'cms_summary',
          templates: htmlTemplates,
          sub_instruction: subInstruction,
          instructions: [instruction, subInstruction].filter(Boolean).join('\n') || undefined,
        }),
      });
      continue;
    }

    if (type === 'HeadingsList') {
      const correct = asRecord(config.correctAnswers);
      const options = asArray<Record<string, unknown>>(config.options).map((opt) => ({
        id: str(opt.id),
        label: str(opt.text) || str(opt.label) || str(opt.id),
      }));
      if (options.length < 2) continue;
      
      const blanks: Array<{ id: string; correct_answer: string }> = [];
      const numbers: number[] = [];
      
      // Look for explicitly saved blanks first, fallback to correctAnswers keys if older block
      let sortedKeys: string[] = [];
      if (Array.isArray(config.passageBlanks) && config.passageBlanks.length > 0) {
        sortedKeys = config.passageBlanks.map(String);
      } else {
        sortedKeys = Object.keys(correct).sort((a, b) => {
          const numA = a.match(/\d+/) ? Number(a.match(/\d+/)![0]) : 0;
          const numB = b.match(/\d+/) ? Number(b.match(/\d+/)![0]) : 0;
          return numA - numB;
        });
      }
      
      
      for (const key of sortedKeys) {
        const numMatch = key.match(/\d+/);
        const num = numMatch ? Number(numMatch[0]) : numbers.length + startNumber;
        numbers.push(num);
        blanks.push({
          id: String(num),
          correct_answer: str(correct[key]).trim() || '_',
        });
      }
      
      if (!blanks.length) continue;
      const subInstruction =
        str(config.subInstruction) ||
        'Write the correct number, i-x, in boxes on your answer sheet.';
      out.push({
        number: numbers[0],
        numbers,
        part,
        questionType: 'matching_headings',
        marks: blanks.length,
        payload: parseQuestionPayload({
          primitive: QuestionPrimitive.DRAG_DROP_BANK,
          prompt: 'Choose the correct heading.',
          bank: options,
          blanks,
          layout: 'cms_summary',
          templates: [],
          sub_instruction: undefined,
          instructions: undefined,
        }),
      });
      continue;
    }

  }

  return out;
}

export function defaultCmsBlockConfig(type: CmsBlockType): Record<string, unknown> {
  switch (type) {
    case 'TrueFalseNotGiven':
      return {
        instruction: 'Do the following statements agree with the information?',
        questions: [
          { id: 'q1', number: 1, statement: 'First statement', correctAnswer: 'TRUE' },
          { id: 'q2', number: 2, statement: 'Second statement', correctAnswer: 'FALSE' },
        ],
      };
    case 'YesNoNotGiven':
      return {
        instruction: 'Do the following statements agree with the claims of the writer?',
        questions: [
          { id: 'q1', number: 1, statement: 'First statement', correctAnswer: 'YES' },
          { id: 'q2', number: 2, statement: 'Second statement', correctAnswer: 'NO' },
        ],
      };
    case 'MultipleChoice':
      return {
        instruction: 'Choose the correct letter, A, B, C or D.',
        questions: [
          {
            id: 'q1',
            number: 1,
            text: 'Question text here',
            options: [
              { id: 'A', text: 'Option A' },
              { id: 'B', text: 'Option B' },
              { id: 'C', text: 'Option C' },
              { id: 'D', text: 'Option D' },
            ],
            correctAnswer: 'A',
          },
        ],
      };
    case 'CheckboxMultipleChoice':
      return {
        instruction: 'Choose TWO letters, A-E.',
        questions: [
          {
            id: 'q1',
            numbers: [1, 2],
            statement: 'Which TWO of the following statements are true?',
            limit: 2,
            options: [
              { id: 'A', text: 'Option A' },
              { id: 'B', text: 'Option B' },
              { id: 'C', text: 'Option C' },
              { id: 'D', text: 'Option D' },
              { id: 'E', text: 'Option E' },
            ],
            correctAnswers: ['A', 'C'],
          },
        ],
      };
    case 'MatchingTable':
      return {
        instruction: 'Match each statement with the correct person.',
        hideOptionsBox: false,
        statements: [
          { id: 'q1', number: 1, text: 'This person said something cool', correctAnswer: 'A' },
          { id: 'q2', number: 2, text: 'This person discovered a thing', correctAnswer: 'B' },
        ],
        options: [
          { id: 'A', text: 'John Doe' },
          { id: 'B', text: 'Jane Smith' },
          { id: 'C', text: 'Albert Einstein' },
        ],
      };
    case 'HeadingsList':
      return {
        instruction: 'Choose the correct heading for each section from the list of headings below.',
        subInstruction: 'Write the correct number, i-x, in boxes on your answer sheet.',
        options: [
          { id: 'i', text: 'The importance of planning' },
          { id: 'ii', text: 'Historical background' },
          { id: 'iii', text: 'Future prospects' },
        ],
        correctAnswers: { q1: 'i', q2: 'ii' },
      };
    case 'TableCompletion':
      return {
        instruction: 'Complete the table below. Choose ONE WORD ONLY.',
        headers: ['City', 'Population', 'Main Industry'],
        rows: [
          ['London', '9 million', '{{q1}}'],
          ['Tokyo', '{{q2}}', 'Technology'],
        ],
        correctAnswers: { q1: 'Finance', q2: '14 million' },
      };
    case 'FillInTheBlanks':
      return {
        instruction: 'Complete the notes below.',
        templates: ['The main cause was {{q1}} and {{q2}}.'],
        correctAnswers: { q1: 'pollution', q2: 'deforestation' },
      };
    case 'DragAndDropSummary':
      return {
        instruction: 'Complete the summary using the list of words, A-G, below.',
        subInstruction: 'Write the correct letter, A-G, in boxes on your answer sheet.',
        templates: ['The research showed that {{q1}} was completely {{q2}}.'],
        options: [
          { id: 'A', text: 'successful' },
          { id: 'B', text: 'failed' },
          { id: 'C', text: 'hypothesis' },
        ],
        correctAnswers: { q1: 'C', q2: 'A' },
      };
    default:
      return {};
  }
}
