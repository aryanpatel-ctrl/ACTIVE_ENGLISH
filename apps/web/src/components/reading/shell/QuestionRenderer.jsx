'use client';

import { QuestionPrimitive } from '@ielts/shared';
import RadioSelect from '../primitives/RadioSelect';
import CheckboxMulti from '../primitives/CheckboxMulti';
import TextBlank from '../primitives/TextBlank';
import DragDropBank from '../primitives/DragDropBank';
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

/**
 * Routes a Zod-validated payload to one of the six CBT primitives.
 */
export default function QuestionRenderer({
  payload,
  value,
  onChange,
  disabled = false,
  questionNumber,
  hideInstructions = false,
}) {
  if (!payload?.primitive) {
    return <p className="prim-error">Invalid question payload.</p>;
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
