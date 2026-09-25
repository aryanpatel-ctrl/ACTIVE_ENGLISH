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

      <div style={{ display: 'flex', alignItems: 'flex-start', marginBottom: '12px' }}>
        <QuestionNumber id={questionNumber} />
        <span style={{ marginTop: '2px', lineHeight: '1.6' }}>{payload.prompt}</span>
      </div>

      {(payload.image_urls ?? (payload.image_url ? [payload.image_url] : [])).map((url, i) => (
        <figure className="prim-question-figure" key={`fig-${url}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={`Figure ${i + 1} for question ${questionNumber ?? ''}`} />
        </figure>
      ))}

      {payload.options.map((option, index) => (
        <OptionRow
          key={`${option.id || 'opt'}-${index}`}
          option={option}
          index={index}
          type="radio"
          name={groupName}
          inputId={`${groupName}-${option.id}-${index}`}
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
