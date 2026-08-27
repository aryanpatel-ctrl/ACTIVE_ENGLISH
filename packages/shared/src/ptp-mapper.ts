/**
 * PTP archive JSON → our standard QuestionPayload primitives.
 *
 * Principle: all mess stays here. The CBT UI only renders validated primitives.
 * Matching / summary-from-list groups become ONE bank question (multi-item payload),
 * not N duplicated radio_select rows that the UI has to re-glue.
 */

import {
  parseQuestionPayload,
  type QuestionPayload,
} from './question-payload';
import { QuestionPrimitive } from './question-primitives';

export type PtpQuestion = {
  number: number;
  part: number;
  instruction?: string;
  question_type_code: string;
  accepted?: string[];
  question_data?: {
    statement?: string;
    title?: string;
    group_heading?: string;
    prefix?: string;
    suffix?: string;
    blank_label?: string;
    options?: Array<{ code?: string; label?: string }>;
    diagram_url?: string;
    diagram_urls?: string[];
    notes_title?: string;
    notes_lines?: string[];
    table?: { headers?: string[]; rows?: string[][] };
  };
};

export type PtpPart = {
  part: number;
  title?: string;
  passage_md?: string;
  audio_url?: string;
  transcript_md?: string;
  duration_seconds?: number;
};

export type PtpPaper = {
  schema_version?: number;
  id: string;
  title: string;
  module: string;
  duration_minutes?: number;
  parts: PtpPart[];
  questions: PtpQuestion[];
  metadata?: Record<string, unknown>;
};

export type MappedPtpQuestion = {
  /** First answer-sheet number (paper_questions.order_index). */
  number: number;
  /** All answer-sheet numbers covered by this payload (palette + grading). */
  numbers: number[];
  part: number;
  questionType: string;
  payload: QuestionPayload;
  marks: number;
};

type Option = { id: string; label: string };

type Family =
  | 'radio_ynng'
  | 'radio_tfng'
  | 'radio_mcq'
  | 'checkbox_multi'
  | 'matching'
  | 'summary_list'
  | 'text_notes'
  | 'text_table'
  | 'text_blank'
  | 'diagram';

const YES_NO: Option[] = [
  { id: 'YES', label: 'YES' },
  { id: 'NO', label: 'NO' },
  { id: 'NOT GIVEN', label: 'NOT GIVEN' },
];

const TRUE_FALSE: Option[] = [
  { id: 'TRUE', label: 'TRUE' },
  { id: 'FALSE', label: 'FALSE' },
  { id: 'NOT GIVEN', label: 'NOT GIVEN' },
];

function clean(value: unknown): string {
  return String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function unique(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = clean(raw);
    if (!v) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

function normCode(code: string): string {
  const c = clean(code);
  if (/^[a-z]$/i.test(c)) return c.toUpperCase();
  return c;
}

function mergeOptions(...lists: Option[][]): Option[] {
  const byId = new Map<string, Option>();
  for (const list of lists) {
    for (const opt of list) {
      if (!opt.id) continue;
      const prev = byId.get(opt.id);
      if (!prev) {
        byId.set(opt.id, opt);
        continue;
      }
      // Prefer real labels over bare letter codes ("A" → "A  Nick Antonio").
      const prevBare = prev.label === prev.id || prev.label === `${prev.id}  ${prev.id}`;
      const nextBare = opt.label === opt.id || opt.label === `${opt.id}  ${opt.id}`;
      if ((prevBare && !nextBare) || opt.label.length > prev.label.length) {
        byId.set(opt.id, opt);
      }
    }
  }
  return [...byId.values()].sort((a, b) =>
    a.id.localeCompare(b.id, undefined, { numeric: true }),
  );
}

/** Letter + label (A–Z). Requires a separator so "At times…" is not option A. */
function isOptionBankLine(line: string): boolean {
  const t = clean(line);
  if (!t || /\(\d+\)/.test(t)) return false;
  return /^\*{0,2}[A-Z]\*{0,2}(?:[.)]|\s)\s*\S/.test(t);
}

/** Uppercase letter codes only — never treat prose "a laser…" as option A. */
function parseBankLines(lines: string[]): Option[] {
  const text = lines.filter(isOptionBankLine).join('\n');
  if (!text) return [];
  const found: Option[] = [];
  const re =
    /\*{0,2}([A-Z])\*{0,2}(?:[.)]|\s)\s*([^*\n]+?)(?=\s+\*{0,2}[A-Z]\*{0,2}(?:[.)]|\s)|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const id = m[1].toUpperCase();
    const label = clean(m[2]).replace(/\*+/g, '').trim();
    if (!label || label.length > 160) continue;
    found.push({ id, label: `${id}  ${label}` });
  }
  return mergeOptions(found);
}

/**
 * Pull "A. Nick…" or loose "A It is… B It would…" claim lists from instruction text.
 */
function parseNamedOptionsFromText(text: string): Option[] {
  const t = clean(text);
  if (!t) return [];

  // Prefer "A. label B. label"
  const dottedStart = t.search(/\bA\.\s+\S/);
  if (dottedStart >= 0) {
    const chunk = t.slice(dottedStart).trim();
    if (/\bB\.\s+\S/.test(chunk)) {
      const dotted = parseBankLines([chunk]);
      if (dotted.length >= 2) return dotted;
    }
  }

  // Loose Cambridge form: "A It is… B It would…" (no period after letter)
  const looseStart = t.search(/\bA\s+[A-Z]/);
  if (looseStart < 0) return [];
  const chunk = t.slice(looseStart);
  if (!/\bB\s+[A-Z]/.test(chunk)) return [];
  const found: Option[] = [];
  const re = /\b([A-Z])\s+([A-Z][\s\S]*?)(?=\s+[A-Z]\s+[A-Z]|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(chunk))) {
    const id = m[1].toUpperCase();
    const label = clean(m[2]).replace(/\s+/g, ' ').trim();
    if (!label || label.length > 160) continue;
    found.push({ id, label: `${id}  ${label}` });
  }
  return mergeOptions(found);
}

