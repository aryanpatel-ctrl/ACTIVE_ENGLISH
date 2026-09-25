import { describe, expect, it } from 'vitest';
import {
  formatBand,
  assignmentStatusLabel,
  getMockPhase,
  mockBadge,
  extractSeries,
  paperSeriesLabel,
  paperSource,
  paperVolume,
  sortPapers,
  sortSeriesList,
} from '@/components/student/student-utils';

/**
 * Pure logic behind what a student sees on their dashboard: the badge on a mock
 * and the order of practice papers. Worth pinning because the badge combines
 * the student's own progress with the mock's time window, and getting that
 * wrong tells someone an exam is open when it has closed.
 */

const HOUR = 3_600_000;
const now = Date.parse('2026-09-23T12:00:00Z');
const at = (offsetMs) => new Date(now + offsetMs).toISOString();

describe('formatBand', () => {
  it('always shows one decimal place', () => {
    expect(formatBand(7)).toBe('7.0');
    expect(formatBand(6.5)).toBe('6.5');
    expect(formatBand('8')).toBe('8.0');
  });

  it('shows a dash rather than NaN when there is no band yet', () => {
    // A writing attempt awaiting review has no band; it must not read "NaN".
    expect(formatBand(null)).toBe('—');
    expect(formatBand(undefined)).toBe('—');
    expect(formatBand('not a number')).toBe('—');
  });
});

describe('getMockPhase', () => {
  it('is open for a live mock inside its window', () => {
    expect(getMockPhase({ status: 'live', availableUntil: at(HOUR) }, now)).toBe('open');
  });

  it('is not open before the scheduled start', () => {
    expect(getMockPhase({ status: 'scheduled', scheduledLaunchAt: at(HOUR) }, now)).toBe('not_open');
  });

  it('is ended once the window closes, even while the status still says live', () => {
    // The status is often left as live after the window passes; the clock wins.
    expect(getMockPhase({ status: 'live', availableUntil: at(-HOUR) }, now)).toBe('ended');
  });

  it.each(['cancelled', 'completed'])('is ended when the mock is %s', (status) => {
    expect(getMockPhase({ status }, now)).toBe('ended');
  });

  it('treats a draft as not open', () => {
    expect(getMockPhase({ status: 'draft' }, now)).toBe('not_open');
  });
});

describe('mockBadge', () => {
  it('shows Completed once the student has finished, whatever the window says', () => {
    const badge = mockBadge(
      { status: 'completed', mockTest: { status: 'live', availableUntil: at(-HOUR) } },
      now,
    );
    expect(badge.label).toBe('Completed');
  });

  it('never leaves a finished mock reading In progress', () => {
    // The specific wrong outcome this guards against.
    const badge = mockBadge(
      { status: 'in_progress', mockTest: { status: 'live', availableUntil: at(-HOUR) } },
      now,
    );
    expect(badge.label).toBe('Ended');
    expect(badge.phase).toBe('ended');
  });

  it('distinguishes a cancelled mock from one that simply ended', () => {
    const badge = mockBadge(
      { status: 'not_started', mockTest: { status: 'cancelled' } },
      now,
    );
    expect(badge.label).toBe('Cancelled');
  });

  it('says Not open yet before the start time', () => {
    const badge = mockBadge(
      { status: 'not_started', mockTest: { status: 'scheduled', scheduledLaunchAt: at(HOUR) } },
      now,
    );
    expect(badge.label).toBe('Not open yet');
  });

  it('falls back to the student status while the mock is open', () => {
    const badge = mockBadge(
      { status: 'in_progress', mockTest: { status: 'live', availableUntil: at(HOUR) } },
      now,
    );
    expect(badge.label).toBe(assignmentStatusLabel('in_progress'));
  });
});

describe('practice paper ordering', () => {
  it('names the series from the title', () => {
    expect(extractSeries('Cambridge IELTS 19 Test 2')).toBe('Cam 19');
    expect(extractSeries('IELTS Practice Plus 2 Test 1')).toBe('Plus 2');
    expect(extractSeries('')).toBe('Practice Paper');
  });

  it('sorts newest Cambridge volume first', () => {
    const titles = sortPapers([
      { title: 'Cambridge IELTS 18 Test 1' },
      { title: 'Cambridge IELTS 21 Test 1' },
      { title: 'Cambridge IELTS 19 Test 1' },
    ]).map((p) => p.title);

    expect(titles[0]).toContain('21');
    expect(titles.at(-1)).toContain('18');
  });

  it('keeps tests within a volume in order', () => {
    const titles = sortPapers([
      { title: 'Cambridge IELTS 20 Test 3' },
      { title: 'Cambridge IELTS 20 Test 1' },
      { title: 'Cambridge IELTS 20 Test 2' },
    ]).map((p) => p.title);

    expect(titles).toEqual([
      'Cambridge IELTS 20 Test 1',
      'Cambridge IELTS 20 Test 2',
      'Cambridge IELTS 20 Test 3',
    ]);
  });

  it('does not lose papers whose titles do not match a known series', () => {
    const out = sortPapers([
      { title: 'Cambridge IELTS 20 Test 1' },
      { title: 'Some Custom Mock' },
    ]);
    expect(out).toHaveLength(2);
  });

  it('orders the series filter list', () => {
    const out = sortSeriesList(['Cam 18', 'Cam 21', 'Plus 1']);
    expect(out.indexOf('Cam 21')).toBeLessThan(out.indexOf('Cam 18'));
  });

  it('leaves the caller’s array untouched', () => {
    const input = [{ title: 'Cambridge IELTS 18 Test 1' }, { title: 'Cambridge IELTS 21 Test 1' }];
    const copy = [...input];
    sortPapers(input);
    expect(input).toEqual(copy);
  });
});


describe('paperSource / paperVolume / paperSeriesLabel', () => {
  it('prefers the stored columns over the title', () => {
    // The title is deliberately wrong here: the columns are authored in the
    // paper assembler and must win over whatever the title happens to say.
    const paper = { title: 'Cambridge IELTS 19 Test 2', source: 'Road to IELTS', sourceVolume: 3 };
    expect(paperSource(paper)).toBe('Road to IELTS');
    expect(paperVolume(paper)).toBe(3);
    expect(paperSeriesLabel(paper)).toBe('Road to IELTS 3');
  });

  it('falls back to the title for papers authored before the columns existed', () => {
    const paper = { title: 'Cambridge IELTS 19 Test 2' };
    expect(paperSource(paper)).toBe('Cambridge');
    expect(paperVolume(paper)).toBe(19);
    expect(paperSeriesLabel(paper)).toBe('Cambridge 19');
  });

  it('drops the volume from the label when there is none to show', () => {
    const paper = { title: 'IELTS Practice Plus 2 Test 1', source: 'Practice Plus' };
    expect(paperVolume(paper)).toBe(null);
    expect(paperSeriesLabel(paper)).toBe('Practice Plus');
  });

  it('keeps volume 0 rather than treating it as missing', () => {
    expect(paperVolume({ title: 'x', sourceVolume: 0 })).toBe(0);
    expect(paperSeriesLabel({ title: 'x', source: 'Custom', sourceVolume: 0 })).toBe('Custom 0');
  });
});
