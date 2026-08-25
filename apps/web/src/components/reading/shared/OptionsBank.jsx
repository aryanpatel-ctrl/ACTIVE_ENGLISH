'use client';

import { optionBody, optionLetter } from './primitiveUtils';

/** Static option bank cards (matching people / headings list). */
export default function OptionsBank({
  options,
  title = 'List of options',
  className = 'heading-dnd-panel dnd-panel matching-options-bank',
}) {
  if (!options?.length) return null;
  const show = options.some((o) => optionBody(o));
  if (!show) return null;

  return (
    <div className={className}>
      <div className="dnd-panel-instruction">{title}</div>
      <div className="dnd-cards-container matching-options-list">
        {options.map((opt) => {
          const letter = optionLetter(opt);
          const body = optionBody(opt);
          return (
            <div key={opt.id} className="dnd-card matching-option-card" style={{ cursor: 'default' }}>
              <span className="dnd-label">{letter}.</span>
              <span className="dnd-text">{body || letter}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
