import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Same role as the reading builder, plus audio: a listening part is unusable
 * without its recording, so the states around a missing or failed upload matter
 * more here than anywhere else in the admin portal.
 */

let parts = [];
const uploaded = [];

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), message: vi.fn() } }));
vi.mock('@/lib/compress-audio', () => ({
  compressAudioToMp3: async (file) => file,
}));
vi.mock('@/lib/auth-client', async (orig) => {
  const actual = await orig();
  return {
    ...actual,
    listCmsListeningParts: async () => parts.map(({ blocks, ...summary }) => ({ ...summary, questionCount: 0, blockCount: (blocks || []).length })),
    getCmsListeningPart: async (id) => parts.find((p) => p.id === id),
    createCmsListeningPart: async (body) => ({ id: 'new-part', ...body }),
    updateCmsListeningPart: async (id, body) => ({ id, ...body }),
    deleteCmsListeningPart: async () => ({ ok: true }),
    uploadCmsAudio: async (file) => {
      uploaded.push(file);
      return { url: 'https://res.cloudinary.com/demo/audio.mp3' };
    },
  };
});

const { default: ListeningBuilder } = await import('@/components/admin/listening-builder/ListeningBuilder');

beforeEach(() => {
  parts = [];
  uploaded.length = 0;
});
afterEach(cleanup);

describe('ListeningBuilder', () => {
  it('renders without crashing when there are no parts yet', async () => {
    const { container } = render(<ListeningBuilder />);
    await waitFor(() => expect(container.textContent.length).toBeGreaterThan(0));
    expect(container.textContent).not.toMatch(/NaN|undefined/);
  });

  it('lists existing listening parts', async () => {
    parts = [
      { id: 'l1', title: 'Part 1 - Library tour', audioUrl: 'https://cdn/a.mp3', blocks: [] },
      { id: 'l2', title: 'Part 2 - Lecture', audioUrl: 'https://cdn/b.mp3', blocks: [] },
    ];
    render(<ListeningBuilder />);
    await waitFor(() => expect(screen.getByText(/Library tour/)).toBeTruthy());
    expect(screen.getByText(/Lecture/)).toBeTruthy();
  });

  it('still lists a part that has no audio yet', async () => {
    // A part authored before its recording is uploaded must remain editable,
    // not disappear or break the list.
    parts = [{ id: 'l1', title: 'Part 1 - Awaiting audio', audioUrl: null, blocks: [] }];
    const { container } = render(<ListeningBuilder />);
    await waitFor(() => expect(screen.getByText(/Awaiting audio/)).toBeTruthy());
    expect(container.textContent).not.toMatch(/NaN|undefined/);
  });

  it('survives a part whose blocks are missing', async () => {
    parts = [{ id: 'l1', title: 'Legacy part', audioUrl: 'https://cdn/a.mp3' }];
    const { container } = render(<ListeningBuilder />);
    await waitFor(() => expect(screen.getByText(/Legacy part/)).toBeTruthy());
    expect(container.textContent).not.toMatch(/NaN|undefined/);
  });

  it('keeps working when the parts list cannot be loaded', async () => {
    const mod = await import('@/lib/auth-client');
    vi.spyOn(mod, 'listCmsListeningParts').mockRejectedValueOnce(new Error('network'));
    const { container } = render(<ListeningBuilder />);
    await waitFor(() => expect(container.textContent.length).toBeGreaterThan(0));
    expect(container.textContent).not.toMatch(/NaN|undefined/);
  });
});
