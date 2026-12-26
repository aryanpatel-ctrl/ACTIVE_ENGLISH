/**
 * Official-style IELTS Academic Reading / Listening raw→band tables (out of 40).
 * Source: commonly published Cambridge conversion ranges.
 */

const READING_ACADEMIC: Array<{ min: number; band: number }> = [
  { min: 39, band: 9.0 },
  { min: 37, band: 8.5 },
  { min: 35, band: 8.0 },
  { min: 33, band: 7.5 },
  { min: 30, band: 7.0 },
  { min: 27, band: 6.5 },
  { min: 23, band: 6.0 },
  { min: 19, band: 5.5 },
  { min: 15, band: 5.0 },
  { min: 13, band: 4.5 },
  { min: 10, band: 4.0 },
  { min: 8, band: 3.5 },
  { min: 6, band: 3.0 },
  { min: 4, band: 2.5 },
  { min: 0, band: 0.0 },
];

const LISTENING: Array<{ min: number; band: number }> = [
  { min: 39, band: 9.0 },
  { min: 37, band: 8.5 },
  { min: 35, band: 8.0 },
  { min: 32, band: 7.5 },
  { min: 30, band: 7.0 },
  { min: 26, band: 6.5 },
  { min: 23, band: 6.0 },
  { min: 18, band: 5.5 },
  { min: 16, band: 5.0 },
  { min: 13, band: 4.5 },
  { min: 10, band: 4.0 },
  { min: 8, band: 3.5 },
  { min: 6, band: 3.0 },
  { min: 4, band: 2.5 },
  { min: 0, band: 0.0 },
];

function lookup(table: Array<{ min: number; band: number }>, rawOutOf40: number) {
  const raw = Math.max(0, Math.min(40, Math.round(rawOutOf40)));
  for (const row of table) {
    if (raw >= row.min) return row.band;
  }
  return 0;
}

/** Scale any raw/max paper score onto the classic /40 conversion table. */
export function scaleToOutOf40(rawScore: number, maxScore: number): number {
  if (!maxScore || maxScore <= 0) return 0;
  return (rawScore / maxScore) * 40;
}

export function readingBandFromRaw(rawScore: number, maxScore = 40): number {
  return lookup(READING_ACADEMIC, scaleToOutOf40(rawScore, maxScore));
}

export function listeningBandFromRaw(rawScore: number, maxScore = 40): number {
  return lookup(LISTENING, scaleToOutOf40(rawScore, maxScore));
}

export function bandFromSkill(
  skill: 'reading' | 'listening',
  rawScore: number,
  maxScore: number,
): number {
  return skill === 'listening'
    ? listeningBandFromRaw(rawScore, maxScore)
    : readingBandFromRaw(rawScore, maxScore);
}

/** Mean of skill bands, rounded to the nearest 0.5 (IELTS overall). */
export function averageIeltsBands(
  bands: Array<number | null | undefined>,
): number | null {
  const values = bands.filter(
    (band): band is number => typeof band === 'number' && Number.isFinite(band),
  );
  if (!values.length) return null;
  return Math.round((values.reduce((sum, band) => sum + band, 0) / values.length) * 2) / 2;
}

/** To the nearest half band the IELTS way: .25 rounds up to .5, .75 rounds up to the next whole band. */
export function roundIeltsBand(average: number): number {
  const floored = Math.floor(average);
  const fraction = average - floored;
  if (fraction < 0.25) return floored;
  if (fraction < 0.75) return floored + 0.5;
  return floored + 1;
}

/**
 * The Writing band from the reviewed bands of the tasks. Task 1 counts for one third and Task 2 for
 * two thirds (a score out of 3 plus a score out of 6, out of 9 in all): (Task 1 + 2 x Task 2) / 3.
 * A paper with a single task is that task's band. Null when there is nothing to combine.
 */
export function writingBandFromTasks(
  tasks: Array<{ taskType: string; band: number }>,
): number | null {
  const scored = tasks.filter((t) => Number.isFinite(t.band));
  if (!scored.length) return null;
  const weight = (taskType: string) => (taskType === 'task2' ? 2 : 1);
  const total = scored.reduce((sum, t) => sum + weight(t.taskType) * t.band, 0);
  const weights = scored.reduce((sum, t) => sum + weight(t.taskType), 0);
  return roundIeltsBand(total / weights);
}
