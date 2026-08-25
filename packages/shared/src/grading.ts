import { QuestionPrimitive } from './question-primitives';
import type { QuestionPayload, StudentAnswer } from './question-payload';
import { sameStringSet, textsMatch } from './answer-match';

export type GradeQuestionResult = {
  marksPossible: number;
  marksAwarded: number;
  isCorrect: boolean;
  slotResults: Array<{ slotId: string; correct: boolean }>;
};

function emptyResult(marksPossible = 0): GradeQuestionResult {
  return {
    marksPossible,
    marksAwarded: 0,
    isCorrect: false,
    slotResults: [],
  };
}

/**
 * Grade one question payload against a student answer.
 * Awards 1 mark per answer-sheet slot / blank / item (IELTS style).
 */
export function gradeQuestion(
  payload: QuestionPayload,
  answer: StudentAnswer | null | undefined,
): GradeQuestionResult {
  if (!answer || answer.primitive !== payload.primitive) {
    const possible = marksPossibleForPayload(payload);
    return emptyResult(possible);
  }

  switch (payload.primitive) {
    case QuestionPrimitive.RADIO_SELECT: {
      if (answer.primitive !== QuestionPrimitive.RADIO_SELECT) {
        return emptyResult(1);
      }
      const correct = answer.selected_option_id === payload.correct_answer;
      return {
        marksPossible: 1,
        marksAwarded: correct ? 1 : 0,
        isCorrect: correct,
        slotResults: [{ slotId: '1', correct }],
      };
    }

    case QuestionPrimitive.CHECKBOX_MULTI: {
      if (answer.primitive !== QuestionPrimitive.CHECKBOX_MULTI) {
        return emptyResult(payload.required_selections || 1);
      }
      const possible = Math.max(
        payload.required_selections || 1,
        payload.correct_answers.length,
        payload.answer_slots?.length || 0,
        1,
      );
      const correct = sameStringSet(
        answer.selected_option_ids ?? [],
        payload.correct_answers,
      );
      return {
        marksPossible: possible,
        marksAwarded: correct ? possible : 0,
        isCorrect: correct,
        slotResults: (payload.answer_slots?.length
          ? payload.answer_slots
          : payload.correct_answers
        ).map((slotId) => ({ slotId, correct })),
      };
    }

    case QuestionPrimitive.TEXT_BLANK: {
      if (answer.primitive !== QuestionPrimitive.TEXT_BLANK) {
        return emptyResult(payload.blanks.length);
      }
      const slotResults = payload.blanks.map((blank) => ({
        slotId: blank.id,
        correct: textsMatch(answer.blanks?.[blank.id], blank.correct_answers),
      }));
      const marksAwarded = slotResults.filter((row) => row.correct).length;
      return {
        marksPossible: payload.blanks.length,
        marksAwarded,
        isCorrect: marksAwarded === payload.blanks.length,
        slotResults,
      };
    }

    case QuestionPrimitive.DRAG_DROP_BANK: {
      if (answer.primitive !== QuestionPrimitive.DRAG_DROP_BANK) {
        return emptyResult(payload.blanks.length);
      }
      const slotResults = payload.blanks.map((blank) => ({
        slotId: blank.id,
        correct: String(answer.blanks?.[blank.id] ?? '') === blank.correct_answer,
      }));
      const marksAwarded = slotResults.filter((row) => row.correct).length;
      return {
        marksPossible: payload.blanks.length,
        marksAwarded,
        isCorrect: marksAwarded === payload.blanks.length,
        slotResults,
      };
    }

    case QuestionPrimitive.CLASSIFICATION_GRID: {
      if (answer.primitive !== QuestionPrimitive.CLASSIFICATION_GRID) {
        return emptyResult(payload.items.length);
      }
      const slotResults = payload.items.map((item) => ({
        slotId: item.id,
        correct:
          String(answer.assignments?.[item.id] ?? '') === item.correct_category_id,
      }));
      const marksAwarded = slotResults.filter((row) => row.correct).length;
      return {
        marksPossible: payload.items.length,
        marksAwarded,
        isCorrect: marksAwarded === payload.items.length,
        slotResults,
      };
    }

    case QuestionPrimitive.DIAGRAM_LABEL: {
      if (answer.primitive !== QuestionPrimitive.DIAGRAM_LABEL) {
        return emptyResult(payload.blanks.length);
      }
      const slotResults = payload.blanks.map((blank) => ({
        slotId: blank.id,
        correct: textsMatch(answer.blanks?.[blank.id], blank.correct_answers),
      }));
      const marksAwarded = slotResults.filter((row) => row.correct).length;
      return {
        marksPossible: payload.blanks.length,
        marksAwarded,
        isCorrect: marksAwarded === payload.blanks.length,
        slotResults,
      };
    }

    default:
      return emptyResult(0);
  }
}

export function marksPossibleForPayload(payload: QuestionPayload): number {
  switch (payload.primitive) {
    case QuestionPrimitive.RADIO_SELECT:
      return 1;
    case QuestionPrimitive.CHECKBOX_MULTI:
      return Math.max(
        payload.required_selections || 1,
        payload.correct_answers.length,
        payload.answer_slots?.length || 0,
        1,
      );
    case QuestionPrimitive.TEXT_BLANK:
    case QuestionPrimitive.DRAG_DROP_BANK:
    case QuestionPrimitive.DIAGRAM_LABEL:
      return payload.blanks.length;
    case QuestionPrimitive.CLASSIFICATION_GRID:
      return payload.items.length;
    default:
      return 0;
  }
}
