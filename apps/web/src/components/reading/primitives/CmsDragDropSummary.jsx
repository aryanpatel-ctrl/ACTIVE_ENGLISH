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
  const isHeadings = payload.templates && payload.templates.length === 0 && payload.layout === 'cms_summary';
  const templates = isHeadings 
    ? [] 
    : (Array.isArray(payload.templates) && payload.templates.length
      ? payload.templates
      : [payload.prompt]);
  const options = (payload.bank || []).map((item) => ({
    id: item.id,
    text: item.label,
  }));
  const blanksRef = useRef(value?.blanks || {});
  // eslint-disable-next-line react-hooks/refs -- tracked for the exam-shell refactor
  blanksRef.current = { ...blanksRef.current, ...(value?.blanks || {}) };

  const answers = {};
  // eslint-disable-next-line react-hooks/refs -- tracked for the exam-shell refactor
  for (const [key, val] of Object.entries(blanksRef.current)) {
    if (val != null && String(val).trim()) answers[key] = String(val);
  }

  return (
    <DragAndDropSummary
      instruction={isHeadings ? null : payload.instructions}
      subInstruction={isHeadings ? null : payload.sub_instruction}
      templates={templates}
      options={options}
      answers={answers}
      disabled={disabled}
      hideInstructions={hideInstructions}
      panelInstruction={isHeadings ? 'Drag and drop the headings to the correct paragraphs in the passage.' : undefined}
      isInlinePanel={!isHeadings}
      dropPlaceholder={isHeadings ? 'Drop heading here' : undefined}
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
