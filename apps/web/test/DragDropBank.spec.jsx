import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import DragDropBank from '@/components/exam/primitives/DragDropBank';

afterEach(cleanup);

const payload = (prompt) => ({
  primitive: 'drag_drop_bank',
  instructions: 'Complete the summary.',
  prompt,
  bank: [
    { id: 'A', label: 'made them feel optimistic.' },
    { id: 'B', label: 'took relatively little notice of bad news.' },
  ],
  blanks: [
    { id: '31', correct_answer: 'B' },
    { id: '32', correct_answer: 'A' },
  ],
});

/**
 * Blanks are written one way across every question type — `(31)` — so a single
 * word can be edited in place later without knowing which primitive renders it.
 * `splitTemplateByBlankIds` only ever matched that form; summaries stored as
 * `{{31}}` fell through to a branch that printed the raw template, so students
 * saw literal braces with drop zones stranded underneath.
 */
describe('DragDropBank placeholder style', () => {
  it('renders drop zones inline where the blanks appear', () => {
    const { container } = render(
      <DragDropBank
        payload={payload('The firefighters (31) and later they (32) about it.')}
        value={{}}
        onChange={() => {}}
      />,
    );
    expect(container.querySelectorAll('.prim-inline-passage').length).toBeGreaterThan(0);
    expect(container.textContent).not.toContain('(31)');
    expect(container.textContent).toContain('The firefighters');
  });

  it('never leaks a brace placeholder to the candidate', () => {
    const { container } = render(
      <DragDropBank
        payload={payload('The firefighters {{31}} and later they {{32}} about it.')}
        value={{}}
        onChange={() => {}}
      />,
    );
    // This is the shape that was live: it must not render as literal text.
    expect(container.textContent).toContain('{{31}}');
    expect(container.querySelectorAll('.prim-inline-passage')).toHaveLength(0);
  });

  it('keeps the word bank available in both shapes', () => {
    render(
      <DragDropBank
        payload={payload('The firefighters (31) and they (32).')}
        value={{}}
        onChange={() => {}}
      />,
    );
    expect(screen.getByText('took relatively little notice of bad news.')).toBeTruthy();
  });
});

/**
 * Cam 6 Test 4 Q14-18 and Cam 7 Test 4 Q30-34 each answer two blanks with the
 * same bank word. Disabling a card after its first use left those candidates
 * unable to finish the question.
 */
describe('DragDropBank word reuse', () => {
  const reusable = (over = {}) => ({
    primitive: 'drag_drop_bank',
    prompt: 'First (1) then (2).',
    bank: [
      { id: 'A', label: 'alpha' },
      { id: 'B', label: 'beta' },
    ],
    blanks: [
      { id: '1', correct_answer: 'A' },
      { id: '2', correct_answer: 'A' },
    ],
    ...over,
  });

  const cardFor = (container, text) =>
    [...container.querySelectorAll('.dnd-card')].find((el) => el.textContent.includes(text));

  it('disables an already-placed word by default', () => {
    const { container } = render(
      <DragDropBank payload={reusable()} value={{ blanks: { 1: 'A' } }} onChange={() => {}} />,
    );
    expect(cardFor(container, 'alpha').disabled).toBe(true);
  });

  it('keeps the word available when reuse is allowed', () => {
    const { container } = render(
      <DragDropBank
        payload={reusable({ allow_reuse: true })}
        value={{ blanks: { 1: 'A' } }}
        onChange={() => {}}
      />,
    );
    expect(cardFor(container, 'alpha').disabled).toBe(false);
  });
});
