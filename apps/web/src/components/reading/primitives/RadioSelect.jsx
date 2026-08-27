'use client';

import { QuestionPrimitive } from '@ielts/shared';
import Instructions from '../shared/Instructions';
import QuestionNumber from '../shared/QuestionNumber';
import OptionRow from '../shared/OptionRow';

/** radio_select — MCQ one · TFNG · YNNG */
export default function RadioSelect({
  payload,
  value,
  onChange,
  disabled = false,
  questionNumber,
  hideInstructions = false,
}) {
  const selected = value?.selected_option_id ?? null;
  const groupName = `radio-${questionNumber ?? 'q'}`;

  return (
    <div className="ielts-reading-question-item prim-radio">
      <Instructions text={payload.instructions} hidden={hideInstructions} />

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '12px' }}>
        <QuestionNumber id={questionNumber} />
        <span style={{ lineHeight: '30px' }}>{payload.prompt}</span>
      </div>

      {payload.options.map((option, index) => (
        <OptionRow
          key={option.id}
          option={option}
          index={index}
          type="radio"
          name={groupName}
          inputId={`${groupName}-${option.id}`}
          checked={String(selected) === String(option.id)}
          disabled={disabled}
          onChange={() =>
            onChange({
              primitive: QuestionPrimitive.RADIO_SELECT,
              selected_option_id: String(option.id),
            })
          }
        />
      ))}
    </div>
  );
}
