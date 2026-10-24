import { describe, expect, it } from 'vitest';
import { roundIeltsBand, writingBandFromTasks } from './band-scores';

/**
 * The Writing band. Task 1 is worth 1/3 of the band (scored out of 3) and Task 2 is worth 2/3
 * (scored out of 6), so the Writing score is out of 9 and reads straight as a band:
 * (Task 1 + 2 x Task 2) / 3, to the nearest half band (.25 up to .5, .75 up to the next whole).
 */
describe('roundIeltsBand', () => {
  it.each([
    [6.0, 6], [6.2, 6], [6.25, 6.5], [6.5, 6.5], [6.74, 6.5], [6.75, 7], [6.99, 7],
  ])('%s -> %s', (avg, band) => expect(roundIeltsBand(avg)).toBe(band));
});

describe('writingBandFromTasks', () => {
  it('weights Task 2 twice as much as Task 1', () => {
    // equal weight would be (5 + 7) / 2 = 6.0; the official weighting is (5 + 14) / 3 = 6.33 -> 6.5
    expect(writingBandFromTasks([{ taskType: 'task1', band: 5 }, { taskType: 'task2', band: 7 }])).toBe(6.5);
  });
  it('does not depend on the order of the tasks', () => {
    expect(writingBandFromTasks([{ taskType: 'task2', band: 7 }, { taskType: 'task1', band: 5 }])).toBe(6.5);
  });
  it('a strong Task 1 cannot rescue a weak Task 2 as much as the other way round', () => {
    expect(writingBandFromTasks([{ taskType: 'task1', band: 8 }, { taskType: 'task2', band: 5 }])).toBe(6);   // 18/3
    expect(writingBandFromTasks([{ taskType: 'task1', band: 5 }, { taskType: 'task2', band: 8 }])).toBe(7);   // 21/3
  });
  it('same band on both tasks is that band', () => {
    expect(writingBandFromTasks([{ taskType: 'task1', band: 6.5 }, { taskType: 'task2', band: 6.5 }])).toBe(6.5);
  });
  it('a one-task paper (Task 1 only or Task 2 only) is that task’s band', () => {
    expect(writingBandFromTasks([{ taskType: 'task1', band: 6 }])).toBe(6);
    expect(writingBandFromTasks([{ taskType: 'task2', band: 7.5 }])).toBe(7.5);
  });
  it('is null when there is nothing to combine', () => {
    expect(writingBandFromTasks([])).toBeNull();
  });
});
