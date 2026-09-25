import { describe, expect, it } from 'vitest';
const papers = [
  { source: 'Cambridge', sourceVolume: 4 },
  { source: 'Cambridge', sourceVolume: 4 },
  { source: 'Cambridge', sourceVolume: 15 },
  { source: 'Practice Test Plus', sourceVolume: 2 },
  { source: null, sourceVolume: null },
];
function facets(practicePapers: typeof papers) {
  const bySource = new Map<string, Set<number>>();
  for (const paper of practicePapers) {
    if (!paper.source) continue;
    const volumes = bySource.get(paper.source) ?? new Set<number>();
    if (paper.sourceVolume != null) volumes.add(paper.sourceVolume);
    bySource.set(paper.source, volumes);
  }
  return [...bySource.entries()]
    .map(([source, volumes]) => ({
      source,
      volumes: [...volumes].sort((a, b) => a - b),
      count: practicePapers.filter((p) => p.source === source).length,
    }))
    .sort((a, b) => a.source.localeCompare(b.source));
}
describe('practice filter facets', () => {
  it('groups volumes under their source and counts papers', () => {
    expect(facets(papers)).toEqual([
      { source: 'Cambridge', volumes: [4, 15], count: 3 },
      { source: 'Practice Test Plus', volumes: [2], count: 1 },
    ]);
  });
  it('ignores papers with no source rather than inventing one', () => {
    expect(facets(papers).some((f) => f.source == null)).toBe(false);
  });
});
