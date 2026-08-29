import { z } from 'zod';
import { QuestionPrimitive } from './question-primitives';

const radioSelectPayloadSchema = z.object({
  primitive: z.literal(QuestionPrimitive.RADIO_SELECT),
  prompt: z.string().min(1),
  options: z.array(z.object({ id: z.string(), label: z.string() })).min(2),
  correct_answer: z.string().min(1),
  instructions: z.string().optional(),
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
});

const textBlankPayloadSchema = z.object({
  primitive: z.literal(QuestionPrimitive.TEXT_BLANK),
  prompt: z.string().min(1),
  blanks: z
    .array(
      z.object({
        id: z.string(),
        correct_answers: z.array(z.string().min(1)).min(1),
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
  instructions: z.string().optional(),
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

export function parseQuestionPayload(input: unknown): QuestionPayload {
  return questionPayloadSchema.parse(input);
}

export function safeParseQuestionPayload(input: unknown) {
  return questionPayloadSchema.safeParse(input);
}
