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
