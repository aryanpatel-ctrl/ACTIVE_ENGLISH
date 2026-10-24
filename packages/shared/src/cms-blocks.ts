/**
 * IELTS_SO reading CMS block format → this platform's QuestionPayload primitives.
 *
 * Authoring stays in SO's block model (TrueFalseNotGiven, FillInTheBlanks, …).
 * Publish and live preview convert to the six CBT primitives students already sit.
 */

import { z } from 'zod';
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

/**
 * "IN ANY ORDER" answers: a block may list sets of placeholder ids whose
 * answers can be typed in any of those boxes, e.g. `anyOrderGroups: [['q25', 'q26', 'q27']]`.
 * Returns the `order_group` label for one placeholder, or nothing.
 */
function orderGroupFor(config: Record<string, unknown>, oldId: string): { order_group?: string } {
  const groups = asArray<unknown>(config.anyOrderGroups);
  for (let index = 0; index < groups.length; index += 1) {
    if (asArray<unknown>(groups[index]).map((v) => str(v)).includes(oldId)) {
      return { order_group: `any-order-${index + 1}` };
    }
  }
  return {};
}

/** After placeholders are renumbered, carry `anyOrderGroups` over to the new ids. */
function remapAnyOrderGroups(config: Record<string, unknown>, idMap: Record<string, string>): void {
  if (!Array.isArray(config.anyOrderGroups)) return;
  config.anyOrderGroups = config.anyOrderGroups.map((group) =>
    asArray<unknown>(group).map((id) => idMap[str(id).trim()] ?? str(id)),
  );
}

/**
 * How many question numbers (= marks) a "choose several" question takes. Normally the number of
 * letters to choose; `marks` overrides it for tests that ask for two letters but give one mark.
 */
function checkboxMarks(q: Record<string, unknown>): number {
  const marks = Number(q.marks);
  return Number.isInteger(marks) && marks > 0 ? marks : Number(q.limit) || 1;
}

/**
 * Blanks authored out of reading order (a table numbered down its columns) keep their relative
 * order when renumbered, so the blank authored as 38 stays the sixth of six. Returns old id ->
 * new id, or null when the ids are not distinct whole numbers (then positions decide, as before).
 */
