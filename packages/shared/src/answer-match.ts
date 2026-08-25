/**
 * Normalize typed answers for IELTS-style matching.
 * Trim, collapse whitespace, case-insensitive, common spelling variants.
 */
export function normalizeAnswerText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\bcolour\b/g, 'color')
    .replace(/\borganise\b/g, 'organize')
    .replace(/\bcentre\b/g, 'center')
    .replace(/\bdefence\b/g, 'defense')
    .replace(/\btravelling\b/g, 'traveling');
}

export function textsMatch(student: unknown, accepted: string[]): boolean {
  const normalized = normalizeAnswerText(student);
  if (!normalized) return false;
  return accepted.some((item) => normalizeAnswerText(item) === normalized);
}

export function sameStringSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].map(String).sort();
  const right = [...b].map(String).sort();
  return left.every((value, index) => value === right[index]);
}
