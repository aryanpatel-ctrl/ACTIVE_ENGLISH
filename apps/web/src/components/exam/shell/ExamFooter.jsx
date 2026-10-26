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
  // A mock is sat until the clock runs out: no Submit button, the paper is handed in automatically.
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
      <div className="ielts-reading-question-palette" style={{ flex: 1, overflowX: 'auto' }}>
        {parts.map((part, idx) => {
          const isCurrent = idx === activePartIndex;
          const nums = paletteSlots.filter((s) => s.partNumber === part.partNumber);
          const isAllCompleted =
            nums.length > 0 &&
            nums.every((slot) => slotAnswered(answers[slot.questionId], slot.id, slot.payload));

          let borderColor = 'lightgray';
          if (isCurrent) borderColor = '#000';
          else if (isAllCompleted) borderColor = '#15803d';

          return (
            <div
              key={part.section.id || part.partNumber}
              className={`ielts-reading-palette-section${isCurrent ? ' current' : ''}`}
              data-part-number={part.partNumber}
              role="group"
              aria-label={`Part ${part.partNumber}${isAllCompleted ? ', all answered' : ''}`}
              aria-current={isCurrent ? 'true' : undefined}
              onClick={() => {
                if (!isCurrent) onPartChange(idx);
              }}
              style={{
                borderColor,
                borderWidth: '1px',
              }}
            >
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
                Part {part.partNumber}
                {isAllCompleted ? (
                  <span style={{ color: '#15803d', marginLeft: '6px', fontWeight: 'bold' }}>
                    ✓
                  </span>
                ) : null}
              </span>
              <span className="ielts-reading-palette-section-question-count">
                {nums.length > 0 ? `(${nums[0].number}-${nums[nums.length - 1].number})` : ''}
              </span>

              {nums.map((slot) => {
                const isCompleted = slotAnswered(
                  answers[slot.questionId],
                  slot.id,
                  slot.payload,
                );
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
                      className={isCompleted ? 'completed' : undefined}
                      style={
                        isCompleted
                          ? {
                              backgroundColor: '#15803d',
                              borderColor: '#166534',
                              color: '#fff',
                            }
                          : undefined
                      }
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

      {!manualSubmit ? (
        <span
          data-testid="auto-submit-note"
          style={{ fontSize: 13, color: '#555', flexShrink: 0, maxWidth: 220, textAlign: 'right' }}
        >
          Your answers are submitted automatically when the time ends.
        </span>
      ) : (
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
