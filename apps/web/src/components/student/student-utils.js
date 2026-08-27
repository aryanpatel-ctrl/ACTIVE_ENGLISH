export function formatBand(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(1);
}

export function assignmentStatusLabel(status) {
  switch (status) {
    case 'not_started':
      return 'Not started';
    case 'in_progress':
      return 'In progress';
    case 'completed':
      return 'Completed';
    default:
      return status || 'Unknown';
  }
}

export function assignmentStatusTone(status) {
  switch (status) {
    case 'completed':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'in_progress':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    default:
      return 'border-border bg-secondary text-muted-foreground';
  }
}

/**
 * Time-based phase of a mock: before the open time, inside the window, or ended.
 * Drives the badge students see so a finished mock never stays "In progress".
 */
export function getMockPhase(mockTest, now = Date.now()) {
  const status = mockTest?.status ?? '';
  const opensAt = mockTest?.scheduledLaunchAt
    ? new Date(mockTest.scheduledLaunchAt).getTime()
    : null;
  const closesAt = mockTest?.availableUntil
    ? new Date(mockTest.availableUntil).getTime()
    : null;

  if (status === 'cancelled') return 'ended';
  if (status === 'completed') return 'ended';
  if (closesAt != null && closesAt <= now) return 'ended';
  if (status === 'draft') return 'not_open';
  if (opensAt != null && opensAt > now) return 'not_open';
  if (status !== 'live' && status !== 'scheduled') return 'not_open';
  return 'open';
}

/**
 * Badge label + tone for an assignment row, combining the student's own
 * progress with the mock's time window.
 */
export function mockBadge(assignment, now = Date.now()) {
  const phase = getMockPhase(assignment?.mockTest, now);
  const status = assignment?.status ?? '';

  if (status === 'completed') {
    return {
      label: 'Completed',
      tone: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      phase,
    };
  }

  if (phase === 'ended') {
    return {
      label: assignment?.mockTest?.status === 'cancelled' ? 'Cancelled' : 'Ended',
      tone: 'border-rose-200 bg-rose-50 text-rose-700',
      phase,
    };
  }

  if (phase === 'not_open') {
    return {
      label: 'Not open yet',
      tone: 'border-border bg-secondary text-muted-foreground',
      phase,
    };
  }

  return {
    label: assignmentStatusLabel(status),
    tone: assignmentStatusTone(status),
    phase,
  };
}

/** Whether a student may start papers on this mock right now. */
export function getMockWindow(mockTest, now = Date.now()) {
  const status = mockTest?.status ?? '';
  const opensAt = mockTest?.scheduledLaunchAt
    ? new Date(mockTest.scheduledLaunchAt).getTime()
    : null;
  const closesAt = mockTest?.availableUntil
    ? new Date(mockTest.availableUntil).getTime()
    : null;

  // Time window first: a closed window ends the mock regardless of status.
  if (closesAt != null && closesAt <= now) {
    return {
      canStart: false,
      opensAt,
      closesAt,
      reason: `This mock ended on ${new Date(closesAt).toLocaleString()}. It is now closed.`,
    };
  }

  if (status === 'draft' || status === 'cancelled' || status === 'completed') {
    return {
      canStart: false,
      opensAt,
      closesAt,
      reason:
        status === 'completed'
          ? 'This mock is completed and closed for new attempts.'
          : status === 'cancelled'
            ? 'This mock was cancelled.'
            : 'This mock is not live yet. Wait for your admin to launch it.',
    };
  }

  if (opensAt != null && opensAt > now) {
    return {
      canStart: false,
      opensAt,
      closesAt,
      reason: `This mock opens at ${new Date(opensAt).toLocaleString()}. Starting early is not allowed.`,
    };
  }

  if (status !== 'live' && status !== 'scheduled') {
    return {
      canStart: false,
      opensAt,
      closesAt,
      reason: 'This mock is not available yet.',
    };
  }

  return { canStart: true, opensAt, closesAt, reason: null };
}
