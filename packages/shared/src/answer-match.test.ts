import { describe, expect, it } from 'vitest';
import {
  expandAcceptedAnswers,
  idsMatch,
  normalizeAnswerText,
  sameStringSet,
  textsMatch,
} from './answer-match';

/**
 * Characterization tests: they pin what the matcher does TODAY so later
 * changes (docs/IMPROVEMENT_PLAN.md, Phase 3) show up as an intentional,
 * reviewable diff. Cases tagged "KNOWN ISSUE" document behaviour that is
 * wrong or debatable and is expected to change in the named plan item.
 */
describe('normalizeAnswerText', () => {
  it('trims, collapses whitespace and lower-cases', () => {
    expect(normalizeAnswerText('  Granite   Block ')).toBe('granite block');
  });

  it('treats null/undefined as empty', () => {
    expect(normalizeAnswerText(null)).toBe('');
    expect(normalizeAnswerText(undefined)).toBe('');
  });

  it('turns non-breaking spaces into normal spaces', () => {
    expect(normalizeAnswerText('grey granite')).toBe('grey granite');
  });

  it('ignores punctuation', () => {
    expect(normalizeAnswerText('granite.')).toBe('granite');
    expect(normalizeAnswerText('"granite"')).toBe('granite');
  });

  it('maps common British spellings to one form', () => {
    expect(normalizeAnswerText('Colour')).toBe('color');
    expect(normalizeAnswerText('organise')).toBe('organize');
    expect(normalizeAnswerText('centre')).toBe('center');
    expect(normalizeAnswerText('defence')).toBe('defense');
    expect(normalizeAnswerText('travelling')).toBe('traveling');
  });

  it('only rewrites whole words for spelling variants', () => {
    expect(normalizeAnswerText('colourful')).toBe('colourful');
  });

  it('aliases NG variants to "not given"', () => {
    expect(normalizeAnswerText('NG')).toBe('not given');
    expect(normalizeAnswerText('N G')).toBe('not given');
    expect(normalizeAnswerText('NotGiven')).toBe('not given');
    expect(normalizeAnswerText('Not Given')).toBe('not given');
  });

  // KNOWN ISSUE -> plan item 3.1
  it('KNOWN ISSUE: strips the decimal point, so 3.5 and 35 collide', () => {
    expect(normalizeAnswerText('3.5')).toBe('35');
    expect(textsMatch('35', ['3.5'])).toBe(true);
  });

  // KNOWN ISSUE -> plan item 3.1
  it('KNOWN ISSUE: removing a hyphen glues words together', () => {
    expect(normalizeAnswerText('well-known')).toBe('wellknown');
    expect(textsMatch('well known', ['well-known'])).toBe(false);
    expect(textsMatch('wellknown', ['well-known'])).toBe(true);
  });

  // KNOWN ISSUE -> plan item 3.1
  it('KNOWN ISSUE: \\w is ASCII-only so accented letters are dropped', () => {
    expect(normalizeAnswerText('café')).toBe('caf');
  });
});

describe('expandAcceptedAnswers', () => {
  it('returns [] for null / undefined / empty input', () => {
    expect(expandAcceptedAnswers(null)).toEqual([]);
    expect(expandAcceptedAnswers(undefined)).toEqual([]);
    expect(expandAcceptedAnswers([])).toEqual([]);
    expect(expandAcceptedAnswers(['', '   '])).toEqual([]);
  });

  it('splits slash alternatives and keeps the original string', () => {
    const out = expandAcceptedAnswers(['north / south']);
    expect(out).toContain('north / south');
    expect(out).toContain('north');
    expect(out).toContain('south');
  });

  it('expands a trailing parenthetical into both forms', () => {
    const out = expandAcceptedAnswers(['colour (color)']);
    expect(out).toEqual(expect.arrayContaining(['colour (color)', 'colour']));
  });

  it('expands a leading optional word', () => {
    // "(molten) tin" already normalizes to "molten tin", so the de-dupe step
    // keeps the original spelling and only adds the bare "tin" variant.
    const out = expandAcceptedAnswers(['(molten) tin']);
    expect(out).toEqual(['(molten) tin', 'tin']);
    expect(textsMatch('molten tin', ['(molten) tin'])).toBe(true);
    expect(textsMatch('tin', ['(molten) tin'])).toBe(true);
  });

  it('shares trailing words across slash alternatives', () => {
    const out = expandAcceptedAnswers(['big/ large enough']);
    expect(out).toEqual(expect.arrayContaining(['big enough', 'large enough']));
  });

  it('de-duplicates by normalized form', () => {
    const out = expandAcceptedAnswers(['Granite', 'granite.', 'GRANITE']);
    expect(out).toEqual(['Granite']);
  });
});

