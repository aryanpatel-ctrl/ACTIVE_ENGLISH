'use client';

// Minutes left at which a screen reader is told the time. The ticking clock is
// never announced (a live region that changes every second is unusable).
const MILESTONES = [600, 300, 60];

const hidden = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
};

function words(seconds) {
  const minutes = Math.round(seconds / 60);
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} remaining`;
}

/**
 * Politely announces 10, 5 and 1 minute left. Renders nothing visible. The text is derived from the
 * time left, so it changes (and is spoken) only when a mark is crossed, never on a normal tick.
 */
export default function TimerAnnouncer({ secondsLeft, active = true }) {
  const mark =
    active && Number.isFinite(secondsLeft) && secondsLeft > 0
      ? [...MILESTONES].reverse().find((m) => secondsLeft <= m)
      : undefined;
  return (
    <div role="status" aria-live="polite" aria-atomic="true" style={hidden}>
      {mark ? words(mark) : ''}
    </div>
  );
}
