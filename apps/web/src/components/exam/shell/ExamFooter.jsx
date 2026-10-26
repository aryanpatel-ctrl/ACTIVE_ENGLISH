'use client';

/**
 * Student exam footer — same layout as IELTS_SO ExamFooter:
 * part boxes, (start–end) when inactive, question numbers on the current part,
 * green completed marks, red Submit.
 */
export default function ExamFooter({
  parts = [],
  paletteSlots = [],
  activePartIndex = 0,
  activeSlotId = null,
  answers = {},
  slotAnswered,
  onPartChange,
  onGoToSlot,
  onSubmit,
  submitted = false,
  submitting = false,
  readOnly = false,
  onRetake = null,
  retaking = false,
  onViewResults = null,
  // A mock is sat until the clock runs out: no Submit button (nothing takes its place), the paper is handed in automatically.
  manualSubmit = true,
}) {
  return (
    <div
      className="ielts-reading-bottom-panel"
      style={{
        display: 'flex',
        alignItems: 'center',
        padding: '10px 20px',
        backgroundColor: '#f9f9f9',
        borderTop: '1px solid #e0e0e0',
        flexShrink: 0,
        gap: '20px',
      }}
    >
      <div className="ielts-reading-question-palette">
        {parts.map((part, idx) => {
          const isCurrent = idx === activePartIndex;
          const nums = paletteSlots.filter((s) => s.partNumber === part.partNumber);
          const answeredIn = nums.filter((slot) =>
            slotAnswered(answers[slot.questionId], slot.id, slot.payload),
          ).length;
          const isAllCompleted = nums.length > 0 && answeredIn === nums.length;
          // The question outlined in the current part: the one last gone to, else the first.
          const outlined = isCurrent
            ? (nums.find((slot) => slot.id === activeSlotId) ?? nums[0])
            : null;

          return (
            <div
              key={part.section.id || part.partNumber}
              className={`ielts-reading-palette-section${isCurrent ? ' current' : ''}${isAllCompleted ? ' all-answered' : ''}`}
              data-part-number={part.partNumber}
              role="group"
              aria-label={`Part ${part.partNumber}${isAllCompleted ? ', all answered' : ''}`}
              aria-current={isCurrent ? 'true' : undefined}
              onClick={() => {
                if (!isCurrent) onPartChange(idx);
              }}
            >
              {/* The progress line: whole and green when every question of a finished part is answered. On the
                  current part it is one segment per question, drawn directly above that question's number
                  (see below), so a segment can never look like it belongs to another number. */}
              {!isCurrent && isAllCompleted ? (
                <div className="ielts-reading-palette-progress whole" aria-hidden="true">
                  <span className="done" />
                </div>
              ) : null}
              <div className="ielts-reading-palette-section-row">
                <span
                  className="ielts-reading-palette-section-part"
                  role={isCurrent ? undefined : 'button'}
                  tabIndex={isCurrent ? undefined : 0}
                  onKeyDown={(e) => {
                    if (isCurrent || (e.key !== 'Enter' && e.key !== ' ')) return;
                    e.preventDefault();
                    e.stopPropagation();
                    onPartChange(idx);
                  }}
                >
                  {isAllCompleted && !isCurrent ? (
                    <span className="ielts-reading-palette-tick" aria-hidden="true">
                      ✓
                    </span>
                  ) : null}
                  Part {part.partNumber}
                </span>
                {!isCurrent && !isAllCompleted ? (
                  <span className="ielts-reading-palette-section-question-count">
                    {nums.length > 0 ? `${answeredIn} of ${nums.length}` : ''}
                  </span>
                ) : null}

                {isCurrent ? (
                  <div className="ielts-reading-palette-items">
                    <div className="ielts-reading-palette-progress" aria-hidden="true">
                      {nums.map((slot) => (
                        <span
                          key={`${slot.questionId}-${slot.id}`}
                          className={
                            slotAnswered(answers[slot.questionId], slot.id, slot.payload)
                              ? 'done'
                              : undefined
                          }
                        />
                      ))}
                    </div>
                    <div className="ielts-reading-palette-items-row">
                {nums.map((slot) => {
                  const isCompleted = slotAnswered(
                    answers[slot.questionId],
                    slot.id,
                    slot.payload,
                  );
                  const isOutlined = outlined?.id === slot.id;
                  return (
                    <div
                      key={`${slot.questionId}-${slot.id}`}
                      className="ielts-reading-palette-item"
                    >
                      <a
                        role="button"
                        tabIndex={0}
                        aria-label={`Question ${slot.number}, ${isCompleted ? 'answered' : 'not answered'}`}
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter' && e.key !== ' ') return;
                          e.preventDefault();
                          e.stopPropagation();
                          onGoToSlot(slot);
                        }}
                        className={`${isCompleted ? 'completed' : ''}${isOutlined ? ' active' : ''}`.trim() || undefined}
                        aria-current={isOutlined ? 'true' : undefined}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onGoToSlot(slot);
                        }}
                      >
                        {slot.number}
                      </a>
                    </div>
                  );
                })}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      {submitted && onViewResults ? (
        <button
          type="button"
          id="ielts-test-view-results-button"
          onClick={onViewResults}
          style={{
            padding: '8px 20px',
            background: '#1d4ed8',
            color: '#fff',
            border: 'none',
            borderRadius: '4px',
            fontWeight: 'bold',
            fontSize: '15px',
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          View Results
        </button>
      ) : null}

      {!manualSubmit ? null : (
      <button
        type="button"
        id="ielts-reading-test-submit-button"
        disabled={submitted ? !onRetake || retaking : readOnly || submitting}
        onClick={submitted && onRetake ? onRetake : onSubmit}
        style={{
          padding: '8px 24px',
          background: submitted ? '#166534' : '#d60000',
          color: '#fff',
          border: 'none',
          borderRadius: '4px',
          fontWeight: 'bold',
          fontSize: '16px',
          cursor: submitted && !onRetake ? 'default' : 'pointer',
          flexShrink: 0,
        }}
      >
        {submitted
          ? retaking
            ? 'Starting…'
            : onRetake
              ? 'Retake'
              : 'Submitted'
          : submitting
            ? 'Submitting…'
            : 'Submit'}
      </button>
      )}
    </div>
  );
}
