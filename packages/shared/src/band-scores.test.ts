import { describe, expect, it } from 'vitest';
import { averageIeltsBands, bandFromSkill } from './band-scores';

describe('averageIeltsBands', () => {
  it('averages R/L/W bands onto the nearest 0.5 for mock overall', () => {
    expect(averageIeltsBands([8, 7, 6.5])).toBe(7);
    expect(averageIeltsBands([6.5, 6.5, 7])).toBe(6.5);
    expect(averageIeltsBands([9, 8])).toBe(8.5);
    expect(averageIeltsBands([null, 7, undefined])).toBe(7);
    expect(averageIeltsBands([null, undefined])).toBeNull();
  });
});

describe('bandFromSkill', () => {
  it('converts a raw reading score out of 40', () => {
    expect(bandFromSkill('reading', 39, 40)).toBe(9);
    expect(bandFromSkill('reading', 30, 40)).toBe(7);
  });
});

/** The official IELTS conversion for 40-question papers, every raw score. */
describe('official band tables, every raw score', () => {
  const expand = (rows: Array<[number, number, number]>) => {
    const out: Record<number, number> = {};
    for (const [from, to, band] of rows) for (let raw = from; raw <= to; raw += 1) out[raw] = band;
    return out;
  };

  it('Listening', () => {
    const table = expand([
      [39, 40, 9], [37, 38, 8.5], [35, 36, 8], [32, 34, 7.5], [30, 31, 7], [26, 29, 6.5], [23, 25, 6],
      [18, 22, 5.5], [16, 17, 5], [13, 15, 4.5], [10, 12, 4], [8, 9, 3.5], [6, 7, 3], [4, 5, 2.5],
    ]);
    for (const [raw, band] of Object.entries(table)) {
      expect(bandFromSkill('listening', Number(raw), 40), `listening ${raw}/40`).toBe(band);
    }
  });

  it('Academic Reading', () => {
    const table = expand([
      [39, 40, 9], [37, 38, 8.5], [35, 36, 8], [33, 34, 7.5], [30, 32, 7], [27, 29, 6.5], [23, 26, 6],
      [19, 22, 5.5], [15, 18, 5], [13, 14, 4.5], [10, 12, 4], [8, 9, 3.5], [6, 7, 3], [4, 5, 2.5],
    ]);
    for (const [raw, band] of Object.entries(table)) {
      expect(bandFromSkill('reading', Number(raw), 40), `reading ${raw}/40`).toBe(band);
    }
  });
});