describe('textsMatch', () => {
  it('matches case/space/punctuation-insensitively', () => {
    expect(textsMatch('  Grey   Granite. ', ['grey granite'])).toBe(true);
  });

  it('accepts any one of several keys', () => {
    expect(textsMatch('granite', ['basalt', 'granite'])).toBe(true);
  });

  it('never matches an empty student answer', () => {
    expect(textsMatch('', ['granite'])).toBe(false);
    expect(textsMatch('   ', ['granite'])).toBe(false);
    expect(textsMatch(undefined, ['granite'])).toBe(false);
  });

  it('never matches when there are no accepted answers', () => {
    expect(textsMatch('granite', [])).toBe(false);
    expect(textsMatch('granite', null)).toBe(false);
  });

  it('does not match a different word', () => {
    expect(textsMatch('granit', ['granite'])).toBe(false);
  });

  it('matches British/American spelling variants', () => {
    expect(textsMatch('color', ['colour'])).toBe(true);
  });

  // KNOWN ISSUE -> plan item 3.4: CMS mapping fills a missing blank key with
  // "_". \w keeps the underscore, so only a literal "_" answer matches it — a
  // real answer can never score. Publish-time validation should reject this.
  it('KNOWN ISSUE: a "_" placeholder key is unanswerable by any real answer', () => {
    expect(textsMatch('anything', ['_'])).toBe(false);
    expect(textsMatch('_', ['_'])).toBe(true);
  });
});

describe('idsMatch', () => {
  it('matches identical ids', () => {
    expect(idsMatch('A', 'A')).toBe(true);
  });

  it('is case/whitespace-insensitive via normalization', () => {
    expect(idsMatch(' a ', 'A')).toBe(true);
  });

  it('treats NG/Not Given as equal', () => {
    expect(idsMatch('NG', 'Not Given')).toBe(true);
  });

  it('rejects empty on either side', () => {
    expect(idsMatch('', 'A')).toBe(false);
    expect(idsMatch('A', undefined)).toBe(false);
  });

  it('rejects different ids', () => {
    expect(idsMatch('A', 'B')).toBe(false);
  });
});

describe('sameStringSet', () => {
  it('is order-insensitive', () => {
    expect(sameStringSet(['B', 'A'], ['A', 'B'])).toBe(true);
  });

  it('requires equal length', () => {
    expect(sameStringSet(['A'], ['A', 'B'])).toBe(false);
  });

  it('rejects a different member', () => {
    expect(sameStringSet(['A', 'C'], ['A', 'B'])).toBe(false);
  });

  it('is case-insensitive', () => {
    expect(sameStringSet(['a'], ['A'])).toBe(true);
  });

  // KNOWN ISSUE -> plan item 3.5: duplicates are not collapsed.
  it('KNOWN ISSUE: duplicates are compared as a multiset, not a set', () => {
    expect(sameStringSet(['A', 'A'], ['A', 'B'])).toBe(false);
    expect(sameStringSet(['A', 'A'], ['A', 'A'])).toBe(true);
  });
});
