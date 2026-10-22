import { QuestionPrimitive } from './question-primitives';
import type { QuestionPayload, StudentAnswer } from './question-payload';
import { idsMatch, normalizeAnswerText, textsMatch } from './answer-match';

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

function radioCorrect(
  payload: Extract<QuestionPayload, { primitive: typeof QuestionPrimitive.RADIO_SELECT }>,
  selectedId: unknown,
): boolean {
  const selected = String(selectedId ?? '').trim();
  const expected = String(payload.correct_answer ?? '').trim();
  if (!selected || !expected) return false;
  if (idsMatch(selected, expected)) return true;

  const selectedOpt = payload.options.find(
    (o) => idsMatch(o.id, selected) || idsMatch(o.label, selected),
  );
  const expectedOpt = payload.options.find(
    (o) => idsMatch(o.id, expected) || idsMatch(o.label, expected),
  );
  if (selectedOpt && expectedOpt && selectedOpt.id === expectedOpt.id) {
    return true;
  }
  if (selectedOpt && idsMatch(selectedOpt.id, expected)) return true;
  if (expectedOpt && idsMatch(expectedOpt.id, selected)) return true;
  return false;
}

/**
 * Blanks that share an `order_group` ("IN ANY ORDER") are matched as a set: the
 * student's answers are paired with the blanks so that as many blanks as
 * possible are satisfied, each answer used once. Returns the ids of the blanks
 * that got a matching answer. Groups are tiny (2-4), so a plain augmenting-path
 * search is plenty.
 */
function anyOrderMatches(
  blanks: ReadonlyArray<{ id: string; correct_answers: string[]; order_group?: string }>,
  given: Record<string, string> | undefined,
): Set<string> {
  const matched = new Set<string>();
  const groups = new Map<string, typeof blanks[number][]>();
  for (const blank of blanks) {
    if (!blank.order_group) continue;
    groups.set(blank.order_group, [...(groups.get(blank.order_group) ?? []), blank]);
  }
  for (const members of groups.values()) {
    // answers[i] may fill blank j when it matches that blank's accepted answers
    const answers = members.map((blank) => given?.[blank.id]);
    const fits = (answer: number, blank: number) => textsMatch(answers[answer], members[blank].correct_answers);
    const blankOwner: number[] = members.map(() => -1); // blank index -> answer index
    const place = (answer: number, seen: boolean[]): boolean => {
      for (let blank = 0; blank < members.length; blank += 1) {
        if (seen[blank] || !fits(answer, blank)) continue;
        seen[blank] = true;
        if (blankOwner[blank] === -1 || place(blankOwner[blank], seen)) {
          blankOwner[blank] = answer;
          return true;
        }
      }
      return false;
    };
    for (let answer = 0; answer < members.length; answer += 1) place(answer, members.map(() => false));
    // The tick belongs to the box the answer was typed in, so the results table stays truthful.
    blankOwner.forEach((answer) => {
      if (answer !== -1) matched.add(members[answer].id);
    });
  }
  return matched;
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
      const correct = radioCorrect(payload, answer.selected_option_id);
      return {
        marksPossible: 1,
        marksAwarded: correct ? 1 : 0,
        isCorrect: correct,
        // Palette slots use question number; UI falls back via isCorrect.
        slotResults: [{ slotId: '1', correct }],
      };
    }

    case QuestionPrimitive.CHECKBOX_MULTI: {
      if (answer.primitive !== QuestionPrimitive.CHECKBOX_MULTI) {
        return emptyResult(payload.required_selections || 1);
      }
      const possible =
        payload.answer_slots && payload.answer_slots.length > 0
          ? payload.answer_slots.length
          : Math.max(
              payload.required_selections || 1,
              payload.correct_answers.length,
              1,
            );

      // One mark per correct letter, as in the IELTS answer key (a "choose TWO"
      // question is worth two marks, not one all-or-nothing). The exam screen
      // stops a student picking more than `required_selections`, so only that
      // many picks are counted here too; and a letter picked twice, or listed
      // twice in the key, counts once.
      const allowed = payload.required_selections || possible;
      const picked: string[] = [];
      for (const raw of answer.selected_option_ids ?? []) {
        const id = normalizeAnswerText(raw);
        if (id && !picked.includes(id)) picked.push(id);
      }
      const key = new Set(payload.correct_answers.map((c) => normalizeAnswerText(c)));
      const hits = picked.slice(0, allowed).filter((id) => key.has(id)).length;
      // When the question has fewer marks than correct letters ("choose TWO" worth ONE
      // mark) the mark needs every correct letter; a partial pick earns nothing.
      const marksAwarded =
        possible < key.size ? (hits >= key.size ? possible : 0) : Math.min(hits, possible);

      const slotIds = (
        payload.answer_slots?.length ? payload.answer_slots : payload.correct_answers
      ).map(String);
      return {
        marksPossible: possible,
        marksAwarded,
        isCorrect: marksAwarded === possible,
        // The first N slots are the ones earned, so the results table shows
        // "2 of 3" as two ticks and a cross instead of three crosses.
        slotResults: slotIds.map((slotId, index) => ({
          slotId,
          correct: index < marksAwarded,
        })),
      };
    }

    case QuestionPrimitive.TEXT_BLANK: {
      if (answer.primitive !== QuestionPrimitive.TEXT_BLANK) {
        return emptyResult(payload.blanks.length);
      }
      const inGroup = anyOrderMatches(payload.blanks, answer.blanks);
      const slotResults = payload.blanks.map((blank) => ({
        slotId: blank.id,
        correct: blank.order_group
          ? inGroup.has(blank.id)
          : textsMatch(answer.blanks?.[blank.id], blank.correct_answers),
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
      const slotResults = payload.blanks.map((blank) => {
        const selected = answer.blanks?.[blank.id];
        const expected = blank.correct_answer;
        let isCorrect = idsMatch(selected, expected);
        if (!isCorrect && payload.bank && selected && expected) {
          const optBySelected = payload.bank.find(
            (b) => idsMatch(b.id, selected) || idsMatch(b.label, selected),
          );
          const optByExpected = payload.bank.find(
            (b) => idsMatch(b.id, expected) || idsMatch(b.label, expected),
          );
          if (optBySelected && optByExpected && optBySelected.id === optByExpected.id) {
            isCorrect = true;
          } else if (optBySelected && idsMatch(optBySelected.id, expected)) {
            isCorrect = true;
          } else if (optByExpected && idsMatch(optByExpected.id, selected)) {
            isCorrect = true;
          }
        }
        return {
          slotId: blank.id,
          correct: isCorrect,
        };
      });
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
        correct: idsMatch(
          answer.assignments?.[item.id],
          item.correct_category_id,
        ),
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
      return payload.answer_slots && payload.answer_slots.length > 0
        ? payload.answer_slots.length
        : Math.max(
            payload.required_selections || 1,
            payload.correct_answers.length,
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
