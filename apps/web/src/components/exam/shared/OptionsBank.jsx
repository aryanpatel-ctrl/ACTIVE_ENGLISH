'use client';

import { optionBody, optionLetter } from './primitiveUtils';

/** Static option bank cards (matching people / features list). */
export default function OptionsBank({
  options,
  title = 'List of options',
  className = 'matching-options-bank',
}) {
  if (!options?.length) return null;
  const show = options.some((o) => optionBody(o));
  if (!show) return null;

  return (
    <div className={className}>
      <div className="dnd-panel-instruction" style={{ marginBottom: '8px', fontWeight: 600 }}>{title}</div>
      <div className="matching-options-list">
        {options.map((opt) => {
          const letter = optionLetter(opt);
          const body = optionBody(opt);
          return (
            <div key={opt.id} className="matching-option-card" style={{ cursor: 'default' }}>
              <span className="dnd-label" style={{ fontWeight: 'bold' }}>{letter}.</span>
              <span className="dnd-text">{body || letter}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