function rankedPlaceholderIds(oldIds: string[], start: number): Map<string, string> | null {
  const ids = oldIds.map((id) => String(id).trim());
  const nums = ids.map((id) => {
    const m = id.match(/^q?(\d+)$/i);
    return m ? Number(m[1]) : Number.NaN;
  });
  if (!nums.length || nums.some((n) => !Number.isInteger(n)) || new Set(nums).size !== nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  return new Map(ids.map((id, index) => [id, `q${start + sorted.indexOf(nums[index])}`]));
}

/**
 * The same picture uploaded more than once differs only in its Cloudinary version (`/v123/`), and
 * was drawn once per copy. Keep one per file, the newest upload.
 */
function uniqueImageUrls(urls: string[]): string[] {
  const version = (url: string) => Number(/\/v(\d+)\//.exec(url)?.[1] ?? 0);
  const best = new Map<string, string>();
  for (const url of urls) {
    const key = url.replace(/\/v\d+\//, '/');
    const seen = best.get(key);
    if (seen === undefined || version(url) > version(seen)) best.set(key, url);
  }
  return [...best.values()];
}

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

function extractImageUrls(html: string): string[] {
  const urls: string[] = [];
  const matches = String(html).matchAll(/<img[^>]+src=["']([^"']+)["']/gi);
  for (const m of matches) {
    if (m[1]) urls.push(m[1]);
  }
  return urls;
}

function stripHtml(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<img[^>]*>/gi, '')
    .replace(/<[^>]+>/gi, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function fixBlankSpacing(text: string): string {
  if (typeof text !== 'string') return text;
  let s = text.replace(/([A-Za-z0-9,\?:;!])\{\{q(\d+)\}\}/g, '$1 {{q$2}}');
  s = s.replace(/\{\{q(\d+)\}\}([A-Za-z0-9\(\[\{“"‘])/g, '{{q$1}} $2');
  s = s.replace(/[ \t]+\{\{q(\d+)\}\}/g, ' {{q$1}}');
  s = s.replace(/\{\{q(\d+)\}\}[ \t]+/g, '{{q$1}} ');
  return s;
}

export function stripLeadingQuestionNumbers(text: string, correctAnswers?: Record<string, unknown>): string {
  if (typeof text !== 'string') return text;
  const blockQNums = new Set(Object.keys(correctAnswers || {}).map((k) => k.replace(/\D/g, '')));
  const lines = text.split('\n');
  const cleanedLines = lines.map((line) => {
    const m = line.match(/^(\s*)([1-9]|[1-3][0-9]|40)[\.\)]\s*(.*)$/);
    if (!m) return line;
    const prefix = m[1];
    const qNum = m[2];
    const rest = m[3];
    if (blockQNums.size === 0 || blockQNums.has(qNum)) {
      return prefix + rest;
    }
    return line;
  });
  return cleanedLines.join('\n');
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
        (acc, q) => acc + checkboxMarks(q),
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
        const count = checkboxMarks(q);
        const numbers: number[] = [];
        for (let i = 0; i < count; i += 1) numbers.push(currentNum++);
        return { ...q, numbers };
      });
    } else if (type === 'MatchingTable') {
      config.statements = asArray<Record<string, unknown>>(config.statements).map((stmt) => ({
        ...stmt,
        number: currentNum++,
      }));
    } else if (type === 'FillInTheBlanks' || type === 'DragAndDropSummary') {
      const newCorrect: Record<string, string> = {};
      const idMap: Record<string, string> = {};
      const oldCorrect = asRecord(config.correctAnswers);
      const allIds = asArray<string>(config.templates).flatMap((t) => [...str(t).matchAll(PLACEHOLDER_RE)].map((m) => m[1]));
      const ranked = rankedPlaceholderIds(allIds, currentNum);
      if (ranked) currentNum += allIds.length;
      config.templates = asArray<string>(config.templates).map((template) =>
        str(template).replace(PLACEHOLDER_RE, (_match, oldId: string) => {
          const newId = ranked ? (ranked.get(String(oldId).trim()) as string) : `q${currentNum++}`;
          idMap[String(oldId).trim()] = newId;
          const prev = oldCorrect[String(oldId).trim()];
          if (prev !== undefined) newCorrect[newId] = str(prev);
          return `{{${newId}}}`;
        }),
      );
      config.correctAnswers = newCorrect;
      remapAnyOrderGroups(config, idMap);
    } else if (type === 'HeadingsList') {
      const newCorrect: Record<string, string> = {};
      const oldCorrect = asRecord(config.correctAnswers);
      const newBlanks: string[] = [];
      
      // If passage does not have placeholders, try auto-injecting for known paragraphs
      if (!PLACEHOLDER_RE.test(newPassageHtml) && Array.isArray(config.paragraphs) && config.paragraphs.length > 0) {
        for (const p of config.paragraphs as Array<Record<string, unknown>>) {
          const letter = String(p.label || '').replace(/Paragraph\s*/i, '').trim();
          if (!letter || letter.length > 2) continue;
          const targetNum = Number(p.number) || currentNum;
          const qId = `q${targetNum}`;
          
          const regexes = [
            new RegExp(`(^|\\n\\n|\\n)<p><strong>${letter}[\\.:\\s<]`, 'i'),
            new RegExp(`(^|\\n\\n|\\n)<p>${letter}[\\.:\\s<]`, 'i'),
            new RegExp(`(^|\\n\\n|\\n)Paragraph\\s+${letter}[\\.:\\s]`, 'i'),
            new RegExp(`(^|\\n\\n|\\n)${letter}\\s{2,}`, 'i'),
            new RegExp(`(^|\\n\\n|\\n)${letter}\\.\\s+`, 'i'),
            new RegExp(`(^|\\n\\n|\\n)${letter}\\s+`, 'i'),
          ];
          for (const reg of regexes) {
            if (reg.test(newPassageHtml)) {
              newPassageHtml = newPassageHtml.replace(reg, (match, prefix) => {
                return `${prefix || ''}<p>{{${qId}}}</p>\n` + match.slice((prefix || '').length);
              });
              break;
            }
          }
        }
      }

      if (PLACEHOLDER_RE.test(newPassageHtml)) {
        newPassageHtml = newPassageHtml.replace(PLACEHOLDER_RE, (_match, oldId: string) => {
          const newId = `q${currentNum++}`;
          const prev = oldCorrect[String(oldId).trim()];
          if (prev !== undefined) newCorrect[newId] = str(prev);
          newBlanks.push(newId);
          return `{{${newId}}}`;
        });
        config.correctAnswers = newCorrect;
        config.passageBlanks = newBlanks;
      } else {
        // No placeholders in passage HTML: preserve and renumber paragraphs / blanks
        const paragraphs = asArray<Record<string, unknown>>(config.paragraphs);
        if (paragraphs.length > 0) {
          const renumberedParagraphs = paragraphs.map((p) => {
            const num = currentNum++;
            const newId = `q${num}`;
            const ans = str(p.answer || p.correctAnswer || oldCorrect[String(p.number)] || oldCorrect[`q${p.number}`] || '');
            newCorrect[newId] = ans;
            newBlanks.push(newId);
            return { ...p, number: num };
          });
          config.paragraphs = renumberedParagraphs;
          config.correctAnswers = newCorrect;
          config.passageBlanks = newBlanks;
        } else {
          const keys = Array.isArray(config.passageBlanks) && config.passageBlanks.length > 0
            ? config.passageBlanks.map(String)
            : Object.keys(oldCorrect).sort((a, b) => {
                const numA = a.match(/\d+/) ? Number(a.match(/\d+/)![0]) : 0;
                const numB = b.match(/\d+/) ? Number(b.match(/\d+/)![0]) : 0;
                return numA - numB;
              });
          for (const oldId of keys) {
            const newId = `q${currentNum++}`;
            newCorrect[newId] = str(oldCorrect[oldId]);
            newBlanks.push(newId);
          }
          config.correctAnswers = newCorrect;
          config.passageBlanks = newBlanks;
        }
      }
    } else if (type === 'TableCompletion') {
      const newCorrect: Record<string, string> = {};
      const idMap: Record<string, string> = {};
      const oldCorrect = asRecord(config.correctAnswers);
      const tableCells = asArray(config.rows).flatMap((row) => (Array.isArray(row) ? row : asArray(asRecord(row).cells)));
      const allIds = [
        ...str(config.lead || config.prompt).matchAll(PLACEHOLDER_RE),
        ...tableCells.flatMap((cell) => [...str(cell).matchAll(PLACEHOLDER_RE)]),
      ].map((m) => m[1]);
      const ranked = rankedPlaceholderIds(allIds, currentNum);
      if (ranked) currentNum += allIds.length;
      if (config.lead || config.prompt) {
        const lead = str(config.lead || config.prompt);
        if (PLACEHOLDER_RE.test(lead)) {
          config.lead = lead.replace(PLACEHOLDER_RE, (_match, oldId: string) => {
            const newId = ranked ? (ranked.get(String(oldId).trim()) as string) : `q${currentNum++}`;
            idMap[String(oldId).trim()] = newId;
            const prev = oldCorrect[String(oldId).trim()];
            if (prev !== undefined) newCorrect[newId] = str(prev);
            return `{{${newId}}}`;
          });
        }
      }
      config.rows = asArray(config.rows).map((row) => {
        const cells = Array.isArray(row) ? row : asArray(asRecord(row).cells);
        return cells.map((cell) =>
          str(cell).replace(PLACEHOLDER_RE, (_match, oldId: string) => {
            const newId = ranked ? (ranked.get(String(oldId).trim()) as string) : `q${currentNum++}`;
            idMap[String(oldId).trim()] = newId;
            const prev = oldCorrect[String(oldId).trim()];
            if (prev !== undefined) newCorrect[newId] = str(prev);
            return `{{${newId}}}`;
          }),
        );
      });
      config.correctAnswers = newCorrect;
      remapAnyOrderGroups(config, idMap);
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
  const notGiven = isYesNo
    ? 'NOT GIVEN if it is impossible to say what the writer thinks about this'
    : 'NOT GIVEN if there is no information on this';
  const legend = [
    `${agree} if the statement agrees with the ${claims}`,
    `${disagree} if the statement contradicts the ${claims}`,
    notGiven,
  ].join('\n');
  const base = instruction.trim();
  return base ? `${base}\n${legend}` : legend;
}

/** The option an authored answer refers to (exact, any case, or one of a "B/C" list); null when none. */
function resolveOptionId(options: Array<{ id: string }>, correct: string): string | null {
  const parts = String(correct).split(/[\/,]/).map((s) => s.trim().toLowerCase());
  return (
    options.find((o) => o.id === correct)?.id ||
    options.find((o) => o.id.toLowerCase() === String(correct).toLowerCase())?.id ||
    options.find((o) => parts.includes(o.id.toLowerCase()))?.id ||
    null
  );
}

function radioQuestion(
  number: number,
  part: number,
  questionType: string,
  prompt: string,
  options: Array<{ id: string; label: string }>,
  correct: string,
  instructions?: string,
  imageUrl?: string,
  imageUrls?: string[],
): CmsMappedQuestion {
  const correctId = resolveOptionId(options, correct) || options[0]?.id || correct;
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
      ...(imageUrl ? { image_url: imageUrl } : {}),
      ...(imageUrls?.length ? { image_urls: imageUrls } : {}),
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
      const rawImageUrls = asArray<string>(config.image_urls);
      const blockImageUrl = str(config.imageUrl) || (rawImageUrls[0] ? str(rawImageUrls[0]) : undefined);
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
            blockImageUrl,
            rawImageUrls.length ? rawImageUrls : (blockImageUrl ? [blockImageUrl] : undefined),
          ),
        );
      }
      continue;
    }

    if (type === 'MultipleChoice') {
      const rawImageUrls = asArray<string>(config.image_urls);
      const blockImageUrl = str(config.imageUrl) || (rawImageUrls[0] ? str(rawImageUrls[0]) : undefined);
      for (const q of asArray<Record<string, unknown>>(config.questions)) {
        const number = Number(q.number) || out.length + 1;
        const options = asArray<Record<string, unknown>>(q.options).map((opt) => ({
          id: str(opt.id),
          label: str(opt.text) || str(opt.label) || str(opt.id),
        }));
        if (options.length < 2) continue;
        const qRawImageUrls = asArray<string>(q.image_urls);
        const qImageUrl = str(q.imageUrl || q.image_url) || (qRawImageUrls[0] ? str(qRawImageUrls[0]) : blockImageUrl);
        const qImageUrls = qRawImageUrls.length
          ? qRawImageUrls.map((u) => str(u)).filter(Boolean)
          : qImageUrl
            ? [qImageUrl]
            : rawImageUrls.length
              ? rawImageUrls
              : undefined;
        out.push(
          radioQuestion(
            number,
            part,
            'multiple_choice_one',
            str(q.prompt || q.text, `Question ${number}`),
            options,
            str(q.correctAnswer || q.answer, options[0].id),
            instruction,
            qImageUrl,
            qImageUrls,
          ),
        );
      }
      continue;
    }

    if (type === 'CheckboxMultipleChoice') {
      const rawImageUrls = asArray<string>(config.image_urls);
      const blockImageUrl = str(config.imageUrl) || (rawImageUrls[0] ? str(rawImageUrls[0]) : undefined);
      for (const q of asArray<Record<string, unknown>>(config.questions)) {
        const numbers = asArray<number>(q.numbers).map(Number).filter((n) => n > 0);
        const limit = Number(q.limit) || numbers.length || 1;
        const slots =
          numbers.length > 0
            ? numbers.map(String)
            : Array.from({ length: limit }, (_, i) => String((Number(q.number) || out.length + 1) + i));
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
        const qRawImageUrls = asArray<string>(q.image_urls);
        const qImageUrl = str(q.imageUrl || q.image_url) || (qRawImageUrls[0] ? str(qRawImageUrls[0]) : blockImageUrl);
        const qImageUrls = qRawImageUrls.length
          ? qRawImageUrls.map((u) => str(u)).filter(Boolean)
          : qImageUrl
            ? [qImageUrl]
            : rawImageUrls.length
              ? rawImageUrls
              : undefined;
        const lastOpt = options[options.length - 1]?.id || 'E';
        const countWord = limit === 2 ? 'TWO' : limit === 3 ? 'THREE' : limit === 4 ? 'FOUR' : limit === 5 ? 'FIVE' : String(limit);
        const derivedInstruction = instruction && instruction !== 'Choose the correct options.'
          ? instruction
          : `Choose ${countWord} letters, A–${lastOpt}.\n\nWrite your answers in boxes ${slots[0]}–${slots[slots.length - 1]} on your answer sheet.`;
        out.push({
          number: first,
          numbers: slots.map(Number),
          part,
          questionType: 'multiple_choice_multi',
          marks: slots.length,
          payload: parseQuestionPayload({
            primitive: QuestionPrimitive.CHECKBOX_MULTI,
            prompt: str(q.statement) || str(q.text) || `Questions ${slots[0]}–${slots[slots.length - 1]}`,
            options,
            correct_answers: corrects,
            required_selections: limit,
            answer_slots: slots,
            instructions: derivedInstruction,
            ...(qImageUrl ? { image_url: qImageUrl } : {}),
            ...(qImageUrls?.length ? { image_urls: qImageUrls } : {}),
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
      const rawImageUrls = asArray<string>(config.image_urls);
      const imageUrl = str(config.imageUrl) || (rawImageUrls[0] ? str(rawImageUrls[0]) : undefined);
      const imageUrls = rawImageUrls.length
        ? rawImageUrls.map((u) => str(u)).filter(Boolean)
        : imageUrl
          ? [imageUrl]
          : [];
      out.push({
        number: Math.min(...numbers),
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
          ...(imageUrl ? { image_url: imageUrl } : {}),
          ...(imageUrls.length ? { image_urls: imageUrls } : {}),
        }),
      });
      continue;
    }

    if (type === 'FillInTheBlanks') {
      const rawTemplates = asArray<string>(config.templates);
      const correct = asRecord(config.correctAnswers);
      const templates = rawTemplates.map((t) =>
        fixBlankSpacing(stripLeadingQuestionNumbers(stripHtml(str(t)), correct))
      );
      const idToNumber: Record<string, number> = {};
      const blanks: Array<{ id: string; correct_answers: string[]; order_group?: string }> = [];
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
            ...orderGroupFor(config, oldId),
          });
        }
      }
      if (!blanks.length) continue;
      const prompt = templates.map((t) => replacePlaceholders(t, idToNumber)).join('\n');
      const rawImageUrls = asArray<string>(config.image_urls);
      const singleImageUrl = str(config.imageUrl);
      const imageUrls: string[] = rawImageUrls.length
        ? rawImageUrls.map((u) => str(u)).filter(Boolean)
        : singleImageUrl
          ? [singleImageUrl]
          : [];
      if (!imageUrls.length) {
        for (const t of rawTemplates) {
          imageUrls.push(...extractImageUrls(String(t)));
        }
      }
      out.push({
        number: Math.min(...numbers),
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
          ...(config.title && !/^Questions?\s+\d+/i.test(str(config.title)) ? { title: str(config.title) } : {}),
          ...(imageUrls.length ? { image_urls: imageUrls } : {}),
        }),
      });
      continue;
    }

    if (type === 'TableCompletion') {
      const correct = asRecord(config.correctAnswers);
      const headers = asArray<string>(config.headers).map((h) => str(h));
      const idToNumber: Record<string, number> = {};
      const blanks: Array<{ id: string; correct_answers: string[]; order_group?: string }> = [];
      const numbers: number[] = [];

      let leadText = str(config.lead || config.prompt);
      if (leadText) {
        leadText = fixBlankSpacing(leadText);
        for (const oldId of placeholdersIn(leadText)) {
          if (idToNumber[oldId] == null) {
            const numMatch = oldId.match(/\d+/);
            const num = numMatch ? Number(numMatch[0]) : numbers.length + 1;
            idToNumber[oldId] = num;
            numbers.push(num);
            const ans = str(correct[oldId]).trim();
            blanks.push({
              id: String(num),
              correct_answers: ans ? [ans] : ['_'],
              ...orderGroupFor(config, oldId),
            });
          }
        }
        leadText = replacePlaceholders(leadText, idToNumber);
      }

      const rows = asArray(config.rows).map((row) => {
        const cells = Array.isArray(row) ? row : asArray(asRecord(row).cells);
        return cells.map((cell) => {
          let text = fixBlankSpacing(str(cell));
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
                ...orderGroupFor(config, oldId),
              });
            }
          }
          return replacePlaceholders(text, idToNumber);
        });
      });
      if (!blanks.length) continue;
      const rawImageUrls = asArray<string>(config.image_urls);
      const singleImageUrl = str(config.imageUrl);
      const imageUrls: string[] = rawImageUrls.length
        ? rawImageUrls.map((u) => str(u)).filter(Boolean)
        : singleImageUrl
          ? [singleImageUrl]
          : [];
      const options = asArray<Record<string, unknown>>(config.options).map((opt) => ({
        id: str(opt.id),
        label: str(opt.text) || str(opt.label) || str(opt.id),
      }));
      out.push({
        number: Math.min(...numbers),
        numbers,
        part,
        questionType: 'table_completion',
        marks: blanks.length,
        payload: parseQuestionPayload({
          primitive: QuestionPrimitive.TEXT_BLANK,
          prompt: leadText || '',
          blanks,
          layout: 'table',
          table: { headers, rows },
          instructions: instruction || undefined,
          ...(config.title ? { title: str(config.title) } : {}),
          ...(options.length ? { options } : {}),
          ...(imageUrls.length ? { image_urls: imageUrls } : {}),
        }),
      });
      continue;
    }

    if (type === 'DragAndDropSummary') {
      const correct = asRecord(config.correctAnswers);
      const templates = asArray<string>(config.templates).map((t) =>
        fixBlankSpacing(stripLeadingQuestionNumbers(str(t), correct))
      );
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
      // The instruction usually already says what to write. Only when it does not, add a line, and name
      // the real list (the old fixed "A-G" was wrong for any other list and repeated the instruction).
      const lastOptionId = options[options.length - 1]?.id;
      const subInstruction = /write the correct (letter|number)/i.test(instruction)
        ? ''
        : str(config.subInstruction) ||
          (lastOptionId ? `Write the correct letter, A–${lastOptionId}, in boxes on your answer sheet.` : '');
      const rawImageUrls = asArray<string>(config.image_urls);
      const singleImageUrl = str(config.imageUrl);
      const imageUrls: string[] = rawImageUrls.length
        ? rawImageUrls.map((u) => str(u)).filter(Boolean)
        : singleImageUrl
          ? [singleImageUrl]
          : [];
      out.push({
        number: Math.min(...numbers),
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
          sub_instruction: subInstruction || undefined,
          instructions: [instruction, subInstruction].filter(Boolean).join('\n') || undefined,
          ...(config.title && !/^Questions?\s+\d+/i.test(str(config.title)) ? { title: str(config.title) } : {}),
          ...(singleImageUrl ? { image_url: singleImageUrl } : {}),
          ...(imageUrls.length ? { image_urls: imageUrls } : {}),
        }),
      });
      continue;
    }

    if (type === 'HeadingsList') {
      const correct = asRecord(config.correctAnswers);
      const rawOptions = asArray<Record<string, unknown>>(config.headings || config.options);
      const options = rawOptions.map((opt) => ({
        id: str(opt.id),
        label: str(opt.text) || str(opt.label) || str(opt.id),
      }));
      if (options.length < 2) continue;
      
      const blanks: Array<{ id: string; correct_answer: string }> = [];
      const numbers: number[] = [];
      
      // Look for explicitly saved blanks or paragraphs first, fallback to correctAnswers keys if older block
      let sortedKeys: string[] = [];
      if (Array.isArray(config.passageBlanks) && config.passageBlanks.length > 0) {
        sortedKeys = config.passageBlanks.map(String);
      } else if (Array.isArray(config.paragraphs) && config.paragraphs.length > 0) {
        sortedKeys = (config.paragraphs as Array<Record<string, unknown>>).map((p) => `q${p.number}`);
      } else {
        sortedKeys = Object.keys(correct).sort((a, b) => {
          const numA = a.match(/\d+/) ? Number(a.match(/\d+/)![0]) : 0;
          const numB = b.match(/\d+/) ? Number(b.match(/\d+/)![0]) : 0;
          return numA - numB;
        });
      }

      const paragraphByNum = new Map<number, Record<string, unknown>>();
      if (Array.isArray(config.paragraphs)) {
        for (const p of config.paragraphs as Array<Record<string, unknown>>) {
          if (p.number != null) paragraphByNum.set(Number(p.number), p);
        }
      }
      
      for (const key of sortedKeys) {
        const numMatch = key.match(/\d+/);
        const num = numMatch ? Number(numMatch[0]) : numbers.length + startNumber;
        numbers.push(num);
        const pObj = paragraphByNum.get(num);
        const ans = str(correct[key] || correct[String(num)] || pObj?.answer || pObj?.correctAnswer || '_').trim();
        blanks.push({
          id: String(num),
          correct_answer: ans || '_',
        });
      }
      
      if (!blanks.length) continue;
      const subInstruction =
        str(config.subInstruction) ||
        'Write the correct number, i-x, in boxes on your answer sheet.';
      const headingInstruction =
        str(config.instruction) && str(config.instruction) !== 'undefined'
          ? str(config.instruction)
          : 'Choose the correct heading for each paragraph from the list of headings below.';
      out.push({
        number: Math.min(...numbers),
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
          instructions: headingInstruction,
        }),
      });
      continue;
    }

  }

  for (const question of out) {
    const payload = question.payload as { image_urls?: string[] };
    if (payload.image_urls?.length) payload.image_urls = uniqueImageUrls(payload.image_urls);
  }
  return out;
}

