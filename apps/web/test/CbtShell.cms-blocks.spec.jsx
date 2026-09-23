import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import CbtShell from '@/components/exam/CbtShell';

/**
 * A CMS-authored part carries its questions as blocks. The shell must convert
 * them, because that conversion is what turns {{q1}} placeholders in the
 * passage into drop zones and a matching-headings block into a drag-and-drop
 * bank.
 *
 * Dropping it does not crash: the placeholders render as literal text and the
 * headings fall back to a static radio grid. That is exactly what happened
 * when this shell was built from the listening layout, which never had the
 * conversion. Hence this test.
 */
const headings = [
  { id: 'i', text: 'Tried and tested solutions' },
  { id: 'ii', text: 'Cooperation beneath the waves' },
  { id: 'iii', text: 'Working to lessen the problems' },
];

const sections = [
  {
    id: 's1',
    orderIndex: 1,
    title: 'Coral reefs',
    cmsPassage: {
      htmlContent: '<p>{{q1}}</p><p>A. Conservationists have...</p><p>{{q2}}</p><p>B. Corals are...</p>',
      blocks: [
        {
          id: 'b1',
          type: 'HeadingsList',
          config: {
            instruction: 'Drag the headings to the correct paragraphs.',
            options: headings,
            passageBlanks: ['q1', 'q2'],
            correctAnswers: { q1: 'i', q2: 'ii' },
          },
        },
      ],
    },
  },
];

afterEach(cleanup);

describe('CbtShell CMS block conversion', () => {
  it('does not leave {{q1}} placeholders as literal text in the passage', () => {
    const { container } = render(
      <CbtShell sections={sections} questions={[]} skill="reading" />,
    );
    expect(container.textContent).not.toMatch(/\{\{q1\}\}/);
    expect(container.textContent).not.toMatch(/\{\{q2\}\}/);
  });

  it('renders the authored headings from the block', () => {
    const { container } = render(
      <CbtShell sections={sections} questions={[]} skill="reading" />,
    );
    expect(container.textContent).toMatch(/Tried and tested solutions/);
    expect(container.textContent).toMatch(/Cooperation beneath the waves/);
  });

  it('does not duplicate the heading options', () => {
    const { container } = render(
      <CbtShell sections={sections} questions={[]} skill="reading" />,
    );
    // The static-grid fallback repeated every option, which also produced
    // React duplicate-key warnings.
    const occurrences = (container.textContent.match(/Tried and tested solutions/g) || []).length;
    expect(occurrences).toBeLessThanOrEqual(1);
  });
});
