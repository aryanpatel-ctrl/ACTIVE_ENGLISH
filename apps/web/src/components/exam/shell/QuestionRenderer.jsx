'use client';

import { memo, useCallback } from 'react';
import { QuestionPrimitive } from '@ielts/shared';
import RadioSelect from '../primitives/RadioSelect';
import CheckboxMulti from '../primitives/CheckboxMulti';
import TextBlank from '../primitives/TextBlank';
import DragDropBank from '../primitives/DragDropBank';
import CmsDragDropSummary from '../primitives/CmsDragDropSummary';
import ClassificationGrid from '../primitives/ClassificationGrid';
import DiagramLabel from '../primitives/DiagramLabel';

const PRIMITIVE_COMPONENTS = {
  [QuestionPrimitive.RADIO_SELECT]: RadioSelect,
  radio_select: RadioSelect,
  [QuestionPrimitive.CHECKBOX_MULTI]: CheckboxMulti,
  checkbox_multi: CheckboxMulti,
  [QuestionPrimitive.TEXT_BLANK]: TextBlank,
  text_blank: TextBlank,
  [QuestionPrimitive.DRAG_DROP_BANK]: DragDropBank,
  drag_drop_bank: DragDropBank,
  [QuestionPrimitive.CLASSIFICATION_GRID]: ClassificationGrid,
  classification_grid: ClassificationGrid,
  [QuestionPrimitive.DIAGRAM_LABEL]: DiagramLabel,
  diagram_label: DiagramLabel,
};

function isCmsSummary(payload) {
  const prim = String(payload?.primitive || '');
  if (prim !== QuestionPrimitive.DRAG_DROP_BANK && prim !== 'drag_drop_bank') {
    return false;
  }
  return (
    payload?.layout === 'cms_summary' ||
    (Array.isArray(payload?.templates) && payload.templates.length > 0)
  );
}

/**
 * Routes a Zod-validated payload to one of the six CBT primitives.
 * CMS Drag & Drop Summary uses SO's native HTML5 DnD; Cambridge list-completion stays on DragDropBank.
 */
function QuestionRenderer({
  payload,
  value,
  onChange: onChangeProp,
  questionId,
  onAnswer,
  disabled = false,
  questionNumber,
  hideInstructions = false,
}) {
  // Callers either pass `onChange(value)` or, to keep the block memoised, a stable
  // `onAnswer(questionId, value)` together with the `questionId`.
  const onChangeFromAnswer = useCallback((next) => onAnswer?.(questionId, next), [onAnswer, questionId]);
  const onChange = onChangeProp ?? onChangeFromAnswer;

  if (!payload?.primitive) {
    return <p className="prim-error">Invalid question payload.</p>;
  }

  if (isCmsSummary(payload)) {
    return (
      <CmsDragDropSummary
        payload={payload}
        value={value}
        onChange={onChange}
        disabled={disabled}
        hideInstructions={hideInstructions}
      />
    );
  }

  const Component = PRIMITIVE_COMPONENTS[String(payload.primitive)];
  if (!Component) {
    return <p className="prim-error">Unknown primitive: {payload.primitive}</p>;
  }

  return (
    <Component
      payload={payload}
      value={value}
      onChange={onChange}
      disabled={disabled}
      questionNumber={questionNumber}
      hideInstructions={hideInstructions}
    />
  );
}

export default memo(QuestionRenderer);
