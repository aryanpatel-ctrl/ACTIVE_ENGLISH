'use client';

import { optionDisplay } from './primitiveUtils';

/** Engnovate option row: letter circle + radio/checkbox + label text. */
export default function OptionRow({
  option,
  index = 0,
  inputId,
  type = 'radio',
  name,
  checked,
  disabled = false,
  onChange,
}) {
  const { code, text } = optionDisplay(option, index);
  return (
    <div className="ielts-reading-option">
      {code && (
        <label className="ielts-reading-option-letter" htmlFor={inputId}>
          {code}
        </label>
      )}
      <input
        id={inputId}
        type={type}
        name={name}
        value={option.id}
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      {text ? <span>{text}</span> : null}
    </div>
  );
}
