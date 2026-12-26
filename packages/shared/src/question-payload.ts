import { z } from 'zod';
import { QuestionPrimitive } from './question-primitives';

const radioSelectPayloadSchema = z.object({
  primitive: z.literal(QuestionPrimitive.RADIO_SELECT),
  prompt: z.string().min(1),
  options: z.array(z.object({ id: z.string(), label: z.string() })).min(2),
  correct_answer: z.string().min(1),
  instructions: z.string().optional(),
  image_url: z.string().optional(),
  image_urls: z.array(z.string()).optional(),
});

const checkboxMultiPayloadSchema = z.object({
  primitive: z.literal(QuestionPrimitive.CHECKBOX_MULTI),
  prompt: z.string().min(1),
  options: z.array(z.object({ id: z.string(), label: z.string() })).min(2),
  correct_answers: z.array(z.string()).min(1),
  required_selections: z.number().int().positive(),
  /** Answer-sheet slot ids (e.g. 18–22) when one checkbox covers a range. */
  answer_slots: z.array(z.string()).min(1).optional(),
  instructions: z.string().optional(),
  image_url: z.string().optional(),
  image_urls: z.array(z.string()).optional(),
});

const textBlankPayloadSchema = z.object({
  primitive: z.literal(QuestionPrimitive.TEXT_BLANK),
  /**
   * Empty when the blanks live in `table` cells or on a labelled figure — a
   * table completion has no sentence to carry them. Requiring a non-empty
   * prompt made 21 of those unparseable, and an unparseable payload is skipped
   * outright by the grader, so the marks silently vanished from the total.
   */
  prompt: z.string(),
  blanks: z
    .array(
      z.object({
        id: z.string(),
        correct_answers: z.array(z.string().min(1)).min(1),
        /**
         * Blanks sharing a label are an "IN ANY ORDER" set: each distinct
         * correct answer earns one mark whichever of them it is typed in.
         */
        order_group: z.string().min(1).optional(),
      }),
    )
    .min(1),
  word_limit: z.number().int().positive().optional(),
  layout: z.enum(['plain', 'table', 'flowchart', 'notes', 'summary']).optional(),
  /** Optional heading above notes/summary (Cambridge style). */
  title: z.string().optional(),
  /** Optional table body for layout=table; cells may contain (N) blank markers. */
  table: z
    .object({
      headers: z.array(z.string()).default([]),
      rows: z.array(z.array(z.string())).min(1),
    })
    .optional(),
  /**
   * "Label the diagram below" artwork. Cambridge prints the question numbers on
   * the figure itself, so a task can carry one (or two, where a diagram pairs
   * with a context figure) and place its blanks beneath.
   */
  image_urls: z.array(z.string()).optional(),
  instructions: z.string().optional(),
  options: z.array(z.object({ id: z.string(), label: z.string() })).optional(),
});

const dragDropBankPayloadSchema = z.object({
  primitive: z.literal(QuestionPrimitive.DRAG_DROP_BANK),
  prompt: z.string().min(1),
  bank: z.array(z.object({ id: z.string(), label: z.string() })).min(2),
  blanks: z
    .array(
      z.object({
        id: z.string(),
        correct_answer: z.string().min(1),
      }),
    )
    .min(1),
  title: z.string().optional(),
  instructions: z.string().optional(),
  image_url: z.string().optional(),
  image_urls: z.array(z.string()).optional(),
  /** CMS summary completion — native SO DnD, keeps HTML templates with {{qN}}. */
  layout: z.enum(['cms_summary']).optional(),
  templates: z.array(z.string()).optional(),
  sub_instruction: z.string().optional(),
});

const classificationGridPayloadSchema = z.object({
  primitive: z.literal(QuestionPrimitive.CLASSIFICATION_GRID),
  prompt: z.string().min(1),
  categories: z.array(z.object({ id: z.string(), label: z.string() })).min(2),
  items: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        correct_category_id: z.string().min(1),
      }),
    )
    .min(1),
  instructions: z.string().optional(),
  image_url: z.string().optional(),
  image_urls: z.array(z.string()).optional(),
  image_alt: z.string().optional(),
});

const diagramLabelPayloadSchema = z.object({
  primitive: z.literal(QuestionPrimitive.DIAGRAM_LABEL),
  image_url: z.string().url(),
  instructions: z.string().optional(),
  blanks: z
    .array(
      z.object({
        id: z.string(),
        position: z.object({
          x_pct: z.number().min(0).max(100),
          y_pct: z.number().min(0).max(100),
        }),
        correct_answers: z.array(z.string().min(1)).min(1),
      }),
    )
    .min(1),
});

