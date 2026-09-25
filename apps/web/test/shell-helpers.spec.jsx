import { describe, expect, it } from 'vitest';
import { formatTimer, lightMarkdownToHtml } from '@/components/exam/shell-helpers';

/**
 * One rule for every skill: above five minutes the candidate sees whole
 * minutes; at five minutes or less the seconds appear too. Reading and
 * listening looked like they disagreed, but they only ever differ in the time
 * left — reading is a fixed hour, listening is derived from the audio length
 * and reads short before the recording has loaded.
 */
describe('formatTimer', () => {
  it('shows whole minutes while there is plenty of time', () => {
    expect(formatTimer(60 * 60)).toBe('60 minutes');
    expect(formatTimer(45 * 60)).toBe('45 minutes');
    expect(formatTimer(301)).toBe('5 minutes');
  });

  it('adds seconds from five minutes down, when they start to matter', () => {
    expect(formatTimer(300)).toBe('5 minutes 0 seconds');
    expect(formatTimer(125)).toBe('2 minutes 5 seconds');
    expect(formatTimer(59)).toBe('0 minutes 59 seconds');
  });

  it('shows the listening placeholder before the audio has loaded', () => {
    expect(formatTimer(60)).toBe('1 minutes 0 seconds');
  });

  it('never runs past zero', () => {
    expect(formatTimer(0)).toBe('0 minutes 0 seconds');
    expect(formatTimer(-30)).toBe('0 minutes 0 seconds');
  });
});

/**
 * Cambridge passages carry data tables and the occasional figure. Before this,
 * `lightMarkdownToHtml` knew only paragraphs, so a table rendered as literal
 * `| a | b |` text and an image as literal `![](url)` — which is exactly what
 * students were seeing in "Effects of Noise" and "Measuring Organisational
 * Performance".
 */
describe('lightMarkdownToHtml', () => {
  it('still renders plain paragraphs, one per blank-line block', () => {
    const html = lightMarkdownToHtml('First para.\n\nSecond para.');
    expect(html).toBe('<p>First para.</p><p>Second para.</p>');
  });

  it('renders a pipe block as a table, first row as the header', () => {
    const html = lightMarkdownToHtml(
      '|  | Unpredictable Noise | Predictable Noise |\nLoud noise | 40.1 | 31.8 |',
    );
    expect(html).toContain('<thead><tr><th></th><th>Unpredictable Noise</th>');
    expect(html).toContain('<tbody><tr><td>Loud noise</td><td>40.1</td><td>31.8</td></tr>');
  });

  it('drops a markdown separator row rather than rendering it as data', () => {
    const html = lightMarkdownToHtml('| A | B |\n|---|---|\n| 1 | 2 |');
    expect(html).not.toContain('---');
    expect(html).toContain('<tbody><tr><td>1</td><td>2</td></tr></tbody>');
  });

  it('leaves a stranded single header row as text, so the gap stays visible', () => {
    // A table whose data rows were lost in import must not render as an empty
    // table — that would hide the missing data instead of showing it.
    expect(lightMarkdownToHtml('| Unpredictable Noise | Average')).toBe(
      '<p>| Unpredictable Noise | Average</p>',
    );
  });

  it('renders a markdown image as an img tag', () => {
    expect(lightMarkdownToHtml('![Figure 1](https://example.com/fig1.png)')).toBe(
      '<p><img src="https://example.com/fig1.png" alt="Figure 1" /></p>',
    );
  });

  it('refuses a non-http image url, leaving it as text', () => {
    const html = lightMarkdownToHtml('![x](javascript:alert(1))');
    expect(html).not.toContain('<img');
    expect(html).toContain('![x](javascript:alert(1))');
  });

  it('escapes every tag except the inline ones passages are allowed to carry', () => {
    // Inline decoration survives; anything else becomes text. DOMPurify runs
    // after this in CbtShell, so this is the first of two lines of defence.
    expect(lightMarkdownToHtml('<script>alert(1)</script>')).toContain('&lt;script&gt;');
    expect(lightMarkdownToHtml('<img src=x onerror=alert(1)>')).toContain('&lt;img');
    expect(lightMarkdownToHtml('a <b>bold</b> cell')).toContain('<b>bold</b>');
    const table = lightMarkdownToHtml('| <b>x</b> | <iframe> |\n| 1 | 2 |');
    expect(table).toContain('<th><b>x</b></th>');
    expect(table).toContain('&lt;iframe&gt;');
  });
});

describe('lightMarkdownToHtml table padding', () => {
  it('pads a short row out to the header width', () => {
    // Real shape from "Effects of Noise": a 4-column header (the first cell is
    // the blank row-label corner) and an Average row that has no 4th value.
    const html = lightMarkdownToHtml(
      '|  | Unpredictable | Predictable | Average\n| Average | 38.4 | 29.6 |',
    );
    expect(html).toContain('<th></th><th>Unpredictable</th><th>Predictable</th><th>Average</th>');
    expect(html).toContain('<tr><td>Average</td><td>38.4</td><td>29.6</td><td></td></tr>');
  });
});

/**
 * Cambridge passages mark footnotes with trailing asterisks and define them in
 * a glossary at the foot of the passage. Treating those as emphasis silently
 * deletes the markers a student needs to find the definition.
 */
describe('lightMarkdownToHtml emphasis vs footnote markers', () => {
  it('leaves footnote markers alone', () => {
    const html = lightMarkdownToHtml(
      'existing tenements* prevented skyscrapers and bedrock** was not a limit',
    );
    expect(html).toContain('tenements*');
    expect(html).toContain('bedrock**');
    expect(html).not.toContain('<em>');
    expect(html).not.toContain('<strong>');
  });

  it('leaves a leading glossary marker alone', () => {
    const html = lightMarkdownToHtml('*a tenement: a multi-occupancy building');
    expect(html).toBe('<p>*a tenement: a multi-occupancy building</p>');
  });

  it('still renders genuine emphasis', () => {
    expect(lightMarkdownToHtml('*Table 1: Errors*')).toBe('<p><em>Table 1: Errors</em></p>');
    expect(lightMarkdownToHtml('a **bold** word')).toBe('<p>a <strong>bold</strong> word</p>');
  });

  it('keeps inline tags the importer already wrote', () => {
    expect(lightMarkdownToHtml('a <strong>bold</strong> and <em>italic</em> word')).toBe(
      '<p>a <strong>bold</strong> and <em>italic</em> word</p>',
    );
  });
});

/**
 * Cambridge glossaries use one, two and three asterisks as separate footnote
 * markers ("spawners*", "spawn**", "(MSC)***"). The closing character class was
 * `\S`, which matches `*` — so a triple marker parsed as one asterisk wrapped in
 * emphasis and a student saw "(MSC)<em>*</em>" instead of "(MSC)***".
 */
describe('lightMarkdownToHtml multi-asterisk footnote markers', () => {
  it.each([
    ['spawners* feed bears', 'spawners*'],
    ['spawn** in Alaskan waters.', 'spawn**'],
    ['Council (MSC)*** commissioned.', '(MSC)***'],
    ['eggs *** MSC: a joint venture', 'eggs ***'],
  ])('keeps %s intact', (input, expected) => {
    const html = lightMarkdownToHtml(input);
    expect(html).toContain(expected);
    expect(html).not.toContain('<em>');
    expect(html).not.toContain('<strong>');
  });

  it('still renders genuine emphasis around them', () => {
    expect(lightMarkdownToHtml('a *real* italic')).toContain('<em>real</em>');
    expect(lightMarkdownToHtml('a **real bold** word')).toContain('<strong>real bold</strong>');
  });
});