function requiredSelectionsFromInstruction(instruction: string): number | undefined {
  const words: Record<string, number> = {
    ONE: 1,
    TWO: 2,
    THREE: 3,
    FOUR: 4,
    FIVE: 5,
    SIX: 6,
    SEVEN: 7,
  };
  const m = instruction.match(
    /choose\s+(?:(?:the\s+)?(ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN)|\d+)\s+letters?/i,
  );
  if (!m) return undefined;
  if (m[1]) return words[m[1].toUpperCase()];
  const n = instruction.match(/choose\s+(\d+)\s+letters?/i);
  return n ? Number(n[1]) : undefined;
}

function isChooseLettersMulti(instruction: string): boolean {
  const n = requiredSelectionsFromInstruction(instruction);
  return typeof n === 'number' && n >= 2;
}

/** Strip named option list from instructions; put NB on its own line. */
function cleanMatchingInstructions(instruction: string | undefined): string | undefined {
  let text = clean(instruction);
  if (!text) return undefined;

  const named = parseNamedOptionsFromText(text);
  if (named.length >= 2) {
    let start = text.search(/\bA\.\s+\S/);
    if (start < 0) start = text.search(/\bA\s+[A-Z]/);
    if (start >= 0) text = text.slice(0, start).trim();
  }

  text = text.replace(/\s+\b(NB[:.]?\s+)/i, '\n$1');
  return text.replace(/[ \t]+/g, ' ').replace(/\n+/g, '\n').trim() || undefined;
}

/** Word banks sometimes land in table.headers/rows (mis-tagged table_completion). */
function parseBankFromTable(
  table: { headers?: string[]; rows?: string[][] } | undefined,
): Option[] {
  if (!table) return [];
  const cells = [
    ...(table.headers ?? []),
    ...(table.rows ?? []).flatMap((row) => row),
  ];
  return parseBankLines(cells.map((c) => String(c ?? '').trim()).filter(Boolean));
}

function tableIsWordBank(
  table: { headers?: string[]; rows?: string[][] } | undefined,
): boolean {
  if (!table) return false;
  const cells = [
    ...(table.headers ?? []),
    ...(table.rows ?? []).flatMap((row) => row),
  ]
    .map((c) => String(c ?? '').trim())
    .filter(Boolean);
  if (cells.length < 2) return false;
  if (cells.some((c) => /\(\d+\)/.test(c))) return false; // real table has blanks in cells
  const bankish = cells.filter(isOptionBankLine).length;
  return bankish >= Math.ceil(cells.length * 0.6);
}

function mapRawOptions(
  options: Array<{ code?: string; label?: string }> | undefined,
): Option[] {
  if (!options?.length) return [];
  const expanded: Option[] = [];
  for (const opt of options) {
    const id = normCode(String(opt.code ?? ''));
    const labelRaw = clean(opt.label).replace(/\*+/g, '').trim();
    if (!id) continue;
    if (labelRaw && /\s[A-Z]\s+\S/.test(` ${labelRaw}`)) {
      expanded.push(...parseBankLines([`${id} ${labelRaw}`]));
      continue;
    }
    const label = labelRaw || id;
    expanded.push({
      id,
      label: label !== id ? `${id}  ${label}` : id,
    });
  }
  return mergeOptions(expanded);
}

function letterRange(start: string, end: string): Option[] {
  const a = start.charCodeAt(0);
  const b = end.charCodeAt(0);
  if (a > b || b - a > 25) return [];
  const out: Option[] = [];
  for (let c = a; c <= b; c += 1) {
    const id = String.fromCharCode(c);
    out.push({ id, label: id });
  }
  return out;
}

function lettersFromInstruction(instruction: string): Option[] {
  const range = instruction.match(/\b([A-Za-z])\s*[-–—]\s*([A-Za-z])\b/);
  if (range) {
    const start = range[1] === 'l' ? 'I' : range[1].toUpperCase();
    const end = range[2] === 'l' ? 'I' : range[2].toUpperCase();
    return letterRange(start, end);
  }
  // "A, B, C or D" / "A, B, or C" — never scrape letters out of the word "or".
  const list = instruction.match(
    /\b([A-Z](?:\s*,\s*[A-Z])+\s*,?\s*or\s*[A-Z])\b/i,
  );
  if (list) {
    const letters = [
      ...list[1].matchAll(/(?<![A-Za-z])([A-Z])(?![A-Za-z])/g),
    ].map((m) => m[1].toUpperCase());
    return [...new Set(letters)].sort().map((id) => ({ id, label: id }));
  }
  return [];
}

function lettersFromAccepted(accepted: string[]): Option[] {
  const letters = accepted.map(normCode).filter((c) => /^[A-Z]$/.test(c));
  if (!letters.length) return [];
  const max = letters.reduce((acc, c) => (c > acc ? c : acc), 'A');
  return letterRange('A', max);
}

function wordLimit(instruction: string): number | undefined {
  if (/\bONE WORD ONLY\b/i.test(instruction)) return 1;
  const m = instruction.match(/NO MORE THAN\s+(\w+)\s+WORDS?/i);
  if (!m) return undefined;
  const words: Record<string, number> = {
    ONE: 1,
    TWO: 2,
    THREE: 3,
    FOUR: 4,
    FIVE: 5,
    SIX: 6,
  };
  return words[m[1].toUpperCase()] ?? (Number(m[1]) || undefined);
}

