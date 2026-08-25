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
    <div className="ielts-reading-option" style={{ display: 'flex', alignItems: 'center', marginBottom: '12px' }}>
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
        style={{ margin: '0 8px 0 0', width: '20px', height: '20px', cursor: 'pointer' }}
      />
      {text ? <span style={{ lineHeight: '20px' }}>{text}</span> : null}
    </div>
  );
}