export const questionPayloadSchema = z.discriminatedUnion('primitive', [
  radioSelectPayloadSchema,
  checkboxMultiPayloadSchema,
  textBlankPayloadSchema,
  dragDropBankPayloadSchema,
  classificationGridPayloadSchema,
  diagramLabelPayloadSchema,
]);

export type QuestionPayload = z.infer<typeof questionPayloadSchema>;

/** Where a text_blank may anchor its blanks: the sentence, a table, or a figure. */
function textBlankHasSomewhereToRender(p: Record<string, unknown>): boolean {
  if (typeof p.prompt === 'string' && p.prompt.trim()) return true;
  const table = p.table as { rows?: unknown } | undefined;
  if (Array.isArray(table?.rows) && table.rows.length) return true;
  return Array.isArray(p.image_urls) && p.image_urls.length > 0;
}

export const studentAnswerSchema = z.discriminatedUnion('primitive', [
  z.object({
    primitive: z.literal(QuestionPrimitive.RADIO_SELECT),
    selected_option_id: z.string().nullable(),
  }),
  z.object({
    primitive: z.literal(QuestionPrimitive.CHECKBOX_MULTI),
    selected_option_ids: z.array(z.string()),
  }),
  z.object({
    primitive: z.literal(QuestionPrimitive.TEXT_BLANK),
    blanks: z.record(z.string(), z.string()),
  }),
  z.object({
    primitive: z.literal(QuestionPrimitive.DRAG_DROP_BANK),
    blanks: z.record(z.string(), z.string().nullable()),
  }),
  z.object({
    primitive: z.literal(QuestionPrimitive.CLASSIFICATION_GRID),
    assignments: z.record(z.string(), z.string().nullable()),
  }),
  z.object({
    primitive: z.literal(QuestionPrimitive.DIAGRAM_LABEL),
    blanks: z.record(z.string(), z.string()),
  }),
]);

export type StudentAnswer = z.infer<typeof studentAnswerSchema>;

/**
 * Every correct answer must name something the candidate can actually pick.
 *
 * The reading importers capped option lists with hardcoded letter ranges —
 * `[A-I]` for word banks, `[A-G]` for multi-selects, `[A-D]` for single
 * choices — so any paper whose list ran past the cap lost its tail silently.
 * Twelve drag-drop banks stopped at I while their keys pointed at J-O, which
 * made those questions impossible rather than merely wrong. Nothing downstream
 * noticed, because a missing option looks exactly like an unanswered question.
 */
const answerableQuestionPayloadSchema = questionPayloadSchema.superRefine(
  (payload, ctx) => {
    const choosable = new Set<string>();
    const collect = (list: unknown) => {
      if (!Array.isArray(list)) return;
      for (const entry of list) {
        const id = (entry as { id?: unknown })?.id;
        if (typeof id === 'string' && id) choosable.add(id);
      }
    };
    const bag = payload as Record<string, unknown>;

    if (
      bag.primitive === QuestionPrimitive.TEXT_BLANK &&
      !textBlankHasSomewhereToRender(bag)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'a typed-answer question needs a prompt, a table, or a figure to place its blanks in',
      });
    }

    collect(bag.options);
    collect(bag.bank);
    collect(bag.categories);
    if (!choosable.size) return;

    const missing = new Set<string>();
    const check = (value: unknown) => {
      const id = typeof value === 'string' ? value.trim() : '';
      if (id && !choosable.has(id)) missing.add(id);
    };

    check(bag.correct_answer);
    if (Array.isArray(bag.correct_answers)) bag.correct_answers.forEach(check);
    if (Array.isArray(bag.blanks)) {
      for (const blank of bag.blanks) check((blank as { correct_answer?: unknown })?.correct_answer);
    }
    if (Array.isArray(bag.items)) {
      for (const item of bag.items) {
        check((item as { correct_category_id?: unknown })?.correct_category_id);
      }
    }

    if (missing.size) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `correct answer ${[...missing].sort().join(', ')} is not among the options a candidate can choose`,
      });
    }
  },
);

export function parseQuestionPayload(input: unknown): QuestionPayload {
  return answerableQuestionPayloadSchema.parse(input);
}

export function safeParseQuestionPayload(input: unknown) {
  return answerableQuestionPayloadSchema.safeParse(input);
}
