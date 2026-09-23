'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileEdit,
  Hash,
  LayoutTemplate,
  ListPlus,
  PenTool,
  Plus,
  PlusCircle,
  Search,
  Trash2,
} from 'lucide-react';
import {
  countCmsQuestions,
  defaultCmsBlockConfig,
  renumberCmsBlocks,
  renumberCmsBlocksWithPassage,
} from '@ielts/shared';
import {
  createCmsPassage,
  deleteCmsPassage,
  listCmsPassages,
  updateCmsPassage,
  uploadCmsImage,

} from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import ReadingBuilderForms from './ReadingBuilderForms';
import CmsBlockPreview from './CmsBlockPreview';
import 'react-quill-new/dist/quill.snow.css';
import { sanitizeHtml } from '@/lib/sanitize-html';

const ReactQuill = dynamic(() => import('react-quill-new'), { ssr: false });
const QUILL_MODULES = {
  toolbar: {
    container: [['bold', 'italic'], ['image']],
    handlers: {
      image: function () {
        const input = document.createElement('input');
        input.setAttribute('type', 'file');
        input.setAttribute('accept', 'image/jpeg,image/png,image/webp,image/gif');
        input.click();

        input.onchange = async () => {
          const file = input.files[0];
          if (/^image\//.test(file.type)) {
            toast.info('Uploading image...');
            try {
              const uploaded = await uploadCmsImage(file);
              const range = this.quill.getSelection(true);
              this.quill.insertEmbed(range.index, 'image', uploaded.url);
              toast.success('Image uploaded');
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Could not upload image');
            }
          }
        };
      },
    },
  },
};

const SLASH_OPTIONS = [
  { label: 'True / False / Not Given', type: 'TrueFalseNotGiven' },
  { label: 'Yes / No / Not Given', type: 'YesNoNotGiven' },
  { label: 'Multiple Choice', type: 'MultipleChoice' },
  { label: 'Checkbox Multiple Choice', type: 'CheckboxMultipleChoice' },
  { label: 'Matching Table', type: 'MatchingTable' },
  { label: 'Headings List', type: 'HeadingsList' },
  { label: 'Table Completion', type: 'TableCompletion' },
  { label: 'Fill In The Blanks', type: 'FillInTheBlanks' },
  { label: 'Drag & Drop Summary', type: 'DragAndDropSummary' },
];

