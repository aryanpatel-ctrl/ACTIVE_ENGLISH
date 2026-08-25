/**
 * Strict finalizer for PTP / Cambridge reading papers.
 * Catches missing questions, answers, blanks-in-prompt, empty passages, etc.
 * Throws on any error-level issue when `strict: true` (default).
 */

import { mapPtpPaper, dedupePtpQuestions, type MappedPtpQuestion, type PtpPaper } from './ptp-mapper';
import { QuestionPrimitive } from './question-primitives';
import type { QuestionPayload } from './question-payload';
import { validateCambridgeFormat } from './cambridge-format';

export type FinalizeIssue = {
  level: 'error' | 'warn';
  code: string;
  message: string;
  question?: number;
};

export type FinalizeResult = {
  paper: PtpPaper;
  mapped: ReturnType<typeof mapPtpPaper>;
  issues: FinalizeIssue[];
};

function push(
  issues: FinalizeIssue[],
  level: 'error' | 'warn',
  code: string,
  message: string,
  question?: number,
) {
  issues.push({ level, code, message, question });
}

function blankIdsInText(text: string): Set<string> {
  const ids = new Set<string>();
  for (const m of String(text ?? '').matchAll(/\((\d+)\)/g)) ids.add(m[1]);
  return ids;
}

function validateMappedPayload(
  mappedQ: MappedPtpQuestion,
  issues: FinalizeIssue[],
) {
  const payload = mappedQ.payload as QuestionPayload;
  const nums = mappedQ.numbers?.length ? mappedQ.numbers : [mappedQ.number];

  switch (payload.primitive) {
    case QuestionPrimitive.DRAG_DROP_BANK:
    case QuestionPrimitive.TEXT_BLANK: {
      const prompt = payload.prompt ?? '';
      const tableBlob =
        payload.primitive === QuestionPrimitive.TEXT_BLANK && payload.table
          ? JSON.stringify(payload.table)
          : '';
      const haystack = `${prompt}\n${tableBlob}`;
      const present = blankIdsInText(haystack);
      for (const blank of payload.blanks) {
        if (!present.has(String(blank.id))) {
          push(
            issues,
            'error',
            'missing_blank_in_prompt',
            `Blank (${blank.id}) not found in prompt/table for ${payload.primitive}`,
            Number(blank.id) || nums[0],
          );
        }
      }
      // Group claims N blanks but prompt only embeds fewer (classic truncated summary).
      if (
        payload.blanks.length > 1 &&
        present.size < payload.blanks.length
      ) {
        push(
          issues,
          'error',
          'blank_count_mismatch',
          `Expected ${payload.blanks.length} blanks in prompt, found ${present.size}: [${[...present].join(',')}]`,
          nums[0],
        );
      }
      if (payload.primitive === QuestionPrimitive.DRAG_DROP_BANK) {
        if (payload.bank.length < 2) {
          push(issues, 'error', 'bank_too_small', 'Drag/drop bank has < 2 options', nums[0]);
        }
        for (const blank of payload.blanks) {
          const ok = payload.bank.some((b) => b.id === blank.correct_answer);
          if (!ok) {
            push(
              issues,
              'error',
              'answer_not_in_bank',
              `Correct answer "${blank.correct_answer}" for blank ${blank.id} not in bank`,
              Number(blank.id) || nums[0],
            );
          }
        }
        // Title-only prompt means the summary paragraph was dropped.
        const title = 'title' in payload ? String(payload.title ?? '').trim() : '';
        if (title && prompt.trim() === title) {
          push(
            issues,
            'error',
            'missing_paragraph',
            'Summary prompt is title-only; paragraph with blanks was lost',
            nums[0],
          );
        }
        if (prompt.trim().length < 20) {
          push(
            issues,
            'error',
            'missing_paragraph',
            'Summary prompt too short / empty',
            nums[0],
          );
        }
      }
      if (payload.primitive === QuestionPrimitive.TEXT_BLANK) {
        for (const blank of payload.blanks) {
          if (!blank.correct_answers?.length) {
            push(issues, 'error', 'missing_answer', `Blank ${blank.id} has no correct_answers`, Number(blank.id));
          }
        }
      }
      break;
    }
    case QuestionPrimitive.CLASSIFICATION_GRID: {
      if (payload.items.length !== nums.length && nums.length > 1) {
        // numbers may equal items; warn if mismatch with mapped numbers
        if (payload.items.length < nums.length) {
          push(
            issues,
            'error',
            'grid_item_count',
            `classification_grid has ${payload.items.length} items but ${nums.length} answer slots`,
            nums[0],
          );
        }
      }
      for (const item of payload.items) {
        const ok = payload.categories.some((c) => c.id === item.correct_category_id);
        if (!ok) {
          push(
            issues,
            'error',
            'answer_not_in_categories',
            `Item ${item.id} correct_category_id "${item.correct_category_id}" not in categories`,
            Number(item.id) || nums[0],
          );
        }
        // UI already shows boxed number — trailing (N) in the statement is a duplicate.
        if (new RegExp(`\\(\\s*${item.id}\\s*\\)\\s*$`).test(String(item.label ?? ''))) {
          push(
            issues,
            'error',
            'duplicate_item_number',
            `Matching item ${item.id} label still ends with (${item.id})`,
            Number(item.id) || nums[0],
          );
        }
      }
      // Spurious O/R from parsing "A, B, C or D" — letter columns with no name while others have names.
      const named = payload.categories.filter((c) => {
        const body = String(c.label ?? '')
          .replace(new RegExp(`^${c.id}\\s*[.)]?\\s*`, 'i'), '')
          .trim();
        return body.length > 1;
      });
      const stubs = payload.categories.filter((c) => {
        if (!/^[A-Z]$/.test(c.id)) return false;
        const body = String(c.label ?? '')
          .replace(new RegExp(`^${c.id}\\s*[.)]?\\s*`, 'i'), '')
          .trim();
        return body.length <= 1;
      });
      if (named.length > 0 && stubs.some((s) => s.id === 'O' || s.id === 'R')) {
        push(
          issues,
          'error',
          'spurious_or_letters',
          `Categories include spurious O/R from the word "or" in instructions`,
          nums[0],
        );
      }
      break;
    }
    case QuestionPrimitive.RADIO_SELECT: {
      if (!payload.correct_answer) {
        push(issues, 'error', 'missing_answer', 'radio_select missing correct_answer', nums[0]);
      } else if (!payload.options.some((o) => o.id === payload.correct_answer)) {
        push(
          issues,
          'error',
          'answer_not_in_options',
          `correct_answer "${payload.correct_answer}" not in options`,
          nums[0],
        );
      }
      {
        // Catch O/R invented from the word "or" in "A, B, C or D".
        const letterOpts = payload.options.filter((o) => /^[A-Z]$/.test(o.id));
        const rich = letterOpts.filter((opt) => {
          const body = String(opt.label ?? '')
            .replace(new RegExp(`^${opt.id}\\s*[.)]?\\s*`, 'i'), '')
            .trim();
          return body.length > 0;
        });
        for (const opt of letterOpts) {
          if (opt.id !== 'O' && opt.id !== 'R') continue;
          const body = String(opt.label ?? '')
            .replace(new RegExp(`^${opt.id}\\s*[.)]?\\s*`, 'i'), '')
            .trim();
          if (!body && rich.length > 0) {
            push(
              issues,
              'error',
              'spurious_or_letters',
              `Option "${opt.id}" looks like a spurious letter from the word "or"`,
              nums[0],
            );
          }
        }
      }
      break;
    }
    case QuestionPrimitive.CHECKBOX_MULTI: {
      if (!payload.correct_answers?.length) {
        push(issues, 'error', 'missing_answer', 'checkbox_multi missing correct_answers', nums[0]);
      }
      if (payload.required_selections < 2) {
        push(
          issues,
          'error',
          'checkbox_required',
          `checkbox_multi required_selections should be ≥ 2 (got ${payload.required_selections})`,
          nums[0],
        );
      }
      if (
        payload.correct_answers.length > 0 &&
        payload.correct_answers.length !== payload.required_selections
      ) {
        push(
          issues,
          'error',
          'checkbox_answer_count',
          `correct_answers (${payload.correct_answers.length}) must equal required_selections (${payload.required_selections})`,
          nums[0],
        );
      }
      for (const a of payload.correct_answers) {
        if (!payload.options.some((o) => o.id === a)) {
          push(issues, 'error', 'answer_not_in_options', `correct_answer "${a}" not in options`, nums[0]);
        }
      }
      {
        const letterOpts = payload.options.filter((o) => /^[A-Z]$/.test(o.id));
        const rich = letterOpts.filter((opt) => {
          const body = String(opt.label ?? '')
            .replace(new RegExp(`^${opt.id}\\s*[.)]?\\s*`, 'i'), '')
            .trim();
          return body.length > 1;
        });
        for (const opt of letterOpts) {
          if (opt.id !== 'O' && opt.id !== 'R') continue;
          const body = String(opt.label ?? '')
            .replace(new RegExp(`^${opt.id}\\s*[.)]?\\s*`, 'i'), '')
            .trim();
          if (!body && rich.length > 0) {
            push(
              issues,
              'error',
              'spurious_or_letters',
              `Option "${opt.id}" looks like a spurious letter from the word "or"`,
              nums[0],
            );
          }
        }
      }
      break;
    }
    case QuestionPrimitive.DIAGRAM_LABEL: {
      if (!payload.image_url) {
        push(issues, 'error', 'missing_diagram', 'diagram_label missing image_url', nums[0]);
      }
      break;
    }
    default:
      break;
  }
}