function stripInstruction(text: string, instruction: string): string {
  let out = clean(text);
  const instr = clean(instruction);
  if (instr && out.toLowerCase().startsWith(instr.toLowerCase())) {
    out = clean(out.slice(instr.length));
  }
  out = out.replace(
    /^Complete the summary using the list of words[\s\S]*?answer sheet\.?\s*/i,
    '',
  );
  return out;
}

function stripTrailingBank(text: string): string {
  const idx = text.search(/\s[A-Z]\s+\S+(?:\s+[A-Z]\s+\S+){2,}\s*$/);
  return idx >= 0 ? text.slice(0, idx).trim() : text.trim();
}

function cleanStem(text: string, blankLabel?: string): string {
  let out = clean(text).replace(/[.…•·]+$/g, '').trim();
  if (blankLabel) {
    out = out.replace(new RegExp(`\\(\\s*${blankLabel}\\s*\\)\\s*$`), '').trim();
    out = out.replace(/[.…•·]+$/g, '').trim();
  }
  return out;
}

/**
 * Sentence stem with a real `(N)` marker where the blank belongs
 * (start / middle / end) — never strip dots and append the input at the end.
 */
function stemWithInlineBlank(q: PtpQuestion): string {
  const qd = q.question_data ?? {};
  const blank = clean(qd.blank_label) || String(q.number);
  const raw =
    stripInstruction(String(qd.prefix ?? ''), q.instruction ?? '') ||
    stripInstruction(String(qd.statement ?? ''), q.instruction ?? '') ||
    String(qd.title ?? '') ||
    `Question ${q.number}`;

  let text = String(raw)
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();

  if (new RegExp(`\\(\\s*${blank}\\s*\\)`).test(text)) {
    return normalizeBlankMarkers(text);
  }

  // First underline / ellipsis run is the blank position.
  if (/[.…\-–—_]{3,}/.test(text)) {
    return normalizeBlankMarkers(
      text.replace(/[.…\-–—_]{3,}/, ` (${blank}) `).replace(/[ \t]{2,}/g, ' ').trim(),
    );
  }

  // No dots in source — blank at end.
  return `${cleanStem(text, blank)} (${blank})`;
}

function acceptedList(q: PtpQuestion): string[] {
  const list = unique(q.accepted ?? []);
  if (!list.length) throw new Error(`Q${q.number}: missing accepted answers`);
  return list;
}

function firstAccepted(q: PtpQuestion): string {
  return normCode(acceptedList(q)[0]);
}

function isLetterOnly(q: PtpQuestion): boolean {
  return acceptedList(q).every(
    (a) => /^[A-Za-z]$/.test(a) || /^[ivx]+$/i.test(a),
  );
}

function richness(q: PtpQuestion): number {
  const rank: Record<string, number> = {
    matching_table: 6,
    matching_information: 5,
    list_of_headings: 5,
    multiple_choice: 5,
    yes_no_not_given: 4,
    true_false_not_given: 4,
    table_completion: 4,
    sentence_completion: 2,
  };
  let score = rank[q.question_type_code] ?? 2;
  const qd = q.question_data ?? {};
  if (qd.options?.length) score += 2;
  if (qd.notes_lines?.length) score += 2;
  if (qd.diagram_url || qd.diagram_urls?.length) score += 2;
  const statement = clean(qd.statement);
  if (statement && !/^Question\s+\d+$/i.test(statement)) score += 2;
  if (clean(qd.prefix)) score += 1;
  return score;
}

export function dedupePtpQuestions(questions: PtpQuestion[]): PtpQuestion[] {
  const best = new Map<number, PtpQuestion>();
  for (const q of questions) {
    const prev = best.get(q.number);
    if (!prev || richness(q) > richness(prev)) best.set(q.number, q);
  }
  return [...best.values()].sort((a, b) => a.number - b.number);
}

function collectBank(group: PtpQuestion[]): Option[] {
  let bank: Option[] = [];
  const accepted: string[] = [];
  for (const q of group) {
    const qd = q.question_data ?? {};
    accepted.push(...(q.accepted ?? []));
    bank = mergeOptions(
      bank,
      parseBankLines(qd.notes_lines ?? []),
      parseBankFromTable(qd.table),
      mapRawOptions(qd.options),
      parseNamedOptionsFromText(q.instruction ?? ''),
    );
  }
  // Letter-only ranges (A–D) only when we still have no bank at all.
  if (bank.length < 2) {
    for (const q of group) {
      bank = mergeOptions(bank, lettersFromInstruction(q.instruction ?? ''));
    }
  }
  if (bank.length < 2) bank = mergeOptions(bank, lettersFromAccepted(accepted));
  return bank;
}

function summaryText(q: PtpQuestion): string {
  const qd = q.question_data ?? {};
  const prose = (qd.notes_lines ?? []).find(
    (line) => /\(\d+\)/.test(line) && !isOptionBankLine(line),
  );
  const raw =
    clean(prose) ||
    clean(qd.statement) ||
    stripInstruction(clean(qd.prefix), q.instruction ?? '') ||
    clean(qd.title) ||
    `Questions`;
  return stripTrailingBank(stripInstruction(raw, q.instruction ?? ''));
}

