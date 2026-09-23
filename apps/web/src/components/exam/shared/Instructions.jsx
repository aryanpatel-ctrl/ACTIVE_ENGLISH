'use client';

import {
  instructionParagraphs,
  isEmphasizedInstruction,
  isNbInstruction,
} from './primitiveUtils';

/**
 * Cambridge instruction block — shared by shell + primitives.
 * Emphasizes word-limit lines; italicizes NB notes.
 */
export default function Instructions({ text, hidden = false, className = 'prim-instructions' }) {
  if (hidden) return null;
  const lines = instructionParagraphs(text);
  if (!lines.length) return null;

  return (
    <div className={className}>
      {lines.map((line, i) => {
        if (isNbInstruction(line)) {
          return (
            <p key={`instr-${i}`}>
              <em>{line}</em>
            </p>
          );
        }
        if (isEmphasizedInstruction(line)) {
          return (
            <p key={`instr-${i}`}>
              <strong>{line}</strong>
            </p>
          );
        }
        return <p key={`instr-${i}`}>{line}</p>;
      })}
    </div>
  );
}
