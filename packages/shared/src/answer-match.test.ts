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

  // IELTS rules (plan item 3.1): spelling must be right, capitals do not matter, a hyphenated word is
  // one word, a number may be written in figures or in words, and 3.5 is not 35.
  it('keeps the decimal point, so 3.5 and 35 are different answers', () => {
    expect(normalizeAnswerText('3.5')).toBe('3.5');
    expect(textsMatch('35', ['3.5'])).toBe(false);
    expect(textsMatch('3.5', ['3.5'])).toBe(true);
    expect(textsMatch('3.5.', ['3.5'])).toBe(true); // a full stop after the answer is just punctuation
  });

  it('writes a time the same way with a point or a colon', () => {
    expect(textsMatch('9:30', ['9.30'])).toBe(true);
    expect(textsMatch('9.30', ['9:30'])).toBe(true);
    expect(textsMatch('930', ['9.30'])).toBe(false);
  });

  it('treats a hyphen like a space, so "well-known" and "well known" are the same answer', () => {
    expect(normalizeAnswerText('well-known')).toBe('well known');
    expect(textsMatch('well known', ['well-known'])).toBe(true);
    expect(textsMatch('well-known', ['well known'])).toBe(true);
    // Compounds are written both ways (socio-economic / socioeconomic) and a key shows only one.
    expect(textsMatch('socioeconomic', ['socio-economic'])).toBe(true);
    expect(textsMatch('socio-economic', ['socioeconomic'])).toBe(true);
    expect(textsMatch('language coactivation', ['language co-activation'])).toBe(true);
    expect(textsMatch('well-knwon', ['well-known'])).toBe(false); // a misspelling is still wrong
  });

  it('keeps accented letters instead of dropping them, and accepts the plain spelling too', () => {
    expect(normalizeAnswerText('café')).toBe('cafe');
    expect(textsMatch('cafe', ['café'])).toBe(true);
    expect(textsMatch('CAFÉ', ['cafe'])).toBe(true);
  });

  it('treats curly and straight apostrophes alike', () => {
    expect(textsMatch('women’s', ["women's"])).toBe(true);
    expect(textsMatch("women's", ['women’s'])).toBe(true);
  });

  it('accepts a number in figures or in words', () => {
    expect(textsMatch('twenty', ['20'])).toBe(true);
    expect(textsMatch('20', ['twenty'])).toBe(true);
    expect(textsMatch('Twenty-One', ['21'])).toBe(true);
    expect(textsMatch('one hundred and five', ['105'])).toBe(true);
    expect(textsMatch('three thousand', ['3000'])).toBe(true);
    expect(textsMatch('3,000', ['3000'])).toBe(true);
    expect(textsMatch('forty', ['14'])).toBe(false);
  });

  it('does not change words that merely contain a number word', () => {
    expect(normalizeAnswerText('someone')).toBe('someone');
    expect(normalizeAnswerText('tenant')).toBe('tenant');
    expect(normalizeAnswerText('bone')).toBe('bone');
  });

  it('is not confused by words that are also object properties', () => {
    expect(normalizeAnswerText('constructor')).toBe('constructor');
    expect(normalizeAnswerText('toString hasOwnProperty')).toBe('tostring hasownproperty');
  });

  it('keeps a number next to a word as two parts', () => {
    expect(textsMatch('two students', ['2 students'])).toBe(true);
    expect(textsMatch('2 student', ['2 students'])).toBe(false); // plural is spelling; only the key’s forms count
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
