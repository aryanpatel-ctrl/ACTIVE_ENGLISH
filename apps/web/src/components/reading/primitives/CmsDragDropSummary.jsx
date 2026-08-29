'use client';

import { useRef } from 'react';
import { QuestionPrimitive } from '@ielts/shared';
import DragAndDropSummary from '../questions/DragAndDropSummary';

/** Adapts CBT drag_drop_bank payload + answers onto SO's native summary DnD. */
export default function CmsDragDropSummary({
  payload,
  value,
  onChange,
  disabled = false,
  hideInstructions = false,
}) {
  const templates =
    Array.isArray(payload.templates) && payload.templates.length
      ? payload.templates
      : [payload.prompt];
  const options = (payload.bank || []).map((item) => ({
    id: item.id,
    text: item.label,
  }));
  const blanksRef = useRef(value?.blanks || {});
  blanksRef.current = { ...blanksRef.current, ...(value?.blanks || {}) };

  const answers = {};
  for (const [key, val] of Object.entries(blanksRef.current)) {
    if (val != null && String(val).trim()) answers[key] = String(val);
  }

  return (
    <DragAndDropSummary
      instruction={payload.instructions}
      subInstruction={payload.sub_instruction}
      templates={templates}
      options={options}
      answers={answers}
      disabled={disabled}
      hideInstructions={hideInstructions}
      groupId={`cms-${(payload.blanks || []).map((b) => b.id).join('-') || 'summary'}`}
      onAnswerChange={(number, nextValue) => {
        blanksRef.current = {
          ...blanksRef.current,
          [String(number)]: nextValue ? String(nextValue) : null,
        };
        onChange?.({
          primitive: QuestionPrimitive.DRAG_DROP_BANK,
          blanks: { ...blanksRef.current },
        });
      }}
    />
  );
}