/**
 * Validate a PTP paper end-to-end (source JSON + mapped primitives + Cambridge lock).
 * Papers that fail MUST NOT be imported into the DB.
 */
export function finalizePtpPaper(
  paper: PtpPaper,
  opts: {
    strict?: boolean;
    expectQuestionCount?: number;
    /** Enforce Cambridge CBT format (default true). */
    cambridge?: boolean;
  } = {},
): FinalizeResult {
  const strict = opts.strict !== false;
  const isListening = paper.module === 'listening';
  const cambridge = opts.cambridge !== false && !isListening;
  const expectCount = opts.expectQuestionCount ?? 40;
  const issues: FinalizeIssue[] = [];

  if (paper.module !== 'reading' && paper.module !== 'listening') {
    push(issues, 'error', 'bad_module', `module must be reading or listening, got ${paper.module}`);
  }
  if (!paper.id) push(issues, 'error', 'missing_id', 'paper.id is required');
  if (!paper.title) push(issues, 'error', 'missing_title', 'paper.title is required');

  const parts = [...(paper.parts ?? [])].sort((a, b) => a.part - b.part);
  if (isListening) {
    if (parts.length !== 4) {
      push(issues, 'error', 'missing_parts', `Expected 4 listening parts, got ${parts.length}`);
    }
    for (const part of parts) {
      if (!part.audio_url?.trim()) {
        push(issues, 'error', 'missing_audio', `Part ${part.part} is missing audio_url`);
      }
      if (!part.title?.trim()) {
        push(issues, 'warn', 'missing_passage_title', `Part ${part.part} has no title`);
      }
    }
  } else {
    if (parts.length < 3) {
      push(issues, 'error', 'missing_parts', `Expected 3 passages, got ${parts.length}`);
    }
    for (const part of parts) {
      const text = String(part.passage_md ?? '').trim();
      if (text.length < 200) {
        push(
          issues,
          'error',
          'empty_passage',
          `Passage ${part.part} text too short (${text.length} chars)`,
        );
      }
      if (!part.title?.trim()) {
        push(issues, 'warn', 'missing_passage_title', `Passage ${part.part} has no title`);
      }
    }
  }

  const questions = dedupePtpQuestions(paper.questions ?? []);
  if ((paper.questions?.length ?? 0) > questions.length) {
    push(
      issues,
      'warn',
      'deduped_questions',
      `Removed ${(paper.questions?.length ?? 0) - questions.length} duplicate stub question(s)`,
    );
  }
  const byNum = new Map<number, (typeof questions)[0]>();
  for (const q of questions) {
    if (!q.number || q.number < 1) {
      push(issues, 'error', 'bad_number', `Invalid question number ${q.number}`);
      continue;
    }
    if (byNum.has(q.number)) {
      push(issues, 'error', 'duplicate_number', `Duplicate question ${q.number}`, q.number);
    }
    byNum.set(q.number, q);

    const accepted = (q.accepted ?? []).map((a) => String(a).trim()).filter(Boolean);
    if (!accepted.length || accepted.every((a) => a === '?' || a === '')) {
      push(issues, 'error', 'missing_answer', `Q${q.number} has no accepted answer`, q.number);
    }
    if (!q.instruction?.trim()) {
      push(issues, 'warn', 'missing_instruction', `Q${q.number} has no instruction`, q.number);
    }
    if (!q.question_type_code) {
      push(issues, 'error', 'missing_type', `Q${q.number} missing question_type_code`, q.number);
    }
  }

  for (let n = 1; n <= expectCount; n += 1) {
    if (!byNum.has(n)) {
      push(issues, 'error', 'missing_question', `Missing question ${n}`, n);
    }
  }
  if (byNum.size !== expectCount) {
    push(
      issues,
      'error',
      'question_count',
      `Expected ${expectCount} questions, got ${byNum.size}`,
    );
  }

  let mapped: ReturnType<typeof mapPtpPaper>;
  try {
    mapped = mapPtpPaper(paper);
  } catch (err) {
    push(
      issues,
      'error',
      'map_failed',
      err instanceof Error ? err.message : String(err),
    );
    if (strict) {
      const errors = issues.filter((i) => i.level === 'error');
      throw new Error(
        `finalizePtpPaper failed (${errors.length} errors):\n` +
          errors.map((e) => `- [${e.code}] ${e.message}`).join('\n'),
      );
    }
    mapped = {
      sourceKey: paper.id,
      title: paper.title,
      skill: isListening ? 'listening' : 'reading',
      sections: [],
      questions: [],
    };
    return { paper, mapped, issues };
  }

  const slotSet = new Set<number>();
  for (const mq of mapped.questions) {
    for (const n of mq.numbers?.length ? mq.numbers : [mq.number]) {
      slotSet.add(n);
    }
    validateMappedPayload(mq, issues);
  }
  for (let n = 1; n <= expectCount; n += 1) {
    if (!slotSet.has(n)) {
      push(issues, 'error', 'missing_mapped_slot', `Mapped paper missing answer slot ${n}`, n);
    }
  }

  if (cambridge) {
    validateCambridgeFormat(paper, mapped, issues, { expectQuestionCount: expectCount });
  }

  if (isListening) {
    for (const mq of mapped.questions) {
      const nums = mq.numbers?.length ? mq.numbers : [mq.number];
      for (const n of nums) {
        const expectPart = n <= 10 ? 1 : n <= 20 ? 2 : n <= 30 ? 3 : 4;
        if (mq.part !== expectPart) {
          push(
            issues,
            'error',
            'listening_part_range',
            `Q${n} must be in Part ${expectPart} (got part ${mq.part})`,
            n,
          );
        }
      }
    }
  }

  const errors = issues.filter((i) => i.level === 'error');
  if (strict && errors.length) {
    throw new Error(
      `finalizePtpPaper failed for ${paper.id} (${errors.length} errors):\n` +
        errors.map((e) => `- [${e.code}] Q${e.question ?? '—'} ${e.message}`).join('\n'),
    );
  }

  return { paper, mapped, issues };
}
