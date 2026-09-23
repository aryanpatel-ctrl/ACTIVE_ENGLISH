'use client';

import { QuestionPrimitive } from '@ielts/shared';
import Instructions from '../shared/Instructions';
import OptionsBank from '../shared/OptionsBank';
import QuestionNumber from '../shared/QuestionNumber';
import { optionLetter } from '../shared/primitiveUtils';

/** classification_grid — matching information / headings / features */
export default function ClassificationGrid({
  payload,
  value,
  onChange,
  disabled = false,
  hideInstructions = false,
}) {
  const assignments = value?.assignments ?? {};

  return (
    <div className="prim prim-classification">
      <Instructions
        text={payload.instructions || payload.prompt}
        hidden={hideInstructions}
      />

      <OptionsBank options={payload.categories} />

      <table className="ielts-reading-matching-table">
        <thead>
          <tr>
            <th aria-hidden="true" />
            {payload.categories.map((cat) => (
              <th key={cat.id}>{optionLetter(cat)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {payload.items.map((item) => {
            const label = String(item.label ?? '')
              .replace(new RegExp(`\\(\\s*${item.id}\\s*\\)\\s*$`), '')
              .trim();
            return (
              <tr
                key={item.id}
                className="ielts-reading-question-item"
                data-question-number={item.id}
              >
                <td className="ielts-reading-matching-question-cell">
                  <QuestionNumber id={item.id} /> {label}
                </td>
                {payload.categories.map((cat) => (
                  <td key={cat.id} className="ielts-reading-matching-option-cell">
                    <input
                      type="radio"
                      name={`grid-${item.id}`}
                      value={cat.id}
                      checked={assignments[item.id] === cat.id}
                      disabled={disabled}
                      aria-label={`Question ${item.id}, option ${optionLetter(cat)}`}
                      onChange={() =>
                        onChange({
                          primitive: QuestionPrimitive.CLASSIFICATION_GRID,
                          assignments: { ...assignments, [item.id]: cat.id },
                        })
                      }
                    />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
