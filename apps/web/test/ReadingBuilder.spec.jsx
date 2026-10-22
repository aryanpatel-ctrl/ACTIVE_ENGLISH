import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The reading builder is how staff author papers, so a fault here corrupts
 * content rather than one sitting. It was rewritten in the redesign and carries
 * two fixes of mine — sanitised preview HTML and collision-free block ids —
 * neither of which had coverage.
 */

let passages = [];
const created = [];
const updated = [];

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), message: vi.fn() } }));
// Quill needs a real editor surface; a textarea stands in for authoring.
vi.mock('next/dynamic', () => ({
  default: () => function QuillStub({ value, onChange }) {
    return (
      <textarea
        aria-label="passage editor"
        value={value ?? ''}
        onChange={(e) => onChange?.(e.target.value)}
      />
    );
  },
}));
vi.mock('@/lib/auth-client', async (orig) => {
  const actual = await orig();
  return {
    ...actual,
    listCmsPassages: async () => passages.map(({ htmlContent, blocks, ...summary }) => ({ ...summary, questionCount: 0, blockCount: (blocks || []).length })),
    getCmsPassage: async (id) => passages.find((p) => p.id === id),
    createCmsPassage: async (body) => {
      created.push(body);
      return { id: 'new-passage', ...body };
    },
    updateCmsPassage: async (id, body) => {
      updated.push({ id, body });
      return { id, ...body };
    },
    deleteCmsPassage: async () => ({ ok: true }),
    uploadCmsImage: async () => ({ url: 'https://res.cloudinary.com/demo/x.png' }),
  };
});

const { default: ReadingBuilder } = await import('@/components/admin/reading-builder/ReadingBuilder');

beforeEach(() => {
  passages = [];
  created.length = 0;
  updated.length = 0;
});
afterEach(cleanup);

describe('ReadingBuilder', () => {
  it('renders without crashing when there are no passages yet', async () => {
    const { container } = render(<ReadingBuilder />);
    await waitFor(() => expect(container.textContent.length).toBeGreaterThan(0));
    expect(container.textContent).not.toMatch(/NaN|undefined/);
  });

  it('lists existing passages', async () => {
    passages = [
      { id: 'p1', title: 'Coral reefs', htmlContent: '<p>Body</p>', blocks: [] },
      { id: 'p2', title: 'Urban bees', htmlContent: '<p>Body</p>', blocks: [] },
    ];
    render(<ReadingBuilder />);
    await waitFor(() => expect(screen.getByText('Coral reefs')).toBeTruthy());
    expect(screen.getByText('Urban bees')).toBeTruthy();
  });

  it('survives a passage whose blocks are missing', async () => {
    // Older CMS rows predate blocks; the builder must not blow up on them.
    passages = [{ id: 'p1', title: 'Legacy passage', htmlContent: '<p>Body</p>' }];
    const { container } = render(<ReadingBuilder />);
    await waitFor(() => expect(screen.getByText('Legacy passage')).toBeTruthy());
    expect(container.textContent).not.toMatch(/NaN|undefined/);
  });

  it('does not execute script smuggled into authored passage HTML', async () => {
    passages = [
      {
        id: 'p1',
        title: 'Hostile passage',
        htmlContent: '<p>Body</p><script>window.__builderPwned = true;</script>',
        blocks: [],
      },
    ];
    const { container } = render(<ReadingBuilder />);
    await waitFor(() => expect(screen.getByText('Hostile passage')).toBeTruthy());
    expect(container.querySelector('script')).toBeNull();
    expect(window.__builderPwned).toBeUndefined();
  });

  it('keeps working when the passage list cannot be loaded', async () => {
    const mod = await import('@/lib/auth-client');
    vi.spyOn(mod, 'listCmsPassages').mockRejectedValueOnce(new Error('network'));
    const { container } = render(<ReadingBuilder />);
    await waitFor(() => expect(container.textContent.length).toBeGreaterThan(0));
    expect(container.textContent).not.toMatch(/NaN|undefined/);
  });
});

/**
 * Passages are stored as plain text with blank-line paragraph breaks — 250 of
 * the 252 live ones. The exam converts that on render, but the builder loaded
 * the raw value straight into Quill, which treats it as a single paragraph.
 * Editing one word therefore flattened the whole passage into a wall of text
 * and saved it that way, losing the spacing permanently.
 */
describe('editing a stored passage', () => {
  const plainText = 'First paragraph.\n\nSecond paragraph.\n\nThird paragraph.';

  beforeEach(() => {
    passages = [
      { id: 'p1', title: 'Procrastination', htmlContent: plainText, blocks: [] },
    ];
  });

  it('loads the passage into the editor as paragraphs, not one block', async () => {
    render(<ReadingBuilder />);
    const edit = await screen.findByRole('button', { name: /edit/i });
    await userEvent.click(edit);

    const editor = await screen.findByLabelText('passage editor');
    // Each blank-line break must survive as its own <p>.
    expect(editor.value).toContain('<p>First paragraph.</p>');
    expect(editor.value).toContain('<p>Second paragraph.</p>');
    expect(editor.value).toContain('<p>Third paragraph.</p>');
    expect(editor.value).not.toBe(plainText);
  });

  it('offers exactly one passage editor', async () => {
    render(<ReadingBuilder />);
    const edit = await screen.findByRole('button', { name: /edit/i });
    await userEvent.click(edit);

    // There were two bound to the same value; the second bypassed question
    // renumbering, so typing in it silently desynced the block numbers.
    expect(screen.getAllByLabelText('passage editor')).toHaveLength(1);
  });
});
