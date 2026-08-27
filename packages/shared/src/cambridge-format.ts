/**
 * Cambridge Academic Reading CBT format lock.
 *
 * The five golden papers (cam-c20-t1..t4, cam-c21-t1) define the allowed shape.
 * Any paper that fails these rules MUST NOT be imported into the DB.
 */

import { QuestionPrimitive } from './question-primitives';
import type { QuestionPayload } from './question-payload';
import type { MappedPtpQuestion, PtpPaper } from './ptp-mapper';
import type { FinalizeIssue } from './ptp-finalize';

/** Locked Cambridge source files — do not edit without re-running the lock script. */
export const CAMBRIDGE_GOLDEN_PAPERS = [
  'cam-c20-t1.json',
  'cam-c20-t2.json',
  'cam-c20-t3.json',
  'cam-c20-t4.json',
  'cam-c21-t1.json',
] as const;

export const CAMBRIDGE_ALLOWED_PRIMITIVES = new Set<string>([
  QuestionPrimitive.RADIO_SELECT,
  QuestionPrimitive.CHECKBOX_MULTI,
  QuestionPrimitive.TEXT_BLANK,
  QuestionPrimitive.DRAG_DROP_BANK,
  QuestionPrimitive.CLASSIFICATION_GRID,
  QuestionPrimitive.DIAGRAM_LABEL,
]);

export const CAMBRIDGE_ALLOWED_QUESTION_TYPES = new Set<string>([
  'true_false_not_given',
  'yes_no_not_given',
  'multiple_choice_one',
  'multiple_choice_multi',
  'note_completion',
  'summary_completion_typed',
  'summary_completion_list',
  'matching_sentence_endings',
  'table_completion',
  'flowchart_completion',
  'sentence_completion',
  'matching_information',
  'matching_headings',
  'matching_features',
  'diagram_label_completion',
]);

function push(
  issues: FinalizeIssue[],
  level: 'error' | 'warn',
  code: string,
  message: string,
  question?: number,
) {
  issues.push({ level, code, message, question });
}

function optionBody(id: string, label: string): string {
  return String(label ?? '')
    .replace(new RegExp(`^${id}\\s*[.)]?\\s*`, 'i'), '')
    .trim();
}

function expectedPartForQuestion(n: number): 1 | 2 | 3 {
  if (n <= 13) return 1;
  if (n <= 26) return 2;
  return 3;
}

/**
 * Strict Cambridge CBT format checks on a mapped paper.
 * Call after mapPtpPaper — errors mean "do not import".
 */
export function validateCambridgeFormat(
  paper: PtpPaper,
  mapped: {
    sourceKey: string;
    title: string;
    sections: Array<{ orderIndex: number; title?: string; passageText?: string }>;
    questions: MappedPtpQuestion[];
  },
  issues: FinalizeIssue[],
  opts: { expectQuestionCount?: number } = {},
): void {
  const expectCount = opts.expectQuestionCount ?? 40;

  if (mapped.sections.length !== 3) {
    push(
      issues,
      'error',
      'cambridge_sections',
      `Cambridge format requires exactly 3 passages, got ${mapped.sections.length}`,
    );
  }

  const slotSet = new Set<number>();
  for (const mq of mapped.questions) {
    const nums = mq.numbers?.length ? mq.numbers : [mq.number];
    for (const n of nums) slotSet.add(n);

    if (!CAMBRIDGE_ALLOWED_PRIMITIVES.has(mq.payload.primitive)) {
      push(
        issues,
        'error',
        'cambridge_primitive',
        `Unsupported primitive "${mq.payload.primitive}" — not in Cambridge CBT set`,
        nums[0],
      );
    }
    if (!CAMBRIDGE_ALLOWED_QUESTION_TYPES.has(mq.questionType)) {
      push(
        issues,
        'error',
        'cambridge_question_type',
        `Unsupported questionType "${mq.questionType}"`,
        nums[0],
      );
    }

    for (const n of nums) {
      const expectPart = expectedPartForQuestion(n);
      if (mq.part !== expectPart) {
        push(
          issues,
          'error',
          'cambridge_part_range',
          `Q${n} must be in Passage ${expectPart} (got part ${mq.part})`,
          n,
        );
      }
    }

    validateCambridgePayload(mq, issues);
  }

  if (slotSet.size !== expectCount) {
    push(
      issues,
      'error',
      'cambridge_slot_count',
      `Cambridge format requires ${expectCount} answer slots, got ${slotSet.size}`,
    );
  }
}

