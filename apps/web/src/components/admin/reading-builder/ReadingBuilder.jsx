'use client';

import { useEffect, useMemo, useState } from 'react';
import { useDraftGuard } from '@/hooks/useDraftGuard';
import DraftBanner from '@/components/admin/DraftBanner';
import dynamic from 'next/dynamic';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileEdit,
  Hash,
  Layers,
  Plus,
  PlusCircle,
  Save,
  Search,
  Trash2,
  X,
  ListFilter,
  CheckCircle2,
  CheckSquare,
  LayoutGrid,
  FileQuestion,
  AlignLeft,
  Table as TableIcon,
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
  getCmsPassage,
  listCmsPassages,
  updateCmsPassage,
  uploadCmsImage,

} from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import ReadingBuilderForms from './ReadingBuilderForms';
import CmsBlockPreview from './CmsBlockPreview';
import 'react-quill-new/dist/quill.snow.css';
import { sanitizeHtml } from '@/lib/sanitize-html';
import { passageToHtml } from '@/components/exam/shell-helpers';
import { nextBlockId } from '@/lib/block-id';

const ReactQuill = dynamic(() => import('react-quill-new'), { ssr: false });
const QUILL_MODULES = {
  table: true,
  toolbar: {
    container: [
      ['bold', 'italic', 'underline'],
      [{ list: 'ordered' }, { list: 'bullet' }],
      ['image', 'table'],
      ['clean'],
    ],
    handlers: {
      table: function () {
        const tableModule = this.quill?.getModule?.('table');
        if (tableModule) {
          tableModule.insertTable(3, 3);
        }
      },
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

const QUESTION_TYPES = [
  {
    type: 'TrueFalseNotGiven',
    label: 'True / False / Not Given',
    desc: 'Factual statement verification based strictly on passage text',
    icon: CheckCircle2,
  },
  {
    type: 'YesNoNotGiven',
    label: 'Yes / No / Not Given',
    desc: 'Author opinion and claim identification',
    icon: CheckCircle2,
  },
  {
    type: 'MultipleChoice',
    label: 'Multiple Choice (Single)',
    desc: 'Select 1 correct option from A, B, C, or D',
    icon: FileQuestion,
  },
  {
    type: 'CheckboxMultipleChoice',
    label: 'Checkbox Multiple Choice',
    desc: 'Select TWO or THREE correct letters (e.g. Choose TWO from A–E)',
    icon: CheckSquare,
  },
  {
    type: 'MatchingTable',
    label: 'Matching Features / People',
    desc: 'Match statements to people, theories, or paragraph letters',
    icon: LayoutGrid,
  },
  {
    type: 'HeadingsList',
    label: 'Matching Headings',
    desc: 'Match Roman numeral headings (i–x) to paragraphs',
    icon: ListFilter,
  },
  {
    type: 'TableCompletion',
    label: 'Table Completion',
    desc: 'Structured spreadsheet table with embedded {{q1}} blanks',
    icon: TableIcon,
  },
  {
    type: 'FillInTheBlanks',
    label: 'Fill In The Blanks (Notes)',
    desc: 'Text or note completion using {{q1}}, {{q2}} placeholder blanks',
    icon: AlignLeft,
  },
  {
    type: 'DragAndDropSummary',
    label: 'Drag & Drop Summary',
    desc: 'Summary completion from a word bank of lettered tokens',
    icon: LayoutGrid,
  },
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
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);

  const guard = useDraftGuard({
    enabled: view === 'editor',
    storageKey: `reading:${editingPassageId ?? 'new'}`,
    value: { title: passageTitle, html: passageHtml, blocks },
  });
  const restoreDraft = () => {
    const saved = guard.restoreDraft();
    if (!saved) return;
    setPassageTitle(saved.title ?? '');
    setPassageHtml(saved.html ?? '');
    setBlocks(Array.isArray(saved.blocks) ? saved.blocks : []);
  };
  const backToList = () => {
    if (guard.confirmLeave()) setView('list');
  };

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
    setPassageHtml('<p>Enter your IELTS academic reading passage text here...</p>');
    setBlocks([]);
    setView('editor');
  };

  // The list only carries a summary; the text and blocks are fetched when one is opened.
  const startEdit = async (summary) => {
    let passage = summary;
    try {
      passage = await getCmsPassage(summary.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open the passage');
      return;
    }
    setEditingPassageId(passage.id);
    setPassageTitle(passage.title || '');
    // Passages are stored as plain text with blank-line paragraph breaks;
    // the exam converts them on render. Quill has no such step, so loading
    // the raw value collapsed every paragraph into one block and saved it
    // that way. Convert on the way in so the editor matches the exam.
    setPassageHtml(passageToHtml(passage.htmlContent || ''));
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
      { id: nextBlockId(), type, config: defaultCmsBlockConfig(type) },
    ];
    renumberAndSet(next);
    setSlashMenuOpen(false);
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
      const savedValue = { title: payload.title, html: newHtml, blocks: newBlocks };
      if (editingPassageId) {
        await updateCmsPassage(editingPassageId, payload);
        guard.markSaved(savedValue);
        toast.success('Passage updated successfully');
      } else {
        const created = await createCmsPassage(payload);
        guard.markSaved(savedValue);
        setEditingPassageId(created.id);
        toast.success('Passage created successfully');
      }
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

  // ── LIST VIEW ──
  if (view === 'list') {
    return (
      <div className="space-y-6">
        {/* ── Top Header ── */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C86D3B]/20 bg-[#FAF7F2] px-2.5 py-0.5 text-[10.5px] font-bold text-[#C86D3B] mb-2">
              <span>◆</span>
              <span>Reading Authoring CMS</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
              Reading Builder
            </h1>
            <p className="mt-1 text-xs text-[#71767d]">
              Author individual IELTS academic reading passages (13–14 questions per passage) and assemble 3 into a complete 40-question test.
            </p>
          </div>

          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
          >
            <Plus className="size-3.5" />
            <span>Add Reading Passage</span>
          </button>
        </div>

        {/* ── Passages Table Card ── */}
        <div className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xs">
          <div className="border-b border-[#f0f1f2] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#71767d]" />
              <input
                type="text"
                placeholder="Search passages by title…"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] pl-9 pr-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="border-b border-[#f0f1f2] bg-[#f8f9fa] text-[10.5px] font-bold uppercase tracking-wider text-[#71767d]">
                <tr>
                  <th className="px-5 py-3.5">Passage Title</th>
                  <th className="px-5 py-3.5">Questions & Blocks</th>
                  <th className="px-5 py-3.5">Paper Usage</th>
                  <th className="px-5 py-3.5">Created Date</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f1f2]">
                {loading ? (
                  [1, 2, 3].map((row) => (
                    <tr key={row}>
                      <td colSpan={5} className="px-5 py-4">
                        <Skeleton className="h-10 rounded-xl bg-[#e5e7eb]" />
                      </td>
                    </tr>
                  ))
                ) : paginated.length ? (
                  paginated.map((p) => (
                    <tr key={p.id} className="hover:bg-[#f8f9fa]/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#f8f9fa] border border-[#e5e7eb] text-[#1f2328]">
                            <BookOpen className="size-4 text-[#565b61]" />
                          </span>
                          <span className="font-bold text-[#1f2328]">{p.title}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-[#71767d] font-semibold">
                        {p.questionCount ?? 0} questions · {p.blockCount ?? 0} blocks
                      </td>
                      <td className="px-5 py-3.5 text-[#71767d]">
                        {p._count?.sections ? (
                          <span className="inline-flex rounded-full bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 text-[10.5px] font-bold">
                            In {p._count.sections} Paper{p._count.sections === 1 ? '' : 's'}
                          </span>
                        ) : (
                          <span className="text-[#71767d]">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-[#71767d]">
                        {p.createdAt ? new Date(p.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f2328] hover:bg-[#f8f9fa] transition-colors"
                          >
                            <FileEdit className="size-3 text-[#565b61]" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p.id)}
                            className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#71767d] hover:text-rose-600 hover:bg-[#f8f9fa] transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-6 py-16 text-center text-[#71767d]">
                      <BookOpen className="mx-auto mb-3 size-8 text-[#71767d]" />
                      <p className="font-bold text-[#1f2328]">
                        {searchQuery ? 'No passages match your search.' : 'No reading passages created yet.'}
                      </p>
                      <p className="mt-1 text-xs">Create your first reading passage to get started.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* ── Pagination Footer ── */}
          <div className="flex items-center justify-between border-t border-[#f0f1f2] px-5 py-3 text-xs text-[#71767d]">
            <span>{filtered.length} total passages</span>
            <div className="flex items-center gap-2">
              <span>Page {page} of {totalPages}</span>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((v) => v - 1)}
                className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#1f2328] disabled:opacity-40"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((v) => v + 1)}
                className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#1f2328] disabled:opacity-40"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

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

      previewHtml = previewHtml.replace(
        /<p>\s*(<span class="ielts-reading-question-item headings-drop-zone-wrapper"[\s\S]*?<\/span>)\s*<\/p>/gi,
        '<p style="margin-bottom: 0px;">$1</p>'
      );
    } catch (e) {
      // ignore
    }
    return previewHtml;
  };

  // ── EDITOR VIEW ──
  return (
    <div className="space-y-6">
      <DraftBanner draft={guard.draft} onRestore={restoreDraft} onDiscard={guard.discardDraft} />
      {/* ── Editor Top Header ── */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <button
            type="button"
            className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0969da] hover:underline"
            onClick={backToList}
          >
            <ChevronLeft className="size-3.5" />
            <span>Back to Passages</span>
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            {editingPassageId ? 'Edit Reading Passage' : 'New Reading Passage'}
          </h1>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                totalQuestions >= 13 && totalQuestions <= 14
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {totalQuestions} / 14 Questions (Standard Passage)
            </span>
            <span className="text-xs text-[#71767d]">· {blocks.length} Question Blocks</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => renumberAndSet(blocks)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dce0] bg-white px-3 py-2 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
            title="Sequentially renumber all question items"
          >
            <Hash className="size-3.5 text-[#565b61]" />
            <span>Auto-Number</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dce0] bg-white px-3 py-2 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
          >
            <Eye className="size-3.5 text-[#565b61]" />
            <span>Live CBT Preview</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={savePassage}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors disabled:opacity-50"
          >
            <Save className="size-3.5" />
            <span>{saving ? 'Saving…' : 'Save Passage'}</span>
          </button>
        </div>
      </div>

      {/* ── Passage Title & Content Editor Card ── */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#1f2328]">
          <BookOpen className="size-4 text-[#C86D3B]" />
          <span>1. Reading Passage Text</span>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#1f2328]">
            Passage Title
          </label>
          <input
            type="text"
            className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            value={passageTitle}
            onChange={(e) => setPassageTitle(e.target.value)}
            placeholder="e.g. Roman Aqueducts and Water Engineering"
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#1f2328]">
            Passage HTML Content
          </label>
          <div className="overflow-hidden rounded-xl border border-[#d8dce0] bg-white" style={{ minHeight: 380 }}>
            <ReactQuill
              theme="snow"
              value={passageHtml}
              onChange={(val) => {
                if (val !== passageHtml) {
                  renumberAndSet(blocks, val);
                }
              }}
              modules={QUILL_MODULES}
              style={{ minHeight: 320 }}
            />
          </div>
        </div>
      </div>

      {/* ── Question Blocks Card ── */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs space-y-6">
        <div className="flex items-center justify-between border-b border-[#f0f1f2] pb-4">
          <div>
            <h2 className="text-sm font-bold text-[#1f2328] flex items-center gap-2">
              <Layers className="size-4 text-[#C86D3B]" />
              <span>2. Question Blocks ({blocks.length} Blocks · {totalQuestions}/15 Qs)</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#71767d]">
              Add True/False/Not Given, Multiple Choice, Summary Fill, Table Matching, etc.
            </p>
          </div>

          {/* "+ Add Question Block" Dropdown Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setSlashMenuOpen(!slashMenuOpen)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1f2328] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
            >
              <Plus className="size-3.5" />
              <span>Add Question Block</span>
            </button>

            {slashMenuOpen && (
              <div className="absolute right-0 top-full mt-2 z-50 w-80 rounded-2xl border border-[#e5e7eb] bg-white p-3 shadow-2xl space-y-1 text-xs">
                <div className="flex items-center justify-between border-b border-[#f0f1f2] pb-2 mb-1 px-1">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#71767d]">
                    Choose Question Type
                  </p>
                  <button
                    type="button"
                    onClick={() => setSlashMenuOpen(false)}
                    className="text-[#71767d] hover:text-[#1f2328]"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
                <div className="max-h-80 overflow-y-auto space-y-1 pr-1">
                  {QUESTION_TYPES.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.type}
                        type="button"
                        onClick={() => addBlock(opt.type)}
                        className="w-full text-left rounded-xl p-2.5 hover:bg-[#FAF7F2] transition-colors flex items-start gap-2.5 group"
                      >
                        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#fafafa] border border-[#d8dce0] group-hover:border-[#C86D3B]/40 text-[#1f2328] group-hover:text-[#C86D3B]">
                          <Icon className="size-3.5" />
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-bold text-[#1f2328] group-hover:text-[#C86D3B]">
                            {opt.label}
                          </p>
                          <p className="text-[10.5px] text-[#71767d] line-clamp-1">
                            {opt.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Blocks Form List */}
        {blocks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d8dce0] p-12 text-center text-xs text-[#71767d]">
            <PlusCircle className="mx-auto mb-2 size-7 text-[#71767d]" />
            <p className="font-bold text-[#1f2328]">No question blocks added yet</p>
            <p className="mt-1">Click &quot;Add Question Block&quot; to author your questions.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {blocks.map((b, index) => {
              const qInfo = QUESTION_TYPES.find((o) => o.type === b.type);
              const Icon = qInfo?.icon || Layers;
              const blockQuestionCount = countCmsQuestions([b]);

              return (
                <div
                  key={b.id}
                  className="rounded-2xl border border-[#e5e7eb] bg-[#fafafa] p-5 shadow-2xs space-y-4"
                >
                  {/* Block Header */}
                  <div className="flex items-center justify-between border-b border-[#e5e7eb] pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-6 place-items-center rounded-full bg-[#1f2328] text-xs font-bold text-white">
                        {index + 1}
                      </span>
                      <Icon className="size-4 text-[#C86D3B]" />
                      <span className="font-bold text-xs text-[#1f2328]">
                        {qInfo?.label || b.type}
                      </span>
                      <span className="rounded-full bg-[#1f2328]/5 px-2 py-0.5 text-[10.5px] font-semibold text-[#71767d]">
                        {blockQuestionCount} {blockQuestionCount === 1 ? 'Question' : 'Questions'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveBlock(index, 'up')}
                        className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#565b61] hover:bg-[#f8f9fa] disabled:opacity-30"
                        title="Move Up"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === blocks.length - 1}
                        onClick={() => moveBlock(index, 'down')}
                        className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#565b61] hover:bg-[#f8f9fa] disabled:opacity-30"
                        title="Move Down"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBlock(b.id)}
                        className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-rose-600 hover:bg-rose-50"
                        title="Delete Block"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Block Form Details */}
                  <ReadingBuilderForms
                    block={b}
                    type={b.type}
                    config={b.config}
                    onChange={(config) => updateBlockConfig(index, config)}
                    passageHtml={passageHtml}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Live Preview Dialog / Modal ── */}
      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="relative flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e5e7eb] px-6 py-4">
              <div>
                <h3 className="font-bold text-sm text-[#1f2328]">Live Cambridge CBT Preview</h3>
                <p className="text-xs text-[#71767d]">{passageTitle || 'Untitled Passage'}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="rounded-lg p-1.5 text-[#71767d] hover:bg-[#f8f9fa] hover:text-[#1f2328]"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 overflow-hidden">
              <div className="border-r border-[#e5e7eb] p-6 overflow-y-auto">
                <h2 className="text-base font-bold text-[#1f2328] mb-3">{passageTitle}</h2>
                <div
                  className="ielts-passage-content prose text-xs text-[#2C2B29] leading-relaxed max-w-none"
                  dangerouslySetInnerHTML={{ __html: sanitizeHtml(renderPreviewHtml()) }}
                />
              </div>

              <div className="p-6 overflow-y-auto bg-[#fafafa] space-y-4">
                {blocks.map((b) => (
                  <CmsBlockPreview key={b.id} block={b} />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
