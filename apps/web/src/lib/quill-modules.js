import { toast } from 'sonner';
import { uploadCmsImage } from '@/lib/auth-client';

/**
 * Toolbar config shared by every CMS rich-text editor.
 *
 * This lived only in the reading builder, so an author writing a listening
 * question had no way to insert an image at all — which IELTS listening needs
 * for map, plan and diagram labelling. Defining it once means a change here
 * reaches every builder instead of one of them.
 *
 * `this` is the Quill toolbar module, so the handler must stay a function
 * expression rather than an arrow.
 */
function insertTable() {
  const tableModule = this.quill?.getModule?.('table');
  if (tableModule) tableModule.insertTable(3, 3);
}

/** Without the image button, for editors where a picture has no place (the writing prompt text). */
export const QUILL_MODULES_NO_IMAGE = {
  table: true,
  toolbar: {
    container: [['bold', 'italic', 'underline'], [{ list: 'ordered' }, { list: 'bullet' }], ['table'], ['clean']],
    handlers: { table: insertTable },
  },
};

export const QUILL_MODULES = {
  table: true,
  toolbar: {
    container: [
      ['bold', 'italic', 'underline'],
      [{ list: 'ordered' }, { list: 'bullet' }],
      ['image', 'table'],
      ['clean'],
    ],
    handlers: {
      table: function handleTableInsert() {
        const tableModule = this.quill?.getModule?.('table');
        if (tableModule) {
          tableModule.insertTable(3, 3);
        }
      },
      image: function handleImageUpload() {
        const input = document.createElement('input');
        input.setAttribute('type', 'file');
        input.setAttribute('accept', 'image/jpeg,image/png,image/webp,image/gif');
        input.click();

        input.onchange = async () => {
          // Cancelling the file dialog leaves files empty; reading it blindly
          // threw before this guard.
          const file = input.files?.[0];
          if (!file || !/^image\//.test(file.type)) return;

          toast.info('Uploading image...');
          try {
            const uploaded = await uploadCmsImage(file);
            const range = this.quill.getSelection(true);
            this.quill.insertEmbed(range.index, 'image', uploaded.url);
            toast.success('Image uploaded');
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not upload image');
          }
        };
      },
    },
  },
};