const hasText = (value: unknown) => str(value).trim() !== '';

/**
 * The question numbers, in the given blocks, that have no real answer key. A
 * question like that cannot be scored: a typed blank's key becomes the
 * placeholder "_", and a choice question silently takes its first option as the
 * answer. Used to refuse publishing such a paper (docs/IMPROVEMENT_PLAN.md 3.4).
 * Numbers follow the same renumbering the publish step applies.
 */
export function findMissingAnswerKeys(
  blocks: unknown,
  startNumber = 1,
  passageHtml = '',
): number[] {
  const numbered = renumberCmsBlocksWithPassage(
    normalizeCmsBlocks(blocks),
    passageHtml,
    startNumber,
  ).blocks;
  const missing: number[] = [];
  const numberOf = (id: string) => {
    const match = id.match(/\d+/);
    return match ? Number(match[0]) : null;
  };

  for (const block of numbered) {
    const config = asRecord(block.config);
    const type = String(block.type);

    if (type === 'TrueFalseNotGiven' || type === 'YesNoNotGiven' || type === 'MultipleChoice') {
      for (const q of asArray<Record<string, unknown>>(config.questions)) {
        if (!hasText(q.correctAnswer) && !hasText(q.answer)) missing.push(Number(q.number));
      }
    } else if (type === 'CheckboxMultipleChoice') {
      for (const q of asArray<Record<string, unknown>>(config.questions)) {
        const keys = asArray(q.correctAnswers ?? q.answers).filter(hasText);
        const limit = Number(q.limit) || asArray<number>(q.numbers).length || 1;
        if (keys.length < limit) {
          const nums = asArray<number>(q.numbers).map(Number);
          missing.push(...(nums.length ? nums : [Number(q.number)]).slice(keys.length));
        }
      }
    } else if (type === 'MatchingTable') {
      for (const st of asArray<Record<string, unknown>>(config.statements)) {
        if (!hasText(st.correctAnswer) && !hasText(st.answer)) missing.push(Number(st.number));
      }
    } else if (type === 'FillInTheBlanks' || type === 'DragAndDropSummary') {
      const answers = asRecord(config.correctAnswers);
      for (const template of asArray<string>(config.templates)) {
        for (const id of placeholdersIn(str(template))) {
          if (!hasText(answers[id])) missing.push(numberOf(id) ?? NaN);
        }
      }
    } else if (type === 'TableCompletion') {
      const answers = asRecord(config.correctAnswers);
      const cells: string[] = [str(config.lead || config.prompt)];
      for (const row of asArray(config.rows)) {
        cells.push(
          ...(Array.isArray(row) ? row : asArray(asRecord(row).cells)).map((c) => str(c)),
        );
      }
      for (const cell of cells) {
        for (const id of placeholdersIn(cell)) {
          if (!hasText(answers[id])) missing.push(numberOf(id) ?? NaN);
        }
      }
    } else if (type === 'HeadingsList') {
      const answers = asRecord(config.correctAnswers);
      const paragraphs = new Map(
        asArray<Record<string, unknown>>(config.paragraphs).map((p) => [Number(p.number), p]),
      );
      const keys = Array.isArray(config.passageBlanks) && config.passageBlanks.length
        ? config.passageBlanks.map(String)
        : Object.keys(answers);
      for (const key of keys) {
        const n = numberOf(key);
        const own = answers[key] ?? (n != null ? answers[String(n)] : undefined);
        const para = n != null ? paragraphs.get(n) : undefined;
        if (!hasText(own) && !hasText(para?.answer) && !hasText(para?.correctAnswer)) missing.push(n ?? NaN);
      }
    }
  }
  return [...new Set(missing.filter((n) => Number.isFinite(n)))].sort((a, b) => a - b);
}

