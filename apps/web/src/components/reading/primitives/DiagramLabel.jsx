'use client';

import { QuestionPrimitive } from '@ielts/shared';
import BlankInput from '../shared/BlankInput';
import Instructions from '../shared/Instructions';

/** diagram_label — image + positioned typed blanks */
export default function DiagramLabel({
  payload,
  value,
  onChange,
  disabled = false,
  hideInstructions = false,
}) {
  const blanks = value?.blanks ?? {};

  return (
    <div className="prim prim-diagram">
      <Instructions text={payload.instructions} hidden={hideInstructions} />

      <div className="ielts-prim-diagram">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={payload.image_url} alt="Diagram for labelling" />
        {payload.blanks.map((blank) => (
          <BlankInput
            key={blank.id}
            as="label"
            className="ielts-prim-diagram-blank ielts-reading-question-item"
            blankId={blank.id}
            value={blanks[blank.id]}
            disabled={disabled}
            ariaLabel={`Diagram blank ${blank.id}`}
            style={{
              left: `${blank.position.x_pct}%`,
              top: `${blank.position.y_pct}%`,
            }}
            onChangeValue={(id, next) =>
              onChange({
                primitive: QuestionPrimitive.DIAGRAM_LABEL,
                blanks: { ...blanks, [id]: next },
              })
            }
          />
        ))}
      </div>
    </div>
  );
}
