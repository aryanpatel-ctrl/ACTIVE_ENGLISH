'use client';

import { useEffect, useMemo, useState } from 'react';
import { useDraftGuard } from '@/hooks/useDraftGuard';
import DraftBanner from '@/components/admin/DraftBanner';
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileEdit,
  Hash,
  Headphones,
  Layers,
  Plus,
  PlusCircle,
  Save,
  Search,
  Trash2,
  UploadCloud,
  Volume2,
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
} from '@ielts/shared';
import { compressAudioToMp3 } from '@/lib/compress-audio';
import {
  createCmsListeningPart,
  deleteCmsListeningPart,
  getCmsListeningPart,
  listCmsListeningParts,
  updateCmsListeningPart,
  uploadCmsAudio,
} from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import ListeningBuilderForms from './ListeningBuilderForms';
import CmsBlockPreview from '../reading-builder/CmsBlockPreview';
import { nextBlockId } from '@/lib/block-id';

const QUESTION_TYPES = [
  {
    type: 'TrueFalseNotGiven',
    label: 'True / False / Not Given',
    desc: 'Audio statement verification based on speaker dialogue',
    icon: CheckCircle2,
  },
  {
    type: 'YesNoNotGiven',
    label: 'Yes / No / Not Given',
    desc: 'Identify claims and opinions of the speakers',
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
    label: 'Matching Features / Locations',
    desc: 'Match statements to locations, speakers, or facilities',
    icon: LayoutGrid,
  },
  {
    type: 'HeadingsList',
    label: 'Matching Headings / Topics',
    desc: 'Match topic headings to conversation sections',
    icon: ListFilter,
  },
  {
    type: 'TableCompletion',
    label: 'Table Completion',
    desc: 'Structured audio table notes with embedded {{q1}} blanks',
    icon: TableIcon,
  },
  {
    type: 'FillInTheBlanks',
    label: 'Fill In The Blanks (Form / Notes)',
    desc: 'Form completion or lecture notes with {{q1}}, {{q2}} blanks',
    icon: AlignLeft,
  },
  {
    type: 'DragAndDropSummary',
    label: 'Drag & Drop Summary',
    desc: 'Summary completion from a word bank of lettered options',
    icon: LayoutGrid,
  },
];

