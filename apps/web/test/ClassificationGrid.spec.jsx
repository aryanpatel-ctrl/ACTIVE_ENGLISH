import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import ClassificationGrid from '@/components/exam/primitives/ClassificationGrid';

afterEach(cleanup);

const payload = (over = {}) => ({
  primitive: 'classification_grid',
  instructions: 'Match each diagram to the type of movement.',
  categories: [
    { id: 'A', label: 'steady spinning' },
    { id: 'C', label: 'rapid spinning' },
  ],
  items: [
    { id: '30', label: 'Question 30' },
    { id: '31', label: 'Question 31' },
  ],
  ...over,
});

/**
 * Cam 4 Test 1 Q30-32 asks the candidate to match three wheel diagrams to a
 * type of movement. Without the figure the question cannot be answered at all,
 * so the grid has to be able to carry one.
 */
describe('ClassificationGrid figure', () => {
  it('renders no figure when the payload has no image', () => {
    render(<ClassificationGrid payload={payload()} value={{}} onChange={() => {}} />);
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('renders the figure above the grid when the payload carries one', () => {
    render(
      <ClassificationGrid
        payload={payload({
          image_url: 'https://res.cloudinary.com/demo/image/upload/v1/wheels.webp',
          image_alt: 'Three wheel diagrams',
        })}
        value={{}}
        onChange={() => {}}
      />,
    );
    const img = screen.getByRole('img');
    expect(img.getAttribute('src')).toBe(
      'https://res.cloudinary.com/demo/image/upload/v1/wheels.webp',
    );
    expect(img.getAttribute('alt')).toBe('Three wheel diagrams');
  });

  it('falls back to a descriptive alt when none is given', () => {
    render(
      <ClassificationGrid
        payload={payload({ image_url: 'https://res.cloudinary.com/demo/x.webp' })}
        value={{}}
        onChange={() => {}}
      />,
    );
    expect(screen.getByRole('img').getAttribute('alt')).toBe('Figure for this question');
  });

  it('still renders every question row alongside the figure', () => {
    render(
      <ClassificationGrid
        payload={payload({ image_url: 'https://res.cloudinary.com/demo/x.webp' })}
        value={{}}
        onChange={() => {}}
      />,
    );
    expect(screen.getAllByRole('radio')).toHaveLength(4); // 2 items x 2 categories
  });
});
