type DateInput = string | number | Date | null | undefined;
export interface MockWindowInfo {
  status?: string | null;
  scheduledLaunchAt?: DateInput;
  availableUntil?: DateInput;
}
export type MockPhase = 'ended' | 'not_open' | 'open';
export interface AssignmentLike {
  status?: string | null;
  mockTest?: MockWindowInfo | null;
}
export interface PaperLike {
  title?: string | null;
  source?: string | null;
  sourceVolume?: number | null;
}

export function formatBand(value: unknown): string {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(1);
}

export function assignmentStatusLabel(status: string | null | undefined): string {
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

export function assignmentStatusTone(status: string | null | undefined): string {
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
export function getMockPhase(mockTest: MockWindowInfo | null | undefined, now: number = Date.now()): MockPhase {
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
export function mockBadge(assignment: AssignmentLike | null | undefined, now: number = Date.now()) {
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
export function getMockWindow(mockTest: MockWindowInfo | null | undefined, now: number = Date.now()) {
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

/**
 * Extract volume number and test number for Cambridge and other IELTS series
 * to enable descending chronological sorting (Cam 21 -> 20 -> 19 -> ... -> 1).
 */
export function parsePaperSortKey(title: string | null = '') {
  const t = (title || '').trim().toLowerCase();

  // 1. Cambridge IELTS {volume} ... Test {test}
  const camMatch =
    t.match(/cambridge\s*(?:ielts)?\s*(\d+).*?test\s*(\d+)/i) ||
    t.match(/cam\s*(\d+).*?test\s*(\d+)/i) ||
    t.match(/cambridge\s*(?:ielts)?\s*(\d+)/i);

  if (camMatch) {
    const volume = parseInt(camMatch[1], 10) || 0;
    const test = camMatch[2] ? parseInt(camMatch[2], 10) : 0;
    return {
      seriesPriority: 1,
      volume,
      test,
      title: t,
    };
  }

  // 2. IELTS Practice Plus {volume} ... Test {test}
  const plusMatch =
    t.match(/plus\s*(\d+).*?test\s*(\d+)/i) ||
    t.match(/plus\s*(\d+)/i);

  if (plusMatch) {
    const volume = parseInt(plusMatch[1], 10) || 0;
    const test = plusMatch[2] ? parseInt(plusMatch[2], 10) : 0;
    return {
      seriesPriority: 2,
      volume,
      test,
      title: t,
    };
  }

  // 3. Fallback: extract any numbers in title
  const numMatch = t.match(/(\d+)/);
  const num = numMatch ? parseInt(numMatch[1], 10) : 0;
  return {
    seriesPriority: 3,
    volume: num,
    test: 0,
    title: t,
  };
}

export function comparePapers(a: PaperLike | null | undefined, b: PaperLike | null | undefined): number {
  const keyA = parsePaperSortKey(a?.title || '');
  const keyB = parsePaperSortKey(b?.title || '');

  // 1. Series priority (Cambridge first, then Plus, then others)
  if (keyA.seriesPriority !== keyB.seriesPriority) {
    return keyA.seriesPriority - keyB.seriesPriority;
  }

  // 2. Volume in DESCENDING order (e.g. Cambridge 21 before 20 before 19)
  if (keyA.volume !== keyB.volume) {
    return keyB.volume - keyA.volume;
  }

  // 3. Test number in ASCENDING order (Test 1 before Test 2 within same volume)
  if (keyA.test !== keyB.test) {
    return keyA.test - keyB.test;
  }

  // 4. Fallback alphabetical
  return (a?.title || '').localeCompare(b?.title || '');
}

export function sortPapers<T extends PaperLike>(papers: T[] = []): T[] {
  return [...papers].sort(comparePapers);
}

/**
 * Where a paper comes from, and which volume of it.
 *
 * Papers carry `source` and `sourceVolume` columns now, so prefer those. The
 * title parse below stays as a fallback for anything published before the
 * columns existed — it guesses from wording and defaults everything unknown to
 * "Cambridge", which would mislabel material from any other source.
 */
export function paperSource(paper: PaperLike | null | undefined): string {
  if (paper?.source) return paper.source;
  const label = extractSeries(paper?.title ?? '');
  return label.startsWith('Cam') ? 'Cambridge' : label;
}

export function paperVolume(paper: PaperLike | null | undefined): number | null {
  if (paper?.sourceVolume != null) return paper.sourceVolume;
  const match = String(paper?.title ?? '').match(/cambridge\s*(?:ielts)?\s*(\d+)/i);
  return match ? Number(match[1]) : null;
}

/** "Cambridge 15" for a chip, or just the source when it is not numbered. */
export function paperSeriesLabel(paper: PaperLike | null | undefined): string {
  const source = paperSource(paper);
  const volume = paperVolume(paper);
  return volume == null ? source : `${source} ${volume}`;
}

export function extractSeries(title: string | null = ''): string {
  if (!title) return 'Practice Paper';
  if (title.toLowerCase().includes('plus 3')) return 'Plus 3';
  if (title.toLowerCase().includes('plus 2')) return 'Plus 2';
  if (title.toLowerCase().includes('plus 1')) return 'Plus 1';
  if (title.toLowerCase().includes('cambridge')) {
    const match = title.match(/cambridge\s*(?:ielts)?\s*(\d+)/i);
    return match ? `Cam ${match[1]}` : 'Cambridge';
  }
  return 'Cambridge';
}

export function sortSeriesList(seriesArray: string[] = []): string[] {
  return [...seriesArray].sort((a, b) => {
    const numA = parseInt(a.match(/\d+/)?.[0] || '0', 10);
    const numB = parseInt(b.match(/\d+/)?.[0] || '0', 10);
    const isCamA = a.toLowerCase().includes('cam');
    const isCamB = b.toLowerCase().includes('cam');

    if (isCamA && isCamB) {
      return numB - numA; // Cam 21 before Cam 20
    }
    if (isCamA) return -1;
    if (isCamB) return 1;
    return numB - numA;
  });
}