export default function ListeningBuilder() {
  const [view, setView] = useState('list');
  const [parts, setParts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [editingPartId, setEditingPartId] = useState(null);
  const [partTitle, setPartTitle] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [blocks, setBlocks] = useState([]);
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  const guard = useDraftGuard({
    enabled: view === 'editor',
    storageKey: `listening:${editingPartId ?? 'new'}`,
    value: { title: partTitle, audioUrl, blocks },
  });
  const restoreDraft = () => {
    const saved = guard.restoreDraft();
    if (!saved) return;
    setPartTitle(saved.title ?? '');
    setAudioUrl(saved.audioUrl ?? '');
    setBlocks(Array.isArray(saved.blocks) ? saved.blocks : []);
  };
  const backToList = () => {
    if (guard.confirmLeave()) setView('list');
  };

  const handleAudioUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAudio(true);
    try {
      toast.loading('Compressing audio...', { id: 'audio-upload' });
      const compressedFile = await compressAudioToMp3(file, 64);
      toast.loading('Uploading compressed audio...', { id: 'audio-upload' });
      const result = await uploadCmsAudio(compressedFile);
      toast.success('Audio compressed & uploaded successfully', { id: 'audio-upload' });
      setAudioUrl(result.url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Audio upload failed', { id: 'audio-upload' });
    } finally {
      setUploadingAudio(false);
      e.target.value = '';
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const data = await listCmsListeningParts();
      setParts(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load parts');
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
    if (!q) return parts;
    return parts.filter((p) => p.title?.toLowerCase().includes(q));
  }, [parts, searchQuery]);

  const totalPages = Math.ceil(filtered.length / rowsPerPage) || 1;
  const paginated = filtered.slice((page - 1) * rowsPerPage, page * rowsPerPage);
  const totalQuestions = countCmsQuestions(blocks);

  const startNew = () => {
    setEditingPartId(null);
    setPartTitle('');
    setAudioUrl('');
    setBlocks([]);
    setView('editor');
  };

  // The list only carries a summary; the blocks are fetched when one is opened.
  const startEdit = async (summary) => {
    let part = summary;
    try {
      part = await getCmsListeningPart(summary.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open the part');
      return;
    }
    setEditingPartId(part.id);
    setPartTitle(part.title || '');
    setAudioUrl(part.audioUrl || '');
    setBlocks(Array.isArray(part.blocks) ? part.blocks : []);
    setView('editor');
  };

  const addBlock = (type) => {
    if (countCmsQuestions(blocks) >= 15) {
      toast.error('A part cannot have more than 15 questions.');
      return;
    }
    const next = [
      ...blocks,
      { id: nextBlockId(), type, config: defaultCmsBlockConfig(type) },
    ];
    setBlocks(renumberCmsBlocks(next));
    setSlashMenuOpen(false);
  };

  const updateBlockConfig = (index, config) => {
    const next = [...blocks];
    next[index] = { ...next[index], config };
    const nextTotal = countCmsQuestions(next);
    if (nextTotal > 15 && nextTotal > totalQuestions) {
      toast.error('A part cannot have more than 15 questions.');
      return;
    }
    setBlocks(renumberCmsBlocks(next));
  };

  const removeBlock = (id) => {
    setBlocks(renumberCmsBlocks(blocks.filter((b) => b.id !== id)));
  };

  const moveBlock = (index, direction) => {
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[target]] = [next[target], next[index]];
    setBlocks(renumberCmsBlocks(next));
  };

  const savePart = async () => {
    if (!partTitle.trim()) {
      toast.error('Give the listening part a title.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: partTitle.trim(),
        audioUrl,
        blocks: renumberCmsBlocks(blocks),
      };
      setBlocks(payload.blocks);
      const savedValue = { title: payload.title, audioUrl, blocks: payload.blocks };
      if (editingPartId) {
        await updateCmsListeningPart(editingPartId, payload);
        guard.markSaved(savedValue);
        toast.success('Listening part updated successfully');
      } else {
        const created = await createCmsListeningPart(payload);
        guard.markSaved(savedValue);
        setEditingPartId(created.id);
        toast.success('Listening part created successfully');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save listening part');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this listening part?')) return;
    try {
      await deleteCmsListeningPart(id);
      setParts((prev) => prev.filter((p) => p.id !== id));
      toast.success('Listening part deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete listening part');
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
              <span>Listening Authoring CMS</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
              Listening Builder
            </h1>
            <p className="mt-1 text-xs text-[#71767d]">
              Upload audio tracks, configure questions per part (10 questions per part), and assemble 4 parts into a full 40-question listening test.
            </p>
          </div>

          <button
            type="button"
            onClick={startNew}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
          >
            <Plus className="size-3.5" />
            <span>Add Listening Part</span>
          </button>
        </div>

        {/* ── Parts Table Card ── */}
        <div className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xs">
          <div className="border-b border-[#f0f1f2] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#71767d]" />
              <input
                type="text"
                placeholder="Search listening parts…"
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
                  <th className="px-5 py-3.5">Part Title</th>
                  <th className="px-5 py-3.5">Questions</th>
                  <th className="px-5 py-3.5">Audio Status</th>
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
                            <Headphones className="size-4 text-[#565b61]" />
                          </span>
                          <span className="font-bold text-[#1f2328]">{p.title}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-[#71767d] font-semibold">
                        {p.questionCount ?? 0} questions · {p.blockCount ?? 0} blocks
                      </td>
                      <td className="px-5 py-3.5">
                        {p.audioUrl ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-[10.5px] font-bold">
                            <Volume2 className="size-3" />
                            <span>Audio Attached</span>
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 text-[10.5px] font-bold">
                            No Audio Attached
                          </span>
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
                      <Headphones className="mx-auto mb-3 size-8 text-[#71767d]" />
                      <p className="font-bold text-[#1f2328]">
                        {searchQuery ? 'No listening parts match your search.' : 'No listening parts created yet.'}
                      </p>
                      <p className="mt-1 text-xs">Create your first listening section to get started.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* ── Pagination Footer ── */}
          <div className="flex items-center justify-between border-t border-[#f0f1f2] px-5 py-3 text-xs text-[#71767d]">
            <span>{filtered.length} total parts</span>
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
            <span>Back to Listening Parts</span>
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            {editingPartId ? 'Edit Listening Part' : 'New Listening Part'}
          </h1>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                totalQuestions === 10
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {totalQuestions} / 10 Questions (Standard Section)
            </span>
            <span className="text-xs text-[#71767d]">· {blocks.length} Question Blocks</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setBlocks(renumberCmsBlocks(blocks))}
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
            onClick={savePart}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors disabled:opacity-50"
          >
            <Save className="size-3.5" />
            <span>{saving ? 'Saving…' : 'Save Listening Part'}</span>
          </button>
        </div>
      </div>

      {/* ── Audio Upload & Title Card ── */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs space-y-5">
        <div className="flex items-center gap-2 text-sm font-bold text-[#1f2328]">
          <Headphones className="size-4 text-[#C86D3B]" />
          <span>1. Section Title & Audio Asset</span>
        </div>

        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#1f2328]">
            Part Title
          </label>
          <input
            type="text"
            className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            value={partTitle}
            onChange={(e) => setPartTitle(e.target.value)}
            placeholder="e.g. Part 1: University Housing Accommodation Inquiry"
          />
        </div>

        {/* Audio File Dropzone */}
        <div className="space-y-2">
          <label className="text-xs font-semibold text-[#1f2328]">
            Audio Track (MP3 / WAV / M4A)
          </label>
          <div className="rounded-2xl border-2 border-dashed border-[#d8dce0] bg-[#fafafa] p-6 text-center">
            {audioUrl ? (
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 text-xs font-bold">
                  <Volume2 className="size-4" />
                  <span>Audio Ready & Optimized</span>
                </div>
                <div>
                  <audio controls src={audioUrl} className="mx-auto mt-2 max-w-md w-full" />
                </div>
                <div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#0969da] hover:underline">
                    <span>Replace Audio File</span>
                    <input type="file" accept="audio/*" onChange={handleAudioUpload} className="hidden" />
                  </label>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <UploadCloud className="mx-auto size-8 text-[#71767d]" />
                <p className="text-xs font-bold text-[#1f2328]">
                  {uploadingAudio ? 'Compressing and uploading audio…' : 'Upload listening audio file'}
                </p>
                <p className="text-[11px] text-[#71767d]">
                  Automatically compressed to 64 kbps standard MP3 for instant student loading.
                </p>
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors">
                  <span>Browse Audio File</span>
                  <input type="file" accept="audio/*" onChange={handleAudioUpload} disabled={uploadingAudio} className="hidden" />
                </label>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Question Blocks Card ── */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs space-y-6">
        <div className="flex items-center justify-between border-b border-[#f0f1f2] pb-4">
          <div>
            <h2 className="text-sm font-bold text-[#1f2328] flex items-center gap-2">
              <Layers className="size-4 text-[#C86D3B]" />
              <span>2. Audio Question Blocks ({blocks.length} Blocks · {totalQuestions}/15 Qs)</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#71767d]">
              Add questions aligned with the audio timestamps.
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
            <p className="mt-1">Click &quot;Add Question Block&quot; to author audio questions.</p>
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
                  <ListeningBuilderForms
                    block={b}
                    type={b.type}
                    config={b.config}
                    onChange={(config) => updateBlockConfig(index, config)}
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
          <div className="relative flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e5e7eb] px-6 py-4">
              <div>
                <h3 className="font-bold text-sm text-[#1f2328]">Live CBT Listening Preview</h3>
                <p className="text-xs text-[#71767d]">{partTitle || 'Untitled Listening Part'}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="rounded-lg p-1.5 text-[#71767d] hover:bg-[#f8f9fa] hover:text-[#1f2328]"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 bg-[#fafafa]">
              {audioUrl && (
                <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 text-center">
                  <p className="text-xs font-bold text-[#1f2328] mb-2">Section Audio Track</p>
                  <audio controls src={audioUrl} className="mx-auto w-full max-w-md" />
                </div>
              )}

              <div className="space-y-4">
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
