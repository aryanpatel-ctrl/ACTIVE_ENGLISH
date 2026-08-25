export const QuestionPrimitive = {
  RADIO_SELECT: 'radio_select',
  CHECKBOX_MULTI: 'checkbox_multi',
  TEXT_BLANK: 'text_blank',
  DRAG_DROP_BANK: 'drag_drop_bank',
  CLASSIFICATION_GRID: 'classification_grid',
  DIAGRAM_LABEL: 'diagram_label',
} as const;

export type QuestionPrimitive =
  (typeof QuestionPrimitive)[keyof typeof QuestionPrimitive];

export const QUESTION_PRIMITIVES = Object.values(QuestionPrimitive);

/** Official IELTS Academic Reading type → UI primitive */
export const IELTS_TYPE_TO_PRIMITIVE = {
  'multiple_choice_one': QuestionPrimitive.RADIO_SELECT,
  'multiple_choice_multi': QuestionPrimitive.CHECKBOX_MULTI,
  'true_false_not_given': QuestionPrimitive.RADIO_SELECT,
  'yes_no_not_given': QuestionPrimitive.RADIO_SELECT,
  'matching_information': QuestionPrimitive.CLASSIFICATION_GRID,
  'matching_headings': QuestionPrimitive.CLASSIFICATION_GRID,
  'matching_features': QuestionPrimitive.CLASSIFICATION_GRID,
  'matching_sentence_endings': QuestionPrimitive.DRAG_DROP_BANK,
  'sentence_completion': QuestionPrimitive.TEXT_BLANK,
  'summary_completion_list': QuestionPrimitive.DRAG_DROP_BANK,
  'summary_completion_typed': QuestionPrimitive.TEXT_BLANK,
  'note_completion': QuestionPrimitive.TEXT_BLANK,
  'table_completion': QuestionPrimitive.TEXT_BLANK,
  'flowchart_completion': QuestionPrimitive.TEXT_BLANK,
  'diagram_label_completion': QuestionPrimitive.DIAGRAM_LABEL,
  'short_answer': QuestionPrimitive.TEXT_BLANK,
} as const;

export type OfficialIeltsQuestionType = keyof typeof IELTS_TYPE_TO_PRIMITIVE;
