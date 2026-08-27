'use client';

import { useMemo } from 'react';
import { buildResultRows, formatElapsed } from '@/lib/exam-results';

/** Same band colors as IELTS_PROJECT ArchiveResultsOverlay */
function bandColor(band) {
  if (band == null || Number.isNaN(Number(band))) return '#333';
  const value = Number(band);
  if (value >= 8) return 'darkgreen';
  if (value >= 7) return 'orangered';
  if (value >= 6) return 'darkorange';
  if (value >= 5) return 'mediumblue';
  return 'darkred';
}

function formatBand(band) {
  if (band == null || Number.isNaN(Number(band))) return null;
  const value = Number(band);
  return value % 1 === 0 ? String(value) : value.toFixed(1);
}

/**
 * Carbon copy of IELTS_PROJECT ArchiveResultsOverlay (without premium CTA banner).
 */
export default function ExamResultsOverlay({
  skill = 'reading',
  result,
  paletteSlots = [],
  answers = {},
  startedAt = null,
  submittedAt = null,
  onClose,
}) {
  const kind = skill === 'listening' ? 'listening' : 'reading';
  const prefix = `ielts-${kind}`;

  const rows = useMemo(
    () => buildResultRows(paletteSlots, answers),
    [paletteSlots, answers],
  );

  const total = result?.maxScore ?? rows.length;
  const correctCount = rows.filter((row) => row.correct).length;
  const raw =
    result?.rawScore != null
      ? Math.round(Number(result.rawScore))
      : correctCount;
  const band = result?.bandScore;
  const bandLabel = formatBand(band);
  const elapsed = formatElapsed(
    startedAt || result?.startedAt,
    submittedAt || result?.submittedAt,
  );

  return (
    <div
      className={`${prefix}-result-overlay completed archive-results-overlay`}
      role="dialog"
      aria-modal="true"
      aria-label="Test results"
    >
      <div className={`${prefix}-result-overlay-content`}>
        <div className={`${prefix}-result-info`}>
          <div
            className={`${prefix}-band-score`}
            style={{ color: bandColor(band), fontWeight: 700, fontSize: 22 }}
          >
            {bandLabel != null
              ? `Band Score: ${bandLabel}`
              : 'Score pending'}
          </div>
          <h3 style={{ margin: '8px 0' }}>
            {raw}/{total || '—'}
          </h3>
          <div className={`${prefix}-timer`}>
            <svg
              aria-hidden="true"
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="currentColor"
              style={{ verticalAlign: '-2px', marginRight: 4 }}
            >
              <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2Zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8Zm.75-12.5h-1.5v5.25l4.5 2.7.75-1.23-3.75-2.22Z" />
            </svg>
            <strong>{elapsed}</strong>
          </div>
        </div>

        <div className={`${prefix}-result-table-wrapper`}>
          <table className={`${prefix}-result-table`}>
            <thead>
              <tr>
                <th>#</th>
                <th>Your Answer</th>
                <th>Correct Answer</th>
              </tr>
            </thead>
            <tbody className={`${prefix}-result-table-body`}>
              {rows.map((row) => (
                <tr
                  key={`${row.questionId}-${row.slotId}`}
                  className={
                    row.correct
                      ? `correct-ielts-${kind}-answer`
                      : `incorrect-ielts-${kind}-answer`
                  }
                >
                  <td>{row.number}</td>
                  <td>{row.yourAnswer || '—'}</td>
                  <td>{row.correctAnswer || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button
          type="button"
          id={`${prefix}-result-close-button`}
          aria-label="Close results"
          onClick={onClose}
        >
          x
        </button>
      </div>
    </div>
  );
}