const SCRUB_SCALAR_KEYS = new Set(['correctAnswer', 'answer']);
const SCRUB_COLLECTION_KEYS = new Set(['correctAnswers', 'answers']);

/** Fallback for block types we do not know: blank every answer-looking field. */
function scrubAnyAnswers(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(scrubAnyAnswers);
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (SCRUB_SCALAR_KEYS.has(key)) out[key] = '';
    else if (SCRUB_COLLECTION_KEYS.has(key)) {
      if (Array.isArray(nested)) out[key] = nested.map(() => '');
      else if (nested && typeof nested === 'object') {
        out[key] = Object.fromEntries(Object.keys(nested as object).map((k) => [k, '']));
      } else out[key] = '';
    } else out[key] = scrubAnyAnswers(nested);
  }
  return out;
}

const firstOptionId = (list: unknown): string =>
  str(asArray<Record<string, unknown>>(list)[0]?.id);

/** Same keys, every value replaced. */
function mapValues(record: unknown, value: string): Record<string, string> {
  return Object.fromEntries(Object.keys(asRecord(record)).map((k) => [k, value]));
}

/**
 * The dummy that replaces one answer value, chosen so the converter reacts to
 * the scrubbed block exactly as it did to the original:
 *  - empty stays empty (the converter then applies its own fallback),
 *  - a real option becomes the fixed dummy option (valid either way),
 *  - anything else becomes '_', which the payload schema rejects just as it
 *    rejected the original — so content with a wrong answer behaves the same
 *    mid-sitting as it always has, instead of changing how it renders.
 */