/** Join every summary paragraph that contains blanks — never keep only the longest line. */
function summaryPromptFromGroup(group: PtpQuestion[]): string {
  type Line = { first: number; text: string };
  const collected: Line[] = [];
  const seen = new Set<string>();

  for (const q of group) {
    const candidates = [
      ...(q.question_data?.notes_lines ?? []),
      q.question_data?.prefix ?? '',
      q.question_data?.statement ?? '',
    ];
    for (const raw of candidates) {
      let line = String(raw ?? '').trim();
      if (!/\(\d+\)/.test(line)) continue;
      if (isOptionBankLine(line) || isJunkNotesLine(line)) continue;
      if (/^\*\*[^*]+\*\*$/.test(line)) continue;
      line = stripTrailingBank(stripInstruction(line, group[0].instruction ?? ''));
      if (!line || seen.has(line)) continue;
      if (/^\(\d+\)$/.test(line)) continue; // bare marker only
      seen.add(line);
      const first = Number(line.match(/\((\d+)\)/)?.[1] ?? 999);
      collected.push({ first, text: line });
    }
  }

  const best = new Map<number, Line>();
  for (const line of collected) {
    const prev = best.get(line.first);
    if (!prev || line.text.length > prev.text.length) best.set(line.first, line);
  }
  const prompt = [...best.values()]
    .sort((a, b) => a.first - b.first)
    .map((l) => l.text)
    .join('\n');
  if (prompt) return prompt;

  // Matching sentence endings often ship stems without inline (N) markers.
  return [...group]
    .sort((a, b) => a.number - b.number)
    .map((q) => {
      const id = clean(q.question_data?.blank_label) || String(q.number);
      const stem =
        clean(q.question_data?.statement) ||
        clean(q.question_data?.prefix) ||
        clean(q.question_data?.title) ||
        `Question ${q.number}`;
      return new RegExp(`\\(${id}\\)`).test(stem)
        ? stem
        : `${stem.replace(/\s+$/, '')} (${id})`;
    })
    .join('\n');
}

function cleanInstructions(raw: string | undefined, title?: string): string | undefined {
  let out = clean(raw);
  if (!out) return undefined;
  out = out.replace(/\s*Drag and drop an option to fill in each blank\.?/gi, '');
  if (title) {
    out = out.replace(new RegExp(`\\s*${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`, 'i'), ' ');
  }
  out = clean(out);
  return out || undefined;
}

function stemText(q: PtpQuestion): string {
  return stemWithInlineBlank(q);
}

