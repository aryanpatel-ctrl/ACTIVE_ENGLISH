import { gradeQuestion } from '@ielts/shared';

function optionLabel(payload, optionId) {
  if (!optionId) return '';
  const opt = payload?.options?.find((o) => String(o.id) === String(optionId));
  if (!opt) return String(optionId);
  return opt.label || opt.text || opt.value || String(optionId);
}

function categoryLabel(payload, categoryId) {
  if (!categoryId) return '';
  const cat = payload?.categories?.find((c) => String(c.id) === String(categoryId));
  if (!cat) return String(categoryId);
  return cat.label || cat.text || String(categoryId);
}

function bankItemLabel(payload, itemId) {
  if (!itemId) return '';
  const item = payload?.bank?.find((b) => String(b.id) === String(itemId));
  if (!item) return String(itemId);
  return item.label || item.text || String(itemId);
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
    const answers = blank?.correct_answers || [];
    return answers[0] || '';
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

/**
 * Build Engnovate-style result rows from palette slots + answers.
 * Requires payloads with answer keys (post-submit).
 */
export function buildResultRows(paletteSlots, answers) {
  const gradeCache = new Map();

  return paletteSlots.map((slot) => {
    const answer = answers?.[slot.questionId] ?? null;
    const payload = slot.payload;
    let correct = false;

    if (payload) {
      let grade = gradeCache.get(slot.questionId);
      if (!grade) {
        try {
          grade = gradeQuestion(payload, answer);
        } catch {
          grade = { slotResults: [] };
        }
        gradeCache.set(slot.questionId, grade);
      }
      const slotResult = grade.slotResults?.find(
        (row) => String(row.slotId) === String(slot.id),
      );
      if (slotResult) correct = Boolean(slotResult.correct);
      else if (payload.primitive === 'checkbox_multi') {
        correct = Boolean(grade.isCorrect);
      }
    }

    return {
      number: slot.number,
      questionId: slot.questionId,
      slotId: slot.id,
      partNumber: slot.partNumber,
      yourAnswer: formatYourAnswer(answer, slot.id, payload),
      correctAnswer: formatCorrectAnswer(payload, slot.id),
      correct,
      answered: Boolean(formatYourAnswer(answer, slot.id, payload)),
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
