const NUMBER_WORDS = new Map<string, number>(Object.entries({
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
  eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
}));

/**
 * "twenty one" -> "21", "one hundred and five" -> "105", "three thousand" -> "3000". IELTS lets a
 * number be written in figures or in words. Applied to the student's answer and to the key alike, so
 * the two compare equal whichever way each was written. Only whole words are touched.
 */
function numberWordsToFigures(text: string): string {
  const tokens = text.split(' ');
  const out: string[] = [];
  let total = 0;
  let chunk = 0; // the current hundreds group
  let open = false; // inside a run of number words
  let lastWasScale = false;

  const flush = () => {
    if (open) out.push(String(total + chunk));
    total = 0; chunk = 0; open = false; lastWasScale = false;
  };

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    const value = NUMBER_WORDS.get(t);
    if (value !== undefined) {
      const rest = chunk % 100;
      const fits =
        !open ||
        (value >= 20 ? rest === 0 : value >= 10 ? rest === 0 : rest === 0 || (rest >= 20 && rest % 10 === 0));
      if (!fits) flush();
      chunk += value; open = true; lastWasScale = false;
    } else if (t === 'hundred' && open && chunk > 0) {
      chunk *= 100; lastWasScale = true;
    } else if (t === 'thousand' && open) {
      total += (chunk || 1) * 1000; chunk = 0; lastWasScale = true;
    } else if (t === 'and' && open && lastWasScale && NUMBER_WORDS.has(tokens[i + 1] ?? '')) {
      // "one hundred AND five": the "and" belongs to the number
    } else {
      flush();
      out.push(t);
    }
  }
  flush();
  return out.join(' ');
}

/**
 * Normalize typed answers the IELTS way: capitals do not matter, punctuation is ignored, a hyphen is
 * a word break (a hyphenated word is one word, and "well-known" / "well known" are the same answer),
 * the decimal point stays (3.5 is not 35; 9:30 and 9.30 are the same time), accents are dropped
 * ("cafe" for "café"), and a number may be in figures or in words. Spelling is NOT forgiven beyond
 * the British / American pairs below: a misspelt word is a wrong answer.
 */
export function normalizeAnswerText(value: unknown): string {
  let text = String(value ?? '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // accents
    .replace(/[\u2010-\u2015-]/g, ' ') // hyphens and dashes are word breaks
    .replace(/(\d)[:.](?=\d)/g, '$1\u0001') // 9:30 and 9.30, 3.5: keep the separator
    .replace(/(\d),(?=\d{3}\b)/g, '$1'); // 3,000

  // Ignore punctuation (IELTS marking default), keeping letters in any script, digits and the marker.
  text = text.replace(/[^\p{L}\p{N}_\s\u0001]/gu, '').replace(/\u0001/g, '.').replace(/\s+/g, ' ').trim();

  text = numberWordsToFigures(text);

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

/**
 * The same answer with its hyphens closed up instead of opened: "co-activation" -> "coactivation".
 * Many compounds are written both ways ("socio-economic" / "socioeconomic"), and a key can only show
 * one, so an answer matches if either form agrees.
 */
function closedUp(value: unknown): string {
  return normalizeAnswerText(String(value ?? '').replace(/[\u2010-\u2015-]/g, ''));
}

export function textsMatch(
  student: unknown,
  accepted: string[] | null | undefined,
): boolean {
  const normalized = normalizeAnswerText(student);
  if (!normalized) return false;
  const closed = closedUp(student);
  return expandAcceptedAnswers(accepted).some(
    (item) => normalizeAnswerText(item) === normalized || closedUp(item) === closed,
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