function isJunkNotesLine(line: string): boolean {
  const t = clean(line);
  if (!t) return true;
  if (isOptionBankLine(t)) return true;
  if (/\[Cambridge IELTS/i.test(t)) return true;
  if (/^https?:\/\//i.test(t)) return true;
  if (/^\[.*\]\([^)]+\)$/.test(t)) return true;
  return false;
}

/** Keep blank markers as `(N)` so the CBT can swap them for inputs. */
function normalizeBlankMarkers(text: string): string {
  return (
    String(text ?? '')
      // Strip fill-in underlines/ellipsis after (N), but NEVER a single sentence period.
      // Bad: `(31) . However` → `(31) However`  |  Good: keep `(31). However`
      .replace(/\((\d+)\)[ \t]*(?:\.{2,}|…+|⋯+|_{2,}|[–—\-·]{2,})/g, '($1)')
      // `(31) .` / `(31)  .` → `(31).` (period is real punctuation, not a blank)
      .replace(/\((\d+)\)[ \t]+\./g, '($1).')
      // Drop orphan underlines (OCR sometimes leaves a second blank without a number).
      .replace(/,[ \t]*(?:\.{2,}|…+|⋯+|_{2,}|[–—\-·]{2,})/g, ',')
      .replace(/[ \t]+(?:\.{3,}|…+|⋯+|_{3,}|[–—\-·]{3,})(?=[ \t]*[,;.])/g, '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim()
  );
}

function notesTitleFrom(group: PtpQuestion[]): string | undefined {
  for (const q of group) {
    const qd = q.question_data ?? {};
    const titled = clean(qd.notes_title);
    if (titled) return titled;
    for (const line of qd.notes_lines ?? []) {
      const md = clean(line).match(/^#{1,3}\s+(.+)$/);
      if (md) return clean(md[1]);
    }
  }
  return undefined;
}

function richestNotesLines(group: PtpQuestion[]): string[] {
  let best: string[] = [];
  let bestScore = -1;
  for (const q of group) {
    const title = clean(q.question_data?.notes_title);
    const lines = (q.question_data?.notes_lines ?? [])
      .map((line) => String(line ?? '').trim())
      .filter((line) => !isJunkNotesLine(line) && !isOptionBankLine(line))
      .map((line) => normalizeBlankMarkers(line.replace(/^#{1,3}\s+/, '')))
      .filter(Boolean)
      // Title is rendered separately — don't duplicate it in the prompt body.
      .filter((line) => {
        if (!title) return true;
        const bare = clean(line.replace(/\*+/g, ''));
        return bare.toLowerCase() !== title.toLowerCase();
      });
    const blankCount = lines.filter((line) => /\(\d+\)/.test(line)).length;
    // Prefer the fullest outline (headings + non-blank bullets + blanks), not blanks-only.
    const score = blankCount * 1000 + lines.length * 10 + lines.join('').length;
    if (score > bestScore) {
      bestScore = score;
      best = lines;
    }
  }
  return best;
}

/** Notes/summary instructions: keep word-limit rule on its own line. */
function cleanNotesInstructions(instruction: string | undefined): string | undefined {
  let text = clean(instruction);
  if (!text) return undefined;
  text = text.replace(
    /\s+((?:Choose|Write)\s+(?:ONE WORD ONLY|NO MORE THAN)[^.]*\.?)/i,
    '\n$1',
  );
  return text.replace(/\n+/g, '\n').trim() || undefined;
}

function isTypedNotesOrSummary(q: PtpQuestion): boolean {
  const instruction = q.instruction ?? '';
  if (/list of words/i.test(instruction)) return false;
  if (/complete the notes|notes below/i.test(instruction)) return true;
  if (/complete the summary|summary below/i.test(instruction)) return true;
  if (/flow[- ]?chart/i.test(instruction)) return true;
  const lines = q.question_data?.notes_lines ?? [];
  return lines.some(
    (line) => /\(\d+\)/.test(line) && !isOptionBankLine(line) && !isJunkNotesLine(line),
  );
}

function classify(q: PtpQuestion): Family {
  const code = q.question_type_code;
  const instruction = q.instruction ?? '';
  const qd = q.question_data ?? {};

  if (code === 'yes_no_not_given') return 'radio_ynng';
  if (code === 'true_false_not_given') return 'radio_tfng';

  if (
    code === 'matching_information' ||
    code === 'list_of_headings' ||
    code === 'matching_table' ||
    code === 'matching_features'
  ) {
    return 'matching';
  }

  if (code === 'multiple_choice') {
    if (/which (section|paragraph)/i.test(instruction)) return 'matching';
    // Shared A–K endings bank → one drag_drop block, not N radio MCQs.
    if (/correct ending/i.test(instruction)) return 'summary_list';
    if (
      /complete the summary|list of words/i.test(instruction) ||
      (qd.notes_lines ?? []).some(isOptionBankLine)
    ) {
      return 'summary_list';
    }
    if (isChooseLettersMulti(instruction)) return 'checkbox_multi';
    return 'radio_mcq';
  }

  if (code === 'sentence_completion') {
    if (qd.diagram_url || qd.diagram_urls?.length) return 'diagram';
    // Letter answers for "correct ending" are a shared bank, not a matching table.
    if (/correct ending/i.test(instruction)) return 'summary_list';
    if (isLetterOnly(q)) return 'matching';
    if (isTypedNotesOrSummary(q)) return 'text_notes';
    return 'text_blank';
  }

  if (code === 'table_completion') {
    // Mis-tagged summary-from-list: blanks live in notes_lines; A–O bank sits in table cells.
    const notesHaveBlanks = (qd.notes_lines ?? []).some(
      (line) =>
        /\(\d+\)/.test(line) && !isOptionBankLine(line) && !isJunkNotesLine(line),
    );
    if (
      /complete the summary|list of words/i.test(instruction) ||
      (notesHaveBlanks && tableIsWordBank(qd.table))
    ) {
      return 'summary_list';
    }
    return 'text_table';
  }

  throw new Error(`Q${q.number}: unsupported PTP type "${code}"`);
}

function groupKey(q: PtpQuestion, family: Family): string {
  const gh = clean(q.question_data?.group_heading);
  const instr = clean(q.instruction);
  if (family === 'diagram') {
    const url =
      clean(q.question_data?.diagram_url) ||
      clean(q.question_data?.diagram_urls?.[0]);
    return `${q.part}::diagram::${url}`;
  }
  if (
    family === 'matching' ||
    family === 'summary_list' ||
    family === 'text_notes' ||
    family === 'text_table' ||
    family === 'checkbox_multi'
  ) {
    return `${q.part}::${family}::${gh || instr}`;
  }
  // Shared "Complete the sentences" sets → one block with inline blanks.
  if (
    family === 'text_blank' &&
    /complete the sentences|complete each sentence/i.test(instr)
  ) {
    return `${q.part}::text_blank::${instr}`;
  }
  // Single-item primitives stay one-per-question.
  return `${q.part}::${family}::${q.number}`;
}

function questionTypeFor(family: Family, q: PtpQuestion): string {
  switch (family) {
    case 'radio_ynng':
      return 'yes_no_not_given';
    case 'radio_tfng':
      return 'true_false_not_given';
    case 'radio_mcq':
      return 'multiple_choice_one';
    case 'checkbox_multi':
      return 'multiple_choice_multi';
    case 'matching':
      if (q.question_type_code === 'list_of_headings') return 'matching_headings';
      if (q.question_type_code === 'matching_table' || isLetterOnly(q)) {
        return 'matching_features';
      }
      return 'matching_information';
    case 'summary_list':
      if (/correct ending/i.test(q.instruction ?? '')) {
        return 'matching_sentence_endings';
      }
      return 'summary_completion_list';
    case 'diagram':
      return 'diagram_label_completion';
    case 'text_notes': {
      const instr = q.instruction ?? '';
      if (/notes/i.test(instr)) return 'note_completion';
      return 'summary_completion_typed';
    }
    case 'text_table':
      return 'table_completion';
    case 'text_blank':
      return 'sentence_completion';
    default:
      return q.question_type_code;
  }
}

function ensureCorrectInBank(bank: Option[], correct: string): Option[] {
  const id = normCode(correct);
  if (bank.some((o) => o.id === id)) return bank;
  const found = bank.find((o) => o.id.toLowerCase() === id.toLowerCase());
  if (found) return bank;
  return mergeOptions(bank, [{ id, label: id }]);
}

function buildRadio(q: PtpQuestion, options: Option[], questionType: string): MappedPtpQuestion {
  let bank = options;
  const correct = firstAccepted(q);
  bank = ensureCorrectInBank(bank, correct);
  if (bank.length < 2) {
    throw new Error(`Q${q.number}: need ≥2 options`);
  }
  const correctId =
    bank.find((o) => o.id === normCode(correct))?.id ||
    bank.find((o) => o.id.toLowerCase() === correct.toLowerCase())?.id ||
    normCode(correct);

  const qd = q.question_data ?? {};
  const prompt =
    clean(qd.statement) ||
    clean(qd.title) ||
    stemText(q) ||
    `Question ${q.number}`;

  return {
    number: q.number,
    numbers: [q.number],
    part: q.part,
    questionType,
    marks: 1,
    payload: parseQuestionPayload({
      primitive: QuestionPrimitive.RADIO_SELECT,
      prompt,
      options: bank,
      correct_answer: correctId,
      instructions: clean(q.instruction) || undefined,
    }),
  };
}

function chooseLettersPrompt(group: PtpQuestion[]): string {
  const first = group[0];
  const last = group[group.length - 1];
  const qd = first.question_data ?? {};
  const stmt = clean(qd.statement);
  if (stmt && !/^Question\s+\d+$/i.test(stmt)) return stmt;

  const instr = clean(first.instruction) || '';
  const which = instr.match(
    /Which\s+(?:TWO|THREE|FOUR|FIVE|SIX|SEVEN|\d+)\b[\s\S]*?\?/i,
  );
  if (which) return clean(which[0]);
  const list = instr.match(/The list below[\s\S]*?\?/i);
  if (list) return clean(list[0]);

  return (
    clean(qd.group_heading) ||
    (first.number === last.number
      ? `Question ${first.number}`
      : `Questions ${first.number}–${last.number}`)
  );
}

/** Choose TWO/FIVE letters → one checkbox_multi covering the answer-sheet range. */
function buildCheckboxMulti(group: PtpQuestion[]): MappedPtpQuestion {
  const sorted = [...group].sort((a, b) => a.number - b.number);
  const first = sorted[0];
  const required =
    requiredSelectionsFromInstruction(first.instruction ?? '') ?? sorted.length;

  let bank = collectBank(sorted);
  // Fill any missing letters from "A–J" / "A—K" ranges (stubs get labels from source later).
  bank = mergeOptions(bank, lettersFromInstruction(first.instruction ?? ''));

  const corrects: string[] = [];
  for (const q of sorted) {
    for (const a of acceptedList(q)) {
      const id = normCode(a);
      bank = ensureCorrectInBank(bank, id);
      if (!corrects.includes(id)) corrects.push(id);
    }
  }

  if (bank.length < 2) {
    throw new Error(`Q${first.number}: checkbox_multi needs ≥2 options`);
  }
  if (corrects.length < 1) {
    throw new Error(`Q${first.number}: checkbox_multi missing correct answers`);
  }

  const answerSlots = sorted.map((q) => String(q.number));
  const prompt = chooseLettersPrompt(sorted);
  let instructions =
    cleanMatchingInstructions(first.instruction) ||
    clean(first.instruction) ||
    undefined;
  if (instructions && prompt) {
    instructions = instructions.replace(prompt, '').trim() || undefined;
  }
  if (instructions) {
    // Cambridge line breaks: "Choose FIVE letters, A-J." then "Write the correct…"
    instructions = instructions
      .replace(
        /(Choose\s+(?:ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|\d+)\s+letters?,?\s*[A-Z]\s*[-–—]\s*[A-Z]\.?)/i,
        '$1\n',
      )
      .replace(/\s*(Write the correct letters[^.!?]*[.!?]?)/i, '\n$1')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/\n{2,}/g, '\n')
      .trim();
  }

  return {
    number: first.number,
    numbers: sorted.map((q) => q.number),
    part: first.part,
    questionType: 'multiple_choice_multi',
    marks: required,
    payload: parseQuestionPayload({
      primitive: QuestionPrimitive.CHECKBOX_MULTI,
      prompt,
      options: bank,
      correct_answers: corrects,
      required_selections: required,
      answer_slots: answerSlots,
      instructions,
    }),
  };
}

function buildMatching(group: PtpQuestion[]): MappedPtpQuestion {
  const sorted = [...group].sort((a, b) => a.number - b.number);
  let bank = collectBank(sorted);
  const items = sorted.map((q) => {
    const correct = firstAccepted(q);
    bank = ensureCorrectInBank(bank, correct);
    const correctId =
      bank.find((o) => o.id === normCode(correct))?.id ||
      bank.find((o) => o.id.toLowerCase() === correct.toLowerCase())?.id ||
      normCode(correct);
    return {
      id: String(q.number),
      label: matchingItemLabel(q),
      correct_category_id: correctId,
    };
  });

  if (bank.length < 2) throw new Error(`Q${sorted[0].number}: matching bank too small`);

  return {
    number: sorted[0].number,
    numbers: sorted.map((q) => q.number),
    part: sorted[0].part,
    questionType: questionTypeFor('matching', sorted[0]),
    marks: sorted.length,
    payload: parseQuestionPayload({
      primitive: QuestionPrimitive.CLASSIFICATION_GRID,
      prompt: 'Match each item to the correct option.',
      categories: bank.map((o) => ({
        id: o.id,
        label: o.label === o.id ? o.id : o.label.replace(new RegExp(`^${o.id}\\s+`), ''),
      })),
      items,
      instructions: cleanMatchingInstructions(sorted[0].instruction),
    }),
  };
}

/** Matching / which-paragraph statements — never append `(N)`; the UI already boxes the number. */
function matchingItemLabel(q: PtpQuestion): string {
  const qd = q.question_data ?? {};
  const blank = clean(qd.blank_label) || String(q.number);
  const raw =
    clean(qd.statement) ||
    clean(qd.title) ||
    stripInstruction(clean(qd.prefix), q.instruction ?? '') ||
    '';
  const label = cleanStem(raw, blank);
  // Also strip a trailing `(N)` that may sit mid-string before punctuation.
  const stripped = label
    .replace(new RegExp(`\\(\\s*${blank}\\s*\\)`, 'g'), '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  return stripped || `Question ${q.number}`;
}

function buildSummaryList(group: PtpQuestion[]): MappedPtpQuestion {
  const sorted = [...group].sort((a, b) => a.number - b.number);
  let bank = collectBank(sorted);
  const blanks = sorted.map((q) => {
    const correct = firstAccepted(q);
    bank = ensureCorrectInBank(bank, correct);
    const correctId =
      bank.find((o) => o.id === normCode(correct))?.id ||
      bank.find((o) => o.id.toLowerCase() === correct.toLowerCase())?.id ||
      normCode(correct);
    return { id: String(q.number), correct_answer: correctId };
  });

  if (bank.length < 2) throw new Error(`Q${sorted[0].number}: summary bank too small`);

  const title = notesTitleFrom(sorted);
  const prompt = summaryPromptFromGroup(sorted);
  const blankIds = blanks.map((b) => b.id);
  for (const id of blankIds) {
    if (!new RegExp(`\\(${id}\\)`).test(prompt)) {
      throw new Error(
        `Q${sorted[0].number}: summary prompt missing blank (${id}) — paragraphs were dropped`,
      );
    }
  }

  return {
    number: sorted[0].number,
    numbers: sorted.map((q) => q.number),
    part: sorted[0].part,
    questionType: questionTypeFor('summary_list', sorted[0]),
    marks: sorted.length,
    payload: parseQuestionPayload({
      primitive: QuestionPrimitive.DRAG_DROP_BANK,
      prompt: normalizeBlankMarkers(prompt),
      title,
      bank: bank.map((o) => ({
        id: o.id,
        label: o.label === o.id ? o.id : o.label.replace(new RegExp(`^${o.id}\\s+`), ''),
      })),
      blanks,
      instructions: cleanInstructions(sorted[0].instruction, title),
    }),
  };
}

function buildTextBlank(group: PtpQuestion[]): MappedPtpQuestion {
  const sorted = [...group].sort((a, b) => a.number - b.number);
  const first = sorted[0];
  const blanks = sorted.map((q) => ({
    id: clean(q.question_data?.blank_label) || String(q.number),
    correct_answers: acceptedList(q),
  }));
  const prompt = sorted.map((q) => stemWithInlineBlank(q)).join('\n');

  return {
    number: first.number,
    numbers: sorted.map((q) => q.number),
    part: first.part,
    questionType: questionTypeFor('text_blank', first),
    marks: sorted.length,
    payload: parseQuestionPayload({
      primitive: QuestionPrimitive.TEXT_BLANK,
      prompt,
      blanks,
      word_limit: wordLimit(first.instruction ?? ''),
      layout: 'plain',
      instructions: clean(first.instruction) || undefined,
    }),
  };
}

function buildTextNotes(group: PtpQuestion[]): MappedPtpQuestion {
  const sorted = [...group].sort((a, b) => a.number - b.number);
  const first = sorted[0];
  const lines = richestNotesLines(sorted);
  const title = notesTitleFrom(sorted);

  let prompt = lines.join('\n');
  if (!prompt || !/\(\d+\)/.test(prompt)) {
    // Fall back: one stem per blank so the UI still shows numbered inputs.
    prompt = sorted
      .map((q) => {
        const id = clean(q.question_data?.blank_label) || String(q.number);
        const stem = stemText(q);
        return stem.includes(`(${id})`) ? stem : `${stem} (${id})`;
      })
      .join('\n');
  }

  const instr = first.instruction ?? '';
  let layout: 'notes' | 'summary' | 'flowchart' = 'summary';
  if (/flow[- ]?chart/i.test(instr)) layout = 'flowchart';
  else if (/notes/i.test(instr) || lines.some((l) => /^[•\-]\s/.test(l))) {
    layout = 'notes';
  }

  const blanks = sorted.map((q) => ({
    id: clean(q.question_data?.blank_label) || String(q.number),
    correct_answers: acceptedList(q),
  }));

  // Flowchart chrome belongs in paper JSON, not the React renderer.
  const finalPrompt =
    layout === 'flowchart'
      ? normalizeBlankMarkers(prompt)
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
          .join('\n↓\n')
      : normalizeBlankMarkers(prompt);

  return {
    number: first.number,
    numbers: sorted.map((q) => q.number),
    part: first.part,
    questionType:
      layout === 'flowchart'
        ? 'flowchart_completion'
        : questionTypeFor('text_notes', first),
    marks: sorted.length,
    payload: parseQuestionPayload({
      primitive: QuestionPrimitive.TEXT_BLANK,
      prompt: finalPrompt,
      blanks,
      word_limit: wordLimit(instr),
      layout,
      title,
      instructions: cleanNotesInstructions(instr),
    }),
  };
}

function buildTextTable(group: PtpQuestion[]): MappedPtpQuestion {
  const sorted = [...group].sort((a, b) => a.number - b.number);
  const first = sorted[0];
  const source =
    sorted.find((q) => (q.question_data?.table?.rows?.length ?? 0) > 0) ?? first;
  const rawTable = source.question_data?.table;

  // Word bank mis-stored as a table → treat as summary-from-list.
  if (tableIsWordBank(rawTable)) {
    return buildSummaryList(sorted);
  }

  const headers = (rawTable?.headers ?? []).map((h) => normalizeBlankMarkers(h));
  const rows = (rawTable?.rows ?? []).map((row) =>
    row.map((cell) => normalizeBlankMarkers(cell)),
  );

  if (!rows.length) {
    // No shared table body — fall back to notes-style stems.
    return buildTextNotes(sorted);
  }

  const blanks = sorted.map((q) => ({
    id: clean(q.question_data?.blank_label) || String(q.number),
    correct_answers: acceptedList(q),
  }));

  const tableBlob = `${headers.join(' ')}\n${rows.map((r) => r.join(' ')).join('\n')}`;
  const missingInTable = blanks.filter(
    (b) => !new RegExp(`\\(${b.id}\\)`).test(tableBlob),
  );
  // Blanks live in notes/summary prose, not cells — fall back to notes layout.
  if (missingInTable.length) {
    return buildTextNotes(sorted);
  }

  return {
    number: first.number,
    numbers: sorted.map((q) => q.number),
    part: first.part,
    questionType: questionTypeFor('text_table', first),
    marks: sorted.length,
    payload: parseQuestionPayload({
      primitive: QuestionPrimitive.TEXT_BLANK,
      prompt: notesTitleFrom(sorted) || 'Complete the table',
      blanks,
      word_limit: wordLimit(first.instruction ?? ''),
      layout: 'table',
      title: notesTitleFrom(sorted),
      table: { headers, rows },
      instructions: clean(first.instruction) || undefined,
    }),
  };
}

function buildDiagram(group: PtpQuestion[]): MappedPtpQuestion {
  const sorted = [...group].sort((a, b) => a.number - b.number);
  const qd0 = sorted[0].question_data ?? {};
  const imageUrl =
    clean(qd0.diagram_url) || clean(qd0.diagram_urls?.[0]);
  if (!imageUrl) throw new Error(`Q${sorted[0].number}: missing diagram url`);

  const blanks = sorted.map((q, idx) => {
    const blankId = clean(q.question_data?.blank_label) || String(q.number);
    return {
      id: blankId,
      position: {
        x_pct: 78,
        y_pct: Math.min(12 + ((idx % 8) + 1) * 10, 88),
      },
      correct_answers: acceptedList(q),
    };
  });

  return {
    number: sorted[0].number,
    numbers: sorted.map((q) => q.number),
    part: sorted[0].part,
    questionType: 'diagram_label_completion',
    marks: sorted.length,
    payload: parseQuestionPayload({
      primitive: QuestionPrimitive.DIAGRAM_LABEL,
      image_url: imageUrl,
      instructions: clean(sorted[0].instruction) || undefined,
      blanks,
    }),
  };
}

function buildGroup(family: Family, group: PtpQuestion[]): MappedPtpQuestion {
  switch (family) {
    case 'radio_ynng':
      return buildRadio(group[0], YES_NO, 'yes_no_not_given');
    case 'radio_tfng':
      return buildRadio(group[0], TRUE_FALSE, 'true_false_not_given');
    case 'radio_mcq': {
      const q = group[0];
      let bank = collectBank([q]);
      if (bank.length < 2) bank = lettersFromAccepted(q.accepted ?? []);
      return buildRadio(q, bank, 'multiple_choice_one');
    }
    case 'checkbox_multi':
      return buildCheckboxMulti(group);
    case 'matching':
      return buildMatching(group);
    case 'summary_list':
      return buildSummaryList(group);
    case 'text_notes':
      return buildTextNotes(group);
    case 'text_table':
      return buildTextTable(group);
    case 'text_blank':
      return buildTextBlank(group);
    case 'diagram':
      return buildDiagram(group);
    default:
      throw new Error(`Unknown family ${family}`);
  }
}

/**
 * Answer-sheet numbers for palette / review, derived from standard payload.
 */
export function getAnswerSheetSlots(payload: QuestionPayload): string[] {
  switch (payload.primitive) {
    case QuestionPrimitive.CLASSIFICATION_GRID:
      return payload.items.map((i) => i.id);
    case QuestionPrimitive.DRAG_DROP_BANK:
    case QuestionPrimitive.TEXT_BLANK:
    case QuestionPrimitive.DIAGRAM_LABEL:
      return payload.blanks.map((b) => b.id);
    case QuestionPrimitive.CHECKBOX_MULTI:
      return payload.answer_slots?.length ? [...payload.answer_slots] : [];
    default:
      return [];
  }
}

export function mapPtpQuestion(q: PtpQuestion): MappedPtpQuestion {
  const family = classify(q);
  return buildGroup(family, [q]);
}

export function mapPtpPaper(paper: PtpPaper): {
  sourceKey: string;
  title: string;
  skill: 'reading' | 'listening';
  durationMinutes?: number;
  sections: Array<{
    orderIndex: number;
    title: string;
    passageText?: string;
    audioUrl?: string;
    transcriptText?: string;
    durationSeconds?: number;
  }>;
  questions: MappedPtpQuestion[];
} {
  if (paper.module !== 'reading' && paper.module !== 'listening') {
    throw new Error(`Unsupported module: ${paper.module}`);
  }

  const skill = paper.module === 'listening' ? 'listening' : 'reading';
  const sections = [...paper.parts]
    .sort((a, b) => a.part - b.part)
    .map((part) => ({
      orderIndex: part.part,
      title:
        clean(part.title) ||
        (skill === 'listening' ? `Part ${part.part}` : `Passage ${part.part}`),
      passageText: String(part.passage_md ?? ''),
      audioUrl: part.audio_url,
      transcriptText: part.transcript_md,
      durationSeconds: part.duration_seconds,
    }));

  const deduped = dedupePtpQuestions(paper.questions);
  const buckets = new Map<string, { family: Family; items: PtpQuestion[] }>();

  for (const q of deduped) {
    const family = classify(q);
    const key = groupKey(q, family);
    const bucket = buckets.get(key);
    if (bucket) bucket.items.push(q);
    else buckets.set(key, { family, items: [q] });
  }

  const questions = [...buckets.values()]
    .map(({ family, items }) => buildGroup(family, items))
    .sort((a, b) => a.number - b.number);

  return {
    sourceKey: paper.id,
    title: clean(paper.title) || paper.id,
    skill,
    durationMinutes: paper.duration_minutes,
    sections,
    questions,
  };
}
