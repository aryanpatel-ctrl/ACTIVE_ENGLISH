import { describe, expect, it, vi, beforeEach } from 'vitest';

const uploadCmsImage = vi.fn();
const toastInfo = vi.fn();
const toastError = vi.fn();
const toastSuccess = vi.fn();

vi.mock('sonner', () => ({
  toast: { info: (...a) => toastInfo(...a), error: (...a) => toastError(...a), success: (...a) => toastSuccess(...a) },
}));
vi.mock('@/lib/auth-client', async (orig) => ({
  ...(await orig()),
  uploadCmsImage: (...a) => uploadCmsImage(...a),
}));

const { QUILL_MODULES } = await import('@/lib/quill-modules');

/** Run the toolbar's image handler and hand back the fake input it created. */
function invokeImageHandler() {
  const quill = { getSelection: () => ({ index: 3 }), insertEmbed: vi.fn() };
  let created;
  const realCreate = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag) => {
    const el = realCreate(tag);
    if (tag === 'input') { el.click = vi.fn(); created = el; }
    return el;
  });

  QUILL_MODULES.toolbar.handlers.image.call({ quill });
  document.createElement.mockRestore();
  return { input: created, quill };
}

beforeEach(() => {
  uploadCmsImage.mockReset();
  toastInfo.mockReset();
  toastError.mockReset();
  toastSuccess.mockReset();
});

describe('shared Quill toolbar', () => {
  it('offers an image button, which the listening builder previously lacked', () => {
    const flat = QUILL_MODULES.toolbar.container.flat(Infinity);
    expect(flat).toContain('image');
  });

  it('offers a table button and inserts a table via the table module', () => {
    const flat = QUILL_MODULES.toolbar.container.flat(Infinity);
    expect(flat).toContain('table');
    expect(QUILL_MODULES.table).toBe(true);

    const insertTable = vi.fn();
    const quill = { getModule: vi.fn().mockReturnValue({ insertTable }) };
    QUILL_MODULES.toolbar.handlers.table.call({ quill });
    expect(quill.getModule).toHaveBeenCalledWith('table');
    expect(insertTable).toHaveBeenCalledWith(3, 3);
  });

  it('accepts only image types', () => {
    const { input } = invokeImageHandler();
    expect(input.getAttribute('accept')).toMatch(/^image\//);
  });

  it('uploads the chosen file and embeds the returned URL', async () => {
    uploadCmsImage.mockResolvedValue({ url: 'https://res.cloudinary.com/demo/x.png' });
    const { input, quill } = invokeImageHandler();

    const file = new File(['x'], 'diagram.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [file] });
    await input.onchange();

    expect(uploadCmsImage).toHaveBeenCalledWith(file);
    expect(quill.insertEmbed).toHaveBeenCalledWith(3, 'image', 'https://res.cloudinary.com/demo/x.png');
  });

  it('does nothing when the file dialog is cancelled', async () => {
    const { input, quill } = invokeImageHandler();
    // The original read input.files[0].type unguarded and threw here.
    Object.defineProperty(input, 'files', { value: [] });
    await input.onchange();

    expect(uploadCmsImage).not.toHaveBeenCalled();
    expect(quill.insertEmbed).not.toHaveBeenCalled();
  });

  it('ignores a non-image file', async () => {
    const { input } = invokeImageHandler();
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'notes.pdf', { type: 'application/pdf' })],
    });
    await input.onchange();
    expect(uploadCmsImage).not.toHaveBeenCalled();
  });

  it('reports a failed upload instead of embedding nothing silently', async () => {
    uploadCmsImage.mockRejectedValue(new Error('Cloudinary rejected the file'));
    const { input, quill } = invokeImageHandler();
    Object.defineProperty(input, 'files', {
      value: [new File(['x'], 'a.png', { type: 'image/png' })],
    });
    await input.onchange();

    expect(toastError).toHaveBeenCalledWith('Cloudinary rejected the file');
    expect(quill.insertEmbed).not.toHaveBeenCalled();
  });
});
