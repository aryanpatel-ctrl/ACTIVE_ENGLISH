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

      <div className={`prim-checkbox-stem${multi ? ' prim-checkbox-stem-multi' : ''}`}>
        <span className="prim-checkbox-numbers">
          {slots.map((s) => (
            <QuestionNumber key={s} id={s} />
          ))}
        </span>
        <div className="prim-checkbox-body">
          <p className="prim-checkbox-prompt">{payload.prompt}</p>
          <p className="prim-hint">
            Choose {required} answer{required === 1 ? '' : 's'}
            {selected.length ? ` (${selected.length}/${required})` : ''}.
          </p>
        </div>
      </div>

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