function dummyAnswer(original: unknown, optionIds: string[], dummy: string): unknown {
  if (original == null) return original;
  const value = str(original).trim();
  if (value === '') return '';
  return optionIds.includes(value) ? dummy : '_';
}

const idsOf = (list: unknown): string[] =>
  asArray<Record<string, unknown>>(list)
    .map((o) => str(o.id))
    .filter(Boolean);

function scrubBlockConfig(type: string, config: Record<string, unknown>): Record<string, unknown> {
  const next = { ...config };

  switch (type) {
    case 'TrueFalseNotGiven':
    case 'YesNoNotGiven':
      // '' makes the converter fall back to the first fixed option, which is valid.
      next.questions = asArray<Record<string, unknown>>(config.questions).map((q) => {
        const out = { ...q };
        if ('correctAnswer' in out) out.correctAnswer = '';
        if ('answer' in out) out.answer = '';
        return out;
      });
      return next;

    case 'MultipleChoice':
      next.questions = asArray<Record<string, unknown>>(config.questions).map((q) => {
        const ids = idsOf(q.options);
        const dummy = ids[0] ?? '';
        const out = { ...q };
        if ('correctAnswer' in out) out.correctAnswer = dummyAnswer(out.correctAnswer, ids, dummy);
        if ('answer' in out) out.answer = dummyAnswer(out.answer, ids, dummy);
        return out;
      });
      return next;

    case 'CheckboxMultipleChoice':
      // The converter drops a question with no answers and the schema needs
      // every answer to be one of the options, so keep the same number of
      // answers, make the valid ones the first N options, and leave empty or
      // invalid entries behaving as they did.
      next.questions = asArray<Record<string, unknown>>(config.questions).map((q) => {
        const ids = idsOf(q.options);
        const out = { ...q };
        for (const key of ['correctAnswers', 'answers'] as const) {
          if (!(key in out)) continue;
          out[key] = asArray<unknown>(out[key]).map((entry, i) =>
            dummyAnswer(entry, ids, ids.length ? ids[i % ids.length] : ''),
          );
        }
        return out;
      });
      return next;

    case 'MatchingTable': {
      const ids = idsOf(config.options);
      const dummy = ids[0] ?? '';
      next.statements = asArray<Record<string, unknown>>(config.statements).map((st) => {
        const out = { ...st };
        if ('correctAnswer' in out) out.correctAnswer = dummyAnswer(out.correctAnswer, ids, dummy);
        if ('answer' in out) out.answer = dummyAnswer(out.answer, ids, dummy);
        return out;
      });
      return next;
    }

    case 'FillInTheBlanks':
    case 'TableCompletion':
      // Typed blanks fall back to a '_' placeholder; keep the keys, because the
      // blank numbering and the question count are read from them.
      if ('correctAnswers' in config) next.correctAnswers = mapValues(config.correctAnswers, '');
      return next;

    case 'DragAndDropSummary': {
      const ids = idsOf(config.options);
      const dummy = ids[0] ?? '';
      if ('correctAnswers' in config) {
        next.correctAnswers = Object.fromEntries(
          Object.entries(asRecord(config.correctAnswers)).map(([k, v]) => [k, dummyAnswer(v, ids, dummy)]),
        );
      }
      return next;
    }

    case 'HeadingsList': {
      const ids = idsOf(config.headings || config.options);
      const dummy = ids[0] ?? '';
      if ('correctAnswers' in config) {
        next.correctAnswers = Object.fromEntries(
          Object.entries(asRecord(config.correctAnswers)).map(([k, v]) => [k, dummyAnswer(v, ids, dummy)]),
        );
      }
      if (Array.isArray(config.paragraphs)) {
        next.paragraphs = (config.paragraphs as Array<Record<string, unknown>>).map((p) => {
          const out = { ...asRecord(p) };
          if ('answer' in out) out.answer = dummyAnswer(out.answer, ids, dummy);
          // The builder saves a paragraph's heading as `correctAnswer`, so that is a key too.
          if ('correctAnswer' in out) out.correctAnswer = dummyAnswer(out.correctAnswer, ids, dummy);
          return out;
        });
      }
      return next;
    }

    default:
      return asRecord(scrubAnyAnswers(config));
  }
}