export default function ReadingBuilder() {
  const [view, setView] = useState('list');
  const [passages, setPassages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [editingPassageId, setEditingPassageId] = useState(null);
  const [passageTitle, setPassageTitle] = useState('');
  const [passageHtml, setPassageHtml] = useState('');
  const [blocks, setBlocks] = useState([]);
  const [slashQuery, setSlashQuery] = useState('');
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await listCmsPassages();
      setPassages(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load passages');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch / prop sync, tracked for the exam-shell refactor
    if (view === 'list') void load();
  }, [view]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return passages;
    return passages.filter((p) => p.title?.toLowerCase().includes(q));
  }, [passages, searchQuery]);

  const totalPages = Math.ceil(filtered.length / rowsPerPage) || 1;
  const paginated = filtered.slice((page - 1) * rowsPerPage, page * rowsPerPage);
  const totalQuestions = countCmsQuestions(blocks);

  const startNew = () => {
    setEditingPassageId(null);
    setPassageTitle('');
    setPassageHtml('<p>Enter your passage text here...</p>');
    setBlocks([]);
    setView('editor');
  };

  const startEdit = (passage) => {
    setEditingPassageId(passage.id);
    setPassageTitle(passage.title || '');
    setPassageHtml(passage.htmlContent || '');
    setBlocks(Array.isArray(passage.blocks) ? passage.blocks : []);
    setView('editor');
  };

  const renumberAndSet = (nextBlocks, htmlOverride = passageHtml) => {
    const { blocks: newBlocks, passageHtml: newHtml } = renumberCmsBlocksWithPassage(
      nextBlocks,
      htmlOverride
    );
    setBlocks(newBlocks);
    if (newHtml !== passageHtml) setPassageHtml(newHtml);
    return { newBlocks, newHtml };
  };

  const addBlock = (type) => {
    if (countCmsQuestions(blocks) >= 15) {
      toast.error('A passage cannot have more than 15 questions.');
      return;
    }
    const next = [
      ...blocks,
      // eslint-disable-next-line react-hooks/purity -- tracked for the exam-shell refactor
      { id: `block-${Date.now()}`, type, config: defaultCmsBlockConfig(type) },
    ];
    renumberAndSet(next);
  };

  const updateBlockConfig = (index, config) => {
    const next = [...blocks];
    next[index] = { ...next[index], config };
    const nextTotal = countCmsQuestions(next);
    if (nextTotal > 15 && nextTotal > totalQuestions) {
      toast.error('A passage cannot have more than 15 questions.');
      return;
    }
    renumberAndSet(next);
  };

  const removeBlock = (id) => {
    renumberAndSet(blocks.filter((b) => b.id !== id));
  };

  const moveBlock = (index, direction) => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    renumberAndSet(next);
  };

  const savePassage = async () => {
    if (!passageTitle.trim()) {
      toast.error('Give the passage a title.');
      return;
    }
    setSaving(true);
    try {
      const { newBlocks, newHtml } = renumberAndSet(blocks);
      const payload = {
        title: passageTitle.trim(),
        htmlContent: newHtml,
        blocks: newBlocks,
      };
      if (editingPassageId) {
        await updateCmsPassage(editingPassageId, payload);
        toast.success('Passage updated');
      } else {
        const created = await createCmsPassage(payload);
        setEditingPassageId(created.id);
        toast.success('Passage saved');
      }
      setShowPreview(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save passage');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this passage?')) return;
    try {
      await deleteCmsPassage(id);
      setPassages((prev) => prev.filter((p) => p.id !== id));
      toast.success('Passage deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete passage');
    }
  };

  if (view === 'list') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">Reading</p>
            <h1 className="text-3xl font-semibold tracking-[-0.04em]">Builder</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Author one IELTS reading passage at a time (max 15 questions). Assemble three passages
              into a 40-question paper when they are ready.
            </p>
          </div>
          <Button type="button" onClick={startNew}>
            <Plus /> Add reading passage
          </Button>
        </div>

        <Card className="overflow-hidden">
          <div className="border-b border-border p-4">
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search passages…"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-border bg-secondary/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Questions</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  [1, 2, 3].map((row) => (
                    <tr key={row}>
                      <td colSpan="4" className="px-4 py-3">
                        <Skeleton className="h-11" />
                      </td>
                    </tr>
                  ))
                ) : paginated.length ? (
                  paginated.map((p) => (
                    <tr key={p.id} className="hover:bg-secondary/35">
                      <td className="px-4 py-3 font-semibold">{p.title}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {countCmsQuestions(p.blocks || [])} questions · {p.blocks?.length || 0} blocks {p._count?.sections ? ` · Used in ${p._count.sections} papers` : ''}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Button type="button" variant="ghost" size="icon" onClick={() => startEdit(p)}>
                            <FileEdit />
                            <span className="sr-only">Edit</span>
                          </Button>
                          <Button type="button" variant="ghost" size="icon" onClick={() => handleDelete(p.id)}>
                            <Trash2 />
                            <span className="sr-only">Delete</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="4" className="px-6 py-16 text-center text-muted-foreground">
                      {searchQuery ? 'No passages match your search.' : 'No passages yet. Add a reading passage to start.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-border px-4 py-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>Show</span>
              <select
                className="h-8 rounded-md border border-input bg-white px-2 text-sm"
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
              >
                {[5, 10, 20, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="icon" disabled={page <= 1} onClick={() => setPage((v) => v - 1)}>
                <ChevronLeft />
              </Button>
              <span className="text-xs text-muted-foreground">
                {page} / {totalPages}
              </span>
              <Button
                variant="secondary"
                size="icon"
                disabled={page >= totalPages}
                onClick={() => setPage((v) => v + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const slashMatches = SLASH_OPTIONS.filter((o) =>
    o.label.toLowerCase().includes(slashQuery.replace(/^\//, '').toLowerCase()),
  );

  const renderPreviewHtml = () => {
    let previewHtml = passageHtml;
    try {
      previewHtml = previewHtml.replace(/\{\{([^}]+)\}\}/g, (_match, rawId) => {
        const displayNum = String(rawId).replace(/[^0-9]/g, '') || rawId;
        
        const escapeHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        
        return `
          <span class="ielts-reading-question-item headings-drop-zone-wrapper" style="display:block; margin-bottom: 0px; margin-top: 16px; width: 100%;">
            <span class="options-drop-zone dnd-zone" data-dnd-group="preview" style="width: 100%; display: flex; margin: 0; padding: 8px; box-sizing: border-box;">
              <strong class="ielts-reading-question-number">${escapeHtml(displayNum)}</strong>
              <span class="dnd-drop-placeholder" style="flex: 1;">Drop heading here</span>
              <span class="dnd-drop-value" style="display: none; flex: 1;"></span>
            </span>
          </span>
        `;
      });

      // Strip <p> bottom margins just like in CBT runner
      previewHtml = previewHtml.replace(
        /<p>\s*(<span class="ielts-reading-question-item headings-drop-zone-wrapper"[\s\S]*?<\/span>)\s*<\/p>/gi,
        '<p style="margin-bottom: 0px;">$1</p>'
      );
    } catch (e) {
      // ignore
    }
    return previewHtml;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <button
            type="button"
            className="mb-2 text-sm text-muted-foreground hover:text-foreground"
            onClick={() => setView('list')}
          >
            ← Back to passages
          </button>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">Reading passage editor</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {totalQuestions} / 15 questions · Type / below to add a block
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={() => renumberAndSet(blocks)}>
            <Hash /> Auto-number
          </Button>
          <Button type="button" onClick={() => setShowPreview(true)}>
            Save & preview
          </Button>
        </div>
      </div>

      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2 font-semibold">
          <BookOpen className="size-4 text-primary" />
          1. Reading passage
        </div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Module title
        </label>
        <Input
          className="mb-4"
          value={passageTitle}
          onChange={(e) => setPassageTitle(e.target.value)}
          placeholder="e.g. Part 1: The History of Tea"
        />
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Passage content
        </label>
        <div className="overflow-hidden rounded-md border border-border bg-white" style={{ height: 420 }}>
          <ReactQuill
            theme="snow"
            value={passageHtml}
            onChange={(val) => {
              if (val !== passageHtml) {
                renumberAndSet(blocks, val);
              }
            }}
            modules={QUILL_MODULES}
            style={{ height: 370 }}
          />
        </div>
      </Card>

      <Card className="p-5">
        <div className="mb-4 flex items-center gap-2 font-semibold">
          <LayoutTemplate className="size-4 text-primary" />
          2. Question blocks
        </div>

        {blocks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border py-12 text-center">
            <ListPlus className="mx-auto mb-2 size-7 text-muted-foreground" />
            <p className="font-medium">No blocks yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Type / in the command bar to add a question type.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {blocks.map((block, index) => (
              <div key={block.id} className="overflow-hidden rounded-xl border border-border">
                <div className="flex items-center justify-between border-b border-border bg-secondary/50 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex flex-col">
                      <button type="button" disabled={index === 0} onClick={() => moveBlock(index, 'up')}>
                        <ArrowUp className="size-3.5 text-muted-foreground" />
                      </button>
                      <button
                        type="button"
                        disabled={index === blocks.length - 1}
                        onClick={() => moveBlock(index, 'down')}
                      >
                        <ArrowDown className="size-3.5 text-muted-foreground" />
                      </button>
                    </div>
                    <span className="rounded border border-border bg-white px-2 py-0.5 text-xs font-bold">
                      {index + 1}
                    </span>
                    <strong className="text-sm">{block.type.replace(/([A-Z])/g, ' $1').trim()}</strong>
                  </div>
                  <button type="button" onClick={() => removeBlock(block.id)} className="text-muted-foreground hover:text-destructive">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <div className="p-4">
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Instruction text
                  </label>
                  <Input
                    className="mb-2"
                    value={block.config?.instruction || ''}
                    onChange={(e) => updateBlockConfig(index, { ...block.config, instruction: e.target.value })}
                  />
                  <ReadingBuilderForms
                    block={block}
                    onChange={(config) => updateBlockConfig(index, config)}
                    passageHtml={passageHtml}
                  />
                  <CmsBlockPreview block={block} />
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="relative mt-5">
          <div className="flex items-center rounded-xl border border-border bg-secondary/40 px-4">
            <PlusCircle className="mr-2 size-5 text-muted-foreground" />
            <input
              className="h-12 w-full bg-transparent text-sm outline-none"
              placeholder="Type '/' to append a question block"
              value={slashQuery}
              onChange={(e) => {
                setSlashQuery(e.target.value);
                setSlashMenuOpen(e.target.value.startsWith('/'));
              }}
            />
          </div>
          {slashMenuOpen ? (
            <div className="absolute bottom-[110%] left-0 z-20 w-80 overflow-hidden rounded-xl border border-border bg-white shadow-sm">
              <div className="bg-secondary/60 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Available blocks
              </div>
              {slashMatches.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-accent"
                  onClick={() => {
                    addBlock(opt.type);
                    setSlashQuery('');
                    setSlashMenuOpen(false);
                  }}
                >
                  <PenTool className="size-4" />
                  <span className="text-sm font-semibold">{opt.label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </Card>

      {showPreview ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white">
            <div className="flex items-center justify-between border-b border-border bg-secondary/50 px-6 py-4">
              <div>
                <h2 className="text-xl font-bold">Test runner preview</h2>
                <p className="text-sm text-muted-foreground">Passage left, questions right — same split students sit.</p>
              </div>
              <button type="button" className="text-2xl" onClick={() => setShowPreview(false)}>
                ×
              </button>
            </div>
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <div className="w-1/2 overflow-y-auto border-r border-border p-8">
                <h2 className="mb-6 text-2xl font-bold">{passageTitle || 'Untitled passage'}</h2>
                <div
                  className="ielts-passage-content prose max-w-none"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(renderPreviewHtml()) }}
                />
              </div>
              <div className="w-1/2 overflow-y-auto bg-secondary/30 p-8">
                {blocks.length ? (
                  blocks.map((block) => (
                    <div key={block.id} className="mb-6 rounded-lg border border-border bg-white p-4">
                      <CmsBlockPreview block={block} />
                    </div>
                  ))
                ) : (
                  <p className="py-12 text-center text-muted-foreground">No questions added yet.</p>
                )}
              </div>
            </div>
            <div className="flex justify-end border-t border-border bg-secondary/50 px-6 py-4">
              <Button type="button" onClick={savePassage} disabled={saving}>
                {saving ? 'Saving…' : 'Confirm & save passage'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