function validateCambridgePayload(mq: MappedPtpQuestion, issues: FinalizeIssue[]) {
  const payload = mq.payload as QuestionPayload;
  const nums = mq.numbers?.length ? mq.numbers : [mq.number];
  const q0 = nums[0];

  // Instructions required for every mapped group (Cambridge always shows them).
  const instr = 'instructions' in payload ? String(payload.instructions ?? '').trim() : '';
  if (!instr && payload.primitive !== QuestionPrimitive.DIAGRAM_LABEL) {
    // radio prompts often carry stem; still want shared instructions from source
    if (
      payload.primitive === QuestionPrimitive.DRAG_DROP_BANK ||
      payload.primitive === QuestionPrimitive.CLASSIFICATION_GRID ||
      (payload.primitive === QuestionPrimitive.TEXT_BLANK &&
        (payload.layout === 'notes' ||
          payload.layout === 'summary' ||
          payload.layout === 'table' ||
          payload.layout === 'flowchart'))
    ) {
      push(
        issues,
        'error',
        'cambridge_missing_instructions',
        `${payload.primitive} missing instructions`,
        q0,
      );
    }
  }

  // Matching / summary-from-list must not jam "A. Name B. Name" into instructions.
  if (
    (payload.primitive === QuestionPrimitive.CLASSIFICATION_GRID ||
      payload.primitive === QuestionPrimitive.DRAG_DROP_BANK) &&
    /\bA\.\s+\S.+\bB\.\s+\S/.test(instr)
  ) {
    push(
      issues,
      'error',
      'cambridge_jammed_option_list',
      'Option list (A. … B. …) must not stay inside instructions — put names on categories/bank',
      q0,
    );
  }

  switch (payload.primitive) {
    case QuestionPrimitive.TEXT_BLANK: {
      if (payload.layout === 'notes') {
        const prompt = String(payload.prompt ?? '');
        const present = new Set<string>();
        for (const m of prompt.matchAll(/\((\d+)\)/g)) present.add(m[1]);
        for (const blank of payload.blanks) {
          if (!present.has(String(blank.id))) {
            push(
              issues,
              'error',
              'cambridge_notes_missing_blank',
              `Notes layout missing blank (${blank.id}) in prompt`,
              Number(blank.id) || q0,
            );
          }
        }
        // Bullet notes with several blanks should keep outline lines (headings / non-blank bullets).
        // Skip when the prompt is a dense multi-blank paragraph (summary-style under notes).
        const lines = prompt.split('\n').map((l) => l.trim()).filter(Boolean);
        const bulletLines = lines.filter((l) => /^[•\-*]/.test(l));
        if (bulletLines.length >= 4 && payload.blanks.length >= 4) {
          const outlineExtras = lines.filter((l) => !/\(\d+\)/.test(l));
          if (outlineExtras.length === 0 && bulletLines.length === payload.blanks.length) {
            push(
              issues,
              'warn',
              'cambridge_notes_outline_thin',
              'Notes may be missing section headings / non-blank bullets (Cambridge outline)',
              q0,
            );
          }
        }
      }
      break;
    }
    case QuestionPrimitive.DRAG_DROP_BANK: {
      for (const b of payload.bank) {
        if (!optionBody(b.id, b.label) && /^[A-Z]$/.test(b.id)) {
          // Letter-only bank is OK for sentence endings; named banks need labels.
          // Only error if SOME have bodies and this one doesn't (except pure letter banks).
        }
      }
      const rich = payload.bank.filter((b) => optionBody(b.id, b.label).length > 1);
      const stubs = payload.bank.filter(
        (b) => /^[A-Z]$/.test(b.id) && optionBody(b.id, b.label).length <= 1,
      );
      if (rich.length > 0 && stubs.some((s) => s.id === 'O' || s.id === 'R')) {
        push(
          issues,
          'error',
          'cambridge_spurious_or',
          'Bank contains spurious O/R from instruction parse',
          q0,
        );
      }
      break;
    }
    case QuestionPrimitive.CLASSIFICATION_GRID: {
      if (payload.items.length !== nums.length) {
        push(
          issues,
          'error',
          'cambridge_matching_count',
          `Matching items (${payload.items.length}) must equal question range (${nums.length})`,
          q0,
        );
      }
      for (const item of payload.items) {
        if (!String(item.label ?? '').trim()) {
          push(issues, 'error', 'cambridge_empty_item', `Matching item ${item.id} has empty label`, Number(item.id));
        }
      }
      break;
    }
    case QuestionPrimitive.RADIO_SELECT: {
      if (payload.options.length < 2) {
        push(issues, 'error', 'cambridge_mcq_options', 'radio_select needs ≥ 2 options', q0);
      }
      {
        const letterOpts = payload.options.filter((o) => /^[A-Z]$/.test(o.id));
        const rich = letterOpts.filter((o) => optionBody(o.id, o.label).length > 1);
        const stubs = letterOpts.filter((o) => optionBody(o.id, o.label).length <= 1);
        // Partial bank: some letters have claim text, others are bare stubs → broken source.
        if (rich.length >= 2 && stubs.length > 0) {
          push(
            issues,
            'error',
            'cambridge_empty_mcq_option',
            `MCQ has ${stubs.length} letter option(s) without labels (${stubs.map((s) => s.id).join(', ')})`,
            q0,
          );
        }
      }
      break;
    }
    case QuestionPrimitive.CHECKBOX_MULTI: {
      if (payload.options.length < 2) {
        push(issues, 'error', 'cambridge_mcq_options', 'checkbox_multi needs ≥ 2 options', q0);
      }
      if (payload.required_selections < 2) {
        push(
          issues,
          'error',
          'cambridge_checkbox_required',
          'checkbox_multi must require ≥ 2 selections',
          q0,
        );
      }
      if (
        payload.answer_slots?.length &&
        payload.answer_slots.length !== nums.length
      ) {
        push(
          issues,
          'error',
          'cambridge_checkbox_slots',
          `answer_slots (${payload.answer_slots.length}) must match question range (${nums.length})`,
          q0,
        );
      }
      {
        const letterOpts = payload.options.filter((o) => /^[A-Z]$/.test(o.id));
        const rich = letterOpts.filter((o) => optionBody(o.id, o.label).length > 1);
        const stubs = letterOpts.filter((o) => optionBody(o.id, o.label).length <= 1);
        if (rich.length >= 2 && stubs.length > 0) {
          push(
            issues,
            'error',
            'cambridge_empty_mcq_option',
            `Multi-select has ${stubs.length} letter option(s) without labels (${stubs.map((s) => s.id).join(', ')})`,
            q0,
          );
        }
        // Expected full A–J (etc.) range from instructions when present.
        const range = instr.match(/\b([A-Z])\s*[-–—]\s*([A-Z])\b/);
        if (range && rich.length >= 2) {
          const start = range[1].charCodeAt(0);
          const end = range[2].charCodeAt(0);
          const missing: string[] = [];
          for (let c = start; c <= end; c += 1) {
            const id = String.fromCharCode(c);
            const opt = letterOpts.find((o) => o.id === id);
            if (!opt || optionBody(opt.id, opt.label).length <= 1) missing.push(id);
          }
          if (missing.length > 0) {
            push(
              issues,
              'error',
              'cambridge_incomplete_letter_bank',
              `Letter bank ${range[1]}–${range[2]} incomplete / unlabeled: ${missing.join(', ')}`,
              q0,
            );
          }
        }
      }
      break;
    }
    default:
      break;
  }
}

export type CambridgeLockEntry = {
  file: string;
  sourceKey: string;
  sha256: string;
  answerSlots: number;
  bankItems: number;
  primitives: Record<string, number>;
  questionTypes: Record<string, number>;
};

export type CambridgeLockFile = {
  version: 1;
  lockedAt: string;
  description: string;
  papers: CambridgeLockEntry[];
};