/**
 * Fields that only ever describe the answer. The converter does not read them,
 * so they are deleted outright (defence in depth for data authored by older or
 * future builders).
 */
const DROP_ANSWER_KEYS = new Set([
  'acceptableVariants',
  'acceptedAnswers',
  'accepted',
  'variants',
  'explanation',
  'rationale',
  'solution',
  'answerKey',
  'alternates',
  'isCorrect',
]);

function dropAnswerOnlyFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(dropAnswerOnlyFields);
  if (!value || typeof value !== 'object') return value;
  const out: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (!DROP_ANSWER_KEYS.has(key)) out[key] = dropAnswerOnlyFields(nested);
  }
  return out;
}

/**
 * A copy of CMS blocks that is safe to send to a student who is still sitting
 * the test. The exam screen rebuilds its questions from these blocks, so the
 * structure survives — the question count is even derived from the keys of
 * `correctAnswers` — and only the answer *values* are replaced. Where the
 * converter or the payload schema needs an answer to be one of the options, a
 * fixed dummy (the first option) is used; it is the same for every question, so
 * it reveals nothing about the real answers.
 *
 * `cmsBlocksToQuestions` on the scrubbed blocks yields the same questions,
 * numbers and options as on the originals; only the answer fields differ.
 */
export function scrubCmsBlocksForStudent<T>(blocks: T): T {
  if (!Array.isArray(blocks)) return blocks;
  return blocks.map((block) => {
    const raw = asRecord(block);
    const type = str(raw.type);
    const hasConfig = raw.config && typeof raw.config === 'object' && !Array.isArray(raw.config);
    if (hasConfig) {
      return {
        ...raw,
        config: dropAnswerOnlyFields(scrubBlockConfig(type, asRecord(raw.config))),
      };
    }
    // Flattened rows keep their fields at the top level next to id/type.
    return dropAnswerOnlyFields({ ...raw, ...scrubBlockConfig(type, raw) });
  }) as unknown as T;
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

/**
 * The outer shape of authored blocks, checked on the way in. Only the envelope: each block's own
 * config is validated when the paper is published, because authors save half-finished blocks.
 */
export const cmsBlocksEnvelopeSchema = z
  .array(
    z.object({
      id: z.string().min(1).max(100),
      type: z.string().min(1).max(60),
      config: z.record(z.string(), z.unknown()),
    }),
  )
  .max(200);

/**
 * Questions, in the given blocks, whose authored answer is not one of their options. When such a
 * question is built the answer silently becomes the first option, so it would be scored against a
 * key nobody wrote. Missing answers are reported by findMissingAnswerKeys instead.
 */
export function findUnmatchedAnswerKeys(
  blocks: unknown,
  startNumber = 1,
  passageHtml = '',
): Array<{ number: number; answer: string }> {
  const numbered = renumberCmsBlocksWithPassage(normalizeCmsBlocks(blocks), passageHtml, startNumber).blocks;
  const found: Array<{ number: number; answer: string }> = [];
  const check = (number: number, answer: unknown, options: Array<{ id: string }>) => {
    const given = str(answer).trim();
    if (given && !resolveOptionId(options, given)) found.push({ number, answer: given });
  };

  for (const block of numbered) {
    const config = asRecord(block.config);
    const type = String(block.type);
    if (type === 'TrueFalseNotGiven' || type === 'YesNoNotGiven') {
      const options = type === 'YesNoNotGiven' ? YES_NO : TRUE_FALSE;
      for (const q of asArray<Record<string, unknown>>(config.questions)) {
        check(Number(q.number), q.correctAnswer || q.answer, options);
      }
    } else if (type === 'MultipleChoice') {
      for (const q of asArray<Record<string, unknown>>(config.questions)) {
        const options = asArray<Record<string, unknown>>(q.options).map((o) => ({ id: str(o.id) }));
        check(Number(q.number), q.correctAnswer || q.answer, options);
      }
    } else if (type === 'MatchingTable') {
      const options = asArray<Record<string, unknown>>(config.options).map((o) => ({ id: str(o.id) }));
      for (const st of asArray<Record<string, unknown>>(config.statements)) {
        check(Number(st.number), st.correctAnswer || st.answer, options);
      }
    }
  }
  return found.sort((a, b) => a.number - b.number);
}

/**
 * A "choose TWO" question can only be answered with two letters, so a key with three correct
 * letters can never be reached: the student is stopped at two picks and the mark needs three. The
 * builder lets an author tick any number of letters, so publishing checks it.
 * Returns the first number of each such question.
 */
export function findOverfullMultiSelect(
  blocks: unknown,
  startNumber = 1,
  passageHtml = '',
): Array<{ number: number; correct: number; limit: number }> {
  const numbered = renumberCmsBlocksWithPassage(normalizeCmsBlocks(blocks), passageHtml, startNumber).blocks;
  const found: Array<{ number: number; correct: number; limit: number }> = [];
  for (const block of numbered) {
    if (String(block.type) !== 'CheckboxMultipleChoice') continue;
    for (const q of asArray<Record<string, unknown>>(asRecord(block.config).questions)) {
      const keys = new Set(asArray(q.correctAnswers ?? q.answers).map((k) => str(k).trim()).filter(Boolean));
      const numbers = asArray<number>(q.numbers).map(Number).filter((n) => n > 0);
      const limit = Number(q.limit) || numbers.length || 1;
      if (keys.size > limit) found.push({ number: numbers[0] ?? Number(q.number), correct: keys.size, limit });
    }
  }
  return found.sort((a, b) => a.number - b.number);
}
