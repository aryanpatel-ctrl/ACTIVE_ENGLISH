import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Students filter practice material by where it came from — Cambridge, then
 * Cambridge 15. That lives on the paper, not the passage: a paper is the unit a
 * student picks and the unit that has a single source, and every passage today
 * belongs to exactly one paper, so a passage-level field would repeat the same
 * value three times with three chances to drift.
 */
let published = [];
let passages = [];

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), message: vi.fn() } }));
vi.mock('@/lib/auth-client', async (orig) => {
  const actual = await orig();
  return {
    ...actual,
    listCmsPassages: async () => passages,
    publishCmsPaper: async (payload) => {
      published.push(payload);
      return { title: payload.title, questionCount: 40 };
    },
  };
});

const { default: PaperAssembler } = await import(
  '@/components/admin/reading-builder/PaperAssembler'
);

const passage = (id, n) => ({
  id,
  title: `Passage ${n}`,
  blocks: [
    {
      id: `b-${id}`,
      type: 'TrueFalseNotGiven',
      config: {
        questions: Array.from({ length: 13 + (n === 1 ? 1 : 0) }, (_, i) => ({
          number: i + 1,
          prompt: `q${i + 1}`,
          answer: 'TRUE',
        })),
      },
    },
  ],
});

beforeEach(() => {
  published = [];
  passages = [passage('p1', 1), passage('p2', 2), passage('p3', 3)];
});
afterEach(cleanup);

describe('PaperAssembler source fields', () => {
  it('offers a source and a volume alongside the title', async () => {
    render(<PaperAssembler />);
    expect(await screen.findByLabelText('Source')).toBeTruthy();
    expect(screen.getByLabelText('Volume')).toBeTruthy();
  });

  it('defaults the source to Cambridge, since that is the whole library today', async () => {
    render(<PaperAssembler />);
    expect((await screen.findByLabelText('Source')).value).toBe('Cambridge');
  });

  it('sends source and volume when publishing', async () => {
    render(<PaperAssembler />);
    const volume = await screen.findByLabelText('Volume');
    await userEvent.type(volume, '15');

    for (const name of ['Passage 1', 'Passage 2', 'Passage 3']) {
      const row = await screen.findByText(name);
      await userEvent.click(row);
    }

    const publish = await screen.findByRole('button', { name: /publish/i });
    await userEvent.click(publish);

    await waitFor(() => expect(published).toHaveLength(1));
    expect(published[0].source).toBe('Cambridge');
    expect(published[0].sourceVolume).toBe(15);
  });

  it('omits the volume rather than sending an empty value', async () => {
    render(<PaperAssembler />);
    for (const name of ['Passage 1', 'Passage 2', 'Passage 3']) {
      await userEvent.click(await screen.findByText(name));
    }
    await userEvent.click(await screen.findByRole('button', { name: /publish/i }));

    await waitFor(() => expect(published).toHaveLength(1));
    expect(published[0]).not.toHaveProperty('sourceVolume');
  });
});
