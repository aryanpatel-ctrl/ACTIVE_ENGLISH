'use client';

import { QuestionPrimitive } from '@ielts/shared';
import Instructions from '../shared/Instructions';
import QuestionNumber from '../shared/QuestionNumber';
import OptionRow from '../shared/OptionRow';

/** checkbox_multi — MCQ more than one answer (e.g. Choose FIVE letters A–J) */
export default function CheckboxMulti({
  payload,
  value,
  onChange,
  disabled = false,
  questionNumber,
  hideInstructions = false,
}) {
  const selected = value?.selected_option_ids ?? [];
  const required = payload.required_selections;
  const atLimit = selected.length >= required;
  const slots = payload.answer_slots?.length
    ? payload.answer_slots.map(String)
    : [String(questionNumber)];
  const multi = slots.length > 1;
  const anchorKey = slots.join('-');

  const toggle = (id) => {
    const has = selected.includes(id);
    let next;
    if (has) next = selected.filter((x) => x !== id);
    else if (atLimit) return;
    else next = [...selected, id];
    onChange({
      primitive: QuestionPrimitive.CHECKBOX_MULTI,
      selected_option_ids: next,
    });
  };

  return (
    <div className="ielts-reading-question-item prim-checkbox">
      <Instructions text={payload.instructions} hidden={hideInstructions} />

      <span style={{ display: 'flex', alignItems: 'flex-start', marginBottom: '10px' }}>
        <span style={{ display: 'flex', flexDirection: 'column', marginRight: '8px' }}>
          {slots.map((s, idx) => (
            <strong key={idx} className="ielts-reading-question-number" id={`ielts-reading-question-number-${s}`} style={{ marginBottom: '2px' }}>
              {s}
            </strong>
          ))}
        </span>
        <span style={{ marginTop: '2px' }}>{payload.prompt}</span>
      </span>

      {payload.options.map((option, index) => {
        const isSelected = selected.includes(option.id);
        return (
          <OptionRow
            key={option.id}
            option={option}
            index={index}
            type="checkbox"
            inputId={`check-${anchorKey}-${option.id}`}
            checked={isSelected}
            disabled={disabled || (!isSelected && atLimit)}
            onChange={() => toggle(option.id)}
          />
        );
      })}
    </div>
  );
}
