import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindArchiveDnd } from '@/lib/archive-dnd';

/**
 * docs/IMPROVEMENT_PLAN.md item 2.16. A page can hold several drag-and-drop
 * blocks (a summary, a headings list...). Each one binds to the whole page, so
 * without a group filter every block reacted to every drop and reported answers
 * for questions that were not its own.
 */

// jsdom has no CSS.escape.
beforeEach(() => {
  globalThis.CSS ??= {};
  globalThis.CSS.escape ??= (value) => String(value).replace(/["\\]/g, '\\$&');
});
afterEach(() => {
  document.body.innerHTML = '';
});

const zone = (group, number) => `
  <span class="dnd-zone" data-dnd-group="${group}">
    <strong id="ielts-reading-question-number-${number}">${number}</strong>
    <span class="dnd-drop-placeholder">drop</span>
    <span class="dnd-drop-value" style="display:none"></span>
    <input type="hidden" value="" />
  </span>`;
const panel = (group, ...values) => `
  <div class="dnd-panel" data-dnd-group="${group}">
    ${values.map((v) => `<div class="dnd-card" data-value="${v}" data-text="${v}">${v}</div>`).join('')}
  </div>`;

/** Two blocks: a summary with blanks 1-2 and a headings list with blank 9; the headings zone sits apart from its cards. */
function twoBlocks() {
  document.body.innerHTML = `
    <section id="questions">
      <p>${zone('summary', 1)} and ${zone('summary', 2)}</p>
      ${panel('summary', 'A', 'B')}
      ${panel('headings', 'i', 'ii')}
    </section>
    <article id="passage">${zone('headings', 9)}</article>`;
  const bind = (group, onChange) => bindArchiveDnd(document.body, { group, onChange });
  const click = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  const card = (group, value) => document.querySelector(`.dnd-panel[data-dnd-group="${group}"] .dnd-card[data-value="${value}"]`);
  const zoneOf = (group, number) =>
    [...document.querySelectorAll(`.dnd-zone[data-dnd-group="${group}"]`)].find((z) =>
      z.querySelector(`#ielts-reading-question-number-${number}`),
    );
  return { bind, click, card, zoneOf };
}

describe('bindArchiveDnd with several blocks on one page', () => {
  it('reports a drop only to the block that owns the blank', () => {
    const { bind, click, card, zoneOf } = twoBlocks();
    const summary = vi.fn();
    const headings = vi.fn();
    bind('summary', summary);
    bind('headings', headings);

    click(card('summary', 'A'));
    click(zoneOf('summary', 1));

    expect(summary).toHaveBeenCalledTimes(1);
    expect(summary).toHaveBeenCalledWith(1, 'A');
    expect(headings).not.toHaveBeenCalled();
  });

  it('works for a block whose blanks are in a different part of the page than its cards', () => {
    const { bind, click, card, zoneOf } = twoBlocks();
    const summary = vi.fn();
    const headings = vi.fn();
    bind('summary', summary);
    bind('headings', headings);

    click(card('headings', 'ii'));
    click(zoneOf('headings', 9)); // the zone is in the passage, the card in the questions

    expect(headings).toHaveBeenCalledTimes(1);
    expect(headings).toHaveBeenCalledWith(9, 'ii');
    expect(summary).not.toHaveBeenCalled();
  });

  it('does not select or fill anything in another block', () => {
    const { bind, click, card, zoneOf } = twoBlocks();
    bind('summary', vi.fn());
    bind('headings', vi.fn());

    click(card('summary', 'B'));
    click(zoneOf('summary', 2));

    expect(zoneOf('summary', 2).querySelector('input').value).toBe('B');
    expect(zoneOf('headings', 9).querySelector('input').value).toBe('');
    expect(document.querySelectorAll('.dnd-card-selected')).toHaveLength(0);
    expect(card('headings', 'i').classList.contains('dnd-card-used')).toBe(false);
  });

  it('restores saved answers only into its own blanks', () => {
    const { bind, zoneOf } = twoBlocks();
    const summary = bind('summary', vi.fn());
    bind('headings', vi.fn());

    summary.applySaved({ 1: 'A', 2: 'B', 9: 'i' }); // 9 belongs to the other block

    expect(zoneOf('summary', 1).querySelector('input').value).toBe('A');
    expect(zoneOf('summary', 2).querySelector('input').value).toBe('B');
    expect(zoneOf('headings', 9).querySelector('input').value).toBe('');
  });

  it('a double click clears one blank and reports it once', () => {
    const { bind, click, card, zoneOf } = twoBlocks();
    const summary = vi.fn();
    bind('summary', summary);
    bind('headings', vi.fn());
    click(card('summary', 'A'));
    click(zoneOf('summary', 1));
    summary.mockClear();

    zoneOf('summary', 1).dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

    expect(summary).toHaveBeenCalledTimes(1);
    expect(summary).toHaveBeenCalledWith(1, '');
  });

  it('still binds the whole page when no group is given (unchanged behaviour)', () => {
    const { click, card, zoneOf } = twoBlocks();
    const all = vi.fn();
    bindArchiveDnd(document.body, { onChange: all });

    click(card('summary', 'A'));
    click(zoneOf('summary', 1));
    click(card('headings', 'i'));
    click(zoneOf('headings', 9));

    expect(all).toHaveBeenCalledWith(1, 'A');
    expect(all).toHaveBeenCalledWith(9, 'i');
  });
});
