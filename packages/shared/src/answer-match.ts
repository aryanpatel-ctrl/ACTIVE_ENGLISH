/**
 * Normalize typed answers for IELTS-style matching.
 * Aligns with IELTS_PROJECT backend/app/scoring.py defaults:
 * trim, collapse space, case-insensitive, ignore punctuation.
 */
export function normalizeAnswerText(value: unknown): string {
  let text = String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

  // Ignore punctuation (IELTS marking default)
  text = text.replace(/[^\w\s]/g, '').replace(/\s+/g, ' ').trim();

  // Common spelling variants
  text = text
    .replace(/\bcolour\b/g, 'color')
    .replace(/\borganise\b/g, 'organize')
    .replace(/\bcentre\b/g, 'center')
    .replace(/\bdefence\b/g, 'defense')
    .replace(/\btravelling\b/g, 'traveling');

  // TFNG / YNNG aliases
  if (text === 'ng' || text === 'n g' || text === 'notgiven') {
    return 'not given';
  }

  return text;
}

/**
 * Expand answer-key variants: "a / b", "word (alt)", optional "(word) rest",
 * and Cambridge shared-suffix forms like "big/ large enough" → "big enough".
 * Always keeps the original full string so keys that literally contain "/" still match.
 */
export function expandAcceptedAnswers(accepted: string[] | null | undefined): string[] {
  const out: string[] = [];

  const pushParts = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    out.push(trimmed);

    // trailing "main (alt)" → main, alt
    const trailingParen = trimmed.match(/^(.+?)\s*\(([^)]+)\)\s*$/);
    if (trailingParen) {
      if (trailingParen[1].trim()) out.push(trailingParen[1].trim());
      if (trailingParen[2].trim()) out.push(trailingParen[2].trim());
    }

    // leading optional "(opt) rest" → "opt rest", "rest"
    const leadingParen = trimmed.match(/^\(([^)]+)\)\s+(.+)$/);
    if (leadingParen) {
      out.push(`${leadingParen[1].trim()} ${leadingParen[2].trim()}`.trim());
      out.push(leadingParen[2].trim());
    }
  };

  const expandSlash = (full: string) => {
    const parts = full
      .split(/\s*\/\s*/)
      .map((p) => p.trim())
      .filter(Boolean);
    for (const part of parts) pushParts(part);

    // Shared trailing words: "north/ south of the river" → "north of the river"
    // Skip paren-heavy keys like "(molten) tin/ metal" to avoid junk like "metal tin".
    const wordLists = parts.map((p) => p.split(/\s+/).filter(Boolean));
    const multi = wordLists.find(
      (words) => words.length > 1 && !words.some((w) => /[()]/.test(w)),
    );
    if (!multi) return;
    const trail = multi.slice(1);
    if (!trail.length) return;
    for (const words of wordLists) {
      if (words.length === 1 && !/[()]/.test(words[0])) {
        pushParts([words[0], ...trail].join(' '));
      }
    }
  };

  for (const raw of accepted || []) {
    const full = String(raw ?? '').trim();
    if (!full) continue;
    pushParts(full);
    if (full.includes('/')) expandSlash(full);
  }

  // de-dupe case-insensitively while keeping first spelling
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of out) {
    const key = normalizeAnswerText(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

export function textsMatch(
  student: unknown,
  accepted: string[] | null | undefined,
): boolean {
  const normalized = normalizeAnswerText(student);
  if (!normalized) return false;
  return expandAcceptedAnswers(accepted).some(
    (item) => normalizeAnswerText(item) === normalized,
  );
}

/** Compare option / bank / category ids robustly. */
export function idsMatch(a: unknown, b: unknown): boolean {
  const left = String(a ?? '').trim();
  const right = String(b ?? '').trim();
  if (!left || !right) return false;
  if (left === right) return true;
  return normalizeAnswerText(left) === normalizeAnswerText(right);
}

export function sameStringSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].map((v) => normalizeAnswerText(v)).filter(Boolean).sort();
  const right = [...b].map((v) => normalizeAnswerText(v)).filter(Boolean).sort();
  if (left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}
