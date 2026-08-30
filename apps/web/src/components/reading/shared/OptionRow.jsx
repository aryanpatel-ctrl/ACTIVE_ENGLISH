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
    <div className="ielts-reading-option" style={{ opacity: disabled && !checked ? 0.6 : 1 }}>
      {code && (
        <label className="ielts-reading-option-letter" htmlFor={inputId} style={{ cursor: disabled ? 'not-allowed' : 'pointer' }}>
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
        style={{ marginLeft: !code ? '5px' : undefined }}
      />
      {text ? <label htmlFor={inputId} style={{ cursor: disabled ? 'not-allowed' : 'pointer', marginLeft: '8px' }}>{text}</label> : null}
    </div>
  );
}
