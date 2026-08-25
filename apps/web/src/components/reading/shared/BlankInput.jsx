'use client';

import QuestionNumber from './QuestionNumber';

/** Inline typed blank: boxed number + text input (notes / sentence / diagram). */
export default function BlankInput({
  blankId,
  value,
  disabled = false,
  onChangeValue,
  ariaLabel,
  className = 'ielts-reading-question-item prim-inline-blank',
  as = 'span',
  style,
}) {
  const Tag = as;
  return (
    <Tag className={className} data-question-number={blankId} style={style}>
      <QuestionNumber id={blankId} />
      <input
        type="text"
        aria-label={ariaLabel || `Question ${blankId}`}
        value={value ?? ''}
        disabled={disabled}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => onChangeValue?.(blankId, e.target.value)}
      />
    </Tag>
  );
}
