import { describe, expect, it } from 'vitest';
import { formatTimer } from '@/components/exam/shell-helpers';

/**
 * One rule for every skill: above five minutes the candidate sees whole
 * minutes; at five minutes or less the seconds appear too. Reading and
 * listening looked like they disagreed, but they only ever differ in the time
 * left — reading is a fixed hour, listening is derived from the audio length
 * and reads short before the recording has loaded.
 */
describe('formatTimer', () => {
  it('shows whole minutes while there is plenty of time', () => {
    expect(formatTimer(60 * 60)).toBe('60 minutes');
    expect(formatTimer(45 * 60)).toBe('45 minutes');
    expect(formatTimer(301)).toBe('5 minutes');
  });

  it('adds seconds from five minutes down, when they start to matter', () => {
    expect(formatTimer(300)).toBe('5 minutes 0 seconds');
    expect(formatTimer(125)).toBe('2 minutes 5 seconds');
    expect(formatTimer(59)).toBe('0 minutes 59 seconds');
  });

  it('shows the listening placeholder before the audio has loaded', () => {
    expect(formatTimer(60)).toBe('1 minutes 0 seconds');
  });

  it('never runs past zero', () => {
    expect(formatTimer(0)).toBe('0 minutes 0 seconds');
    expect(formatTimer(-30)).toBe('0 minutes 0 seconds');
  });
});
