import {
  gradeQuestion,
  textsMatch,
  normalizeAnswerText,
  idsMatch,
} from '@ielts/shared';

function optionLabel(payload, optionId) {
  if (!optionId) return '';
  const str = String(optionId).trim();
  if (str.includes('/') || str.includes(',')) {
    const parts = str.split(/\s*[/,]\s*/).map((p) => p.trim()).filter(Boolean);
    return parts.map((part) => optionLabel(payload, part)).join(' / ');
  }
  const opt = payload?.options?.find(
    (o) =>
      String(o.id) === str ||
      idsMatch(o.id, str) ||
      idsMatch(o.label, str),
  );
  const raw = opt?.id ?? str;
  const s = String(raw).trim();
  if (/^[a-zA-Z]$/.test(s)) return s.toUpperCase();
  return s;
}

function categoryLabel(payload, categoryId) {
  if (!categoryId) return '';
  const str = String(categoryId).trim();
  if (str.includes('/') || str.includes(',')) {
    const parts = str.split(/\s*[/,]\s*/).map((p) => p.trim()).filter(Boolean);
    return parts.map((part) => categoryLabel(payload, part)).join(' / ');
  }
  const cat = payload?.categories?.find(
    (c) =>
      String(c.id) === str ||
      idsMatch(c.id, str) ||
      idsMatch(c.label, str),
  );
  const raw = cat?.id ?? str;
  const s = String(raw).trim();
  if (/^[a-zA-Z]$/.test(s)) return s.toUpperCase();
  return s;
}

function bankItemLabel(payload, itemId) {
  if (!itemId) return '';
  const str = String(itemId).trim();
  if (str.includes('/') || str.includes(',')) {
    const parts = str.split(/\s*[/,]\s*/).map((p) => p.trim()).filter(Boolean);
    return parts.map((part) => bankItemLabel(payload, part)).join(' / ');
  }
  const item = payload?.bank?.find(
    (b) =>
      String(b.id) === str ||
      idsMatch(b.id, str) ||
      idsMatch(b.label, str),
  );
  const raw = item?.id ?? str;
  const s = String(raw).trim();
  if (/^[a-zA-Z]$/.test(s)) return s.toUpperCase();
  return s;
}

export function formatYourAnswer(answer, slotId, payload) {
  if (!answer || !payload) return '';
  const prim = payload.primitive;

  if (prim === 'radio_select') {
    return optionLabel(payload, answer.selected_option_id);
  }
  if (prim === 'checkbox_multi') {
    const ids = answer.selected_option_ids || [];
    return ids.map((id) => optionLabel(payload, id)).filter(Boolean).join(', ');
  }
  if (prim === 'text_blank' || prim === 'diagram_label') {
    return String(answer.blanks?.[slotId] ?? '').trim();
  }
  if (prim === 'drag_drop_bank') {
    return bankItemLabel(payload, answer.blanks?.[slotId]);
  }
  if (prim === 'classification_grid') {
    return categoryLabel(payload, answer.assignments?.[slotId]);
  }
  return '';
}

export function formatCorrectAnswer(payload, slotId) {
  if (!payload) return '';
  const prim = payload.primitive;

  if (prim === 'radio_select') {
    return optionLabel(payload, payload.correct_answer);
  }
  if (prim === 'checkbox_multi') {
    return (payload.correct_answers || [])
      .map((id) => optionLabel(payload, id))
      .filter(Boolean)
      .join(', ');
  }
  if (prim === 'text_blank' || prim === 'diagram_label') {
    const blank = payload.blanks?.find((b) => String(b.id) === String(slotId));
    const answers = (blank?.correct_answers || []).filter(Boolean);
    return answers.length ? answers.join(' / ') : '';
  }
  if (prim === 'drag_drop_bank') {
    const blank = payload.blanks?.find((b) => String(b.id) === String(slotId));
    return bankItemLabel(payload, blank?.correct_answer);
  }
  if (prim === 'classification_grid') {
    const item = payload.items?.find((i) => String(i.id) === String(slotId));
    return categoryLabel(payload, item?.correct_category_id);
  }
  return '';
}

function resolveSlotCorrect(grade, slot, payload, yourAnswer, correctAnswer) {
  const slotResult = grade.slotResults?.find(
    (row) => String(row.slotId) === String(slot.id),
  );
  if (slotResult) return Boolean(slotResult.correct);

  // radio_select: grader uses slotId "1", palette uses question number
  if (payload?.primitive === 'radio_select') {
    return Boolean(grade.isCorrect);
  }

  // single-slot questions: use the only slot result
  if (grade.slotResults?.length === 1) {
    return Boolean(grade.slotResults[0].correct);
  }

  if (payload?.primitive === 'checkbox_multi') {
    return Boolean(grade.isCorrect);
  }

  // Never show matching display text as incorrect (trust visual parity)
  if (yourAnswer && correctAnswer) {
    const accepted = String(correctAnswer)
      .split(/\s*\/\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (textsMatch(yourAnswer, accepted)) return true;
  }

  return false;
}

/**
 * Build Engnovate-style result rows from palette slots + answers.
 * Requires payloads with answer keys (post-submit).
 */
export function buildResultRows(paletteSlots, answers) {
  const gradeCache = new Map();

  return paletteSlots.map((slot) => {
    const answer = answers?.[slot.questionId] ?? null;
    const payload = slot.payload;
    const yourAnswer = formatYourAnswer(answer, slot.id, payload);
    const correctAnswer = formatCorrectAnswer(payload, slot.id);
    let correct = false;

    if (payload) {
      let grade = gradeCache.get(slot.questionId);
      if (!grade) {
        try {
          grade = gradeQuestion(payload, answer);
        } catch {
          grade = { slotResults: [], isCorrect: false };
        }
        gradeCache.set(slot.questionId, grade);
      }
      correct = resolveSlotCorrect(
        grade,
        slot,
        payload,
        yourAnswer,
        correctAnswer,
      );
    }

    return {
      number: slot.number,
      questionId: slot.questionId,
      slotId: slot.id,
      partNumber: slot.partNumber,
      yourAnswer,
      correctAnswer,
      correct,
      answered: Boolean(yourAnswer),
    };
  });
}

export function formatElapsed(startedAt, submittedAt) {
  if (!startedAt) return '00:00:00';
  const start = new Date(startedAt).getTime();
  const end = submittedAt ? new Date(submittedAt).getTime() : Date.now();
  const s = Math.max(0, Math.floor((end - start) / 1000));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export { normalizeAnswerText, textsMatch };
