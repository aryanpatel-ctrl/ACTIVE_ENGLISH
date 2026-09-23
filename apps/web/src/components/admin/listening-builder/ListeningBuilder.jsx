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
  UploadCloud,
} from 'lucide-react';
import {
  countCmsQuestions,
  defaultCmsBlockConfig,
  renumberCmsBlocks,
} from '@ielts/shared';
import { compressAudioToMp3 } from '@/lib/compress-audio';
import { uploadCmsAudio } from '@/lib/auth-client';
import {
  createCmsListeningPart,
  deleteCmsListeningPart,
  listCmsListeningParts,
  updateCmsListeningPart,
} from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import ListeningBuilderForms from './ListeningBuilderForms';
import CmsBlockPreview from '../reading-builder/CmsBlockPreview';
import 'react-quill-new/dist/quill.snow.css';

const ReactQuill = dynamic(() => import('react-quill-new'), { ssr: false });

const QUILL_MODULES = { toolbar: [['bold', 'italic']] };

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
  const [slashQuery, setSlashQuery] = useState('');
  const [slashMenuOpen, setSlashMenuOpen] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);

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
    setAudioUrl('<p>Enter your part text here...</p>');
    setBlocks([]);
    setView('editor');
  };

  const startEdit = (part) => {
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
      // eslint-disable-next-line react-hooks/purity -- tracked for the exam-shell refactor
      { id: `block-${Date.now()}`, type, config: defaultCmsBlockConfig(type) },
    ];
    setBlocks(renumberCmsBlocks(next));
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
      toast.error('Give the part a title.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: partTitle.trim(),
        audioUrl: audioUrl,
        blocks: renumberCmsBlocks(blocks),
      };
      if (editingPartId) {
        await updateCmsListeningPart(editingPartId, payload);
        toast.success('Part updated');
      } else {
        const created = await createCmsListeningPart(payload);
        setEditingPartId(created.id);
        toast.success('Part saved');
      }
      setShowPreview(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save part');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this part?')) return;
    try {
      await deleteCmsListeningPart(id);
      setParts((prev) => prev.filter((p) => p.id !== id));
      toast.success('Part deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete part');
    }
  };

  if (view === 'list') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">Exams</p>
            <h1 className="text-3xl font-semibold tracking-[-0.04em]">Listening builder</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Author one IELTS listening part at a time (max 15 questions). Assemble three parts
              into a 40-question paper when they are ready.
            </p>
          </div>
          <Button type="button" onClick={startNew}>
            <Plus /> Add listening part
          </Button>
        </div>

        <Card className="overflow-hidden">
          <div className="border-b border-border p-4">
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search parts…"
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
                      {searchQuery ? 'No parts match your search.' : 'No parts yet. Add a listening part to start.'}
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <button
            type="button"
            className="mb-2 text-sm text-muted-foreground hover:text-foreground"
            onClick={() => setView('list')}
          >
            ← Back to parts
          </button>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">Listening part editor</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {totalQuestions} / 15 questions · Type / below to add a block
          </p>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={() => setBlocks(renumberCmsBlocks(blocks))}>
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
          1. Listening part
        </div>
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Module title
        </label>
        <Input
          className="mb-4"
          value={partTitle}
          onChange={(e) => setPartTitle(e.target.value)}
          placeholder="e.g. Part 1: The History of Tea"
        />
        <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Audio Track (MP3, WAV, OGG)
        </label>
        <div className="mb-4 flex items-center gap-3">
          <Input
            className="flex-1"
            value={audioUrl}
            onChange={(e) => setAudioUrl(e.target.value)}
            placeholder="https://example.com/audio.mp3"
          />
          <div className="relative shrink-0">
            <Button type="button" variant="outline" disabled={uploadingAudio}>
              <UploadCloud className="mr-2 h-4 w-4" />
              {uploadingAudio ? 'Uploading...' : 'Upload'}
            </Button>
            <input
              type="file"
              accept="audio/*,video/mp4"
              className="absolute inset-0 cursor-pointer opacity-0"
              onChange={handleAudioUpload}
              disabled={uploadingAudio}
            />
          </div>
        </div>
        {audioUrl ? (
          <div className="rounded-md border border-border bg-secondary/50 p-4">
            <audio controls className="w-full" src={audioUrl} />
          </div>
        ) : null}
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
                  <ListeningBuilderForms
                    block={block}
                    onChange={(config) => updateBlockConfig(index, config)}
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
                <p className="text-sm text-muted-foreground">Audio player top, questions below — standard listening layout.</p>
              </div>
              <button type="button" className="text-2xl" onClick={() => setShowPreview(false)}>
                ×
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-8">
              <div className="mx-auto w-full max-w-4xl space-y-8">
                <div className="rounded-xl border border-border bg-white p-6 shadow-sm">
                  <h2 className="mb-4 text-2xl font-bold">{partTitle || 'Untitled part'}</h2>
                  {audioUrl ? (
                    <audio controls className="w-full" src={audioUrl} />
                  ) : (
                    <p className="text-muted-foreground">No audio URL provided.</p>
                  )}
                </div>

                <div className="space-y-6">
                  {blocks.length ? (
                    blocks.map((block) => (
                      <div key={block.id} className="rounded-lg border border-border bg-white p-4 shadow-sm">
                        <CmsBlockPreview block={block} />
                    </div>
                  ))
                ) : (
                  <p className="py-12 text-center text-muted-foreground">No questions added yet.</p>
                )}
              </div>
            </div>
              </div>

            <div className="flex justify-end border-t border-border bg-secondary/50 px-6 py-4">
              <Button type="button" onClick={savePart} disabled={saving}>
                {saving ? 'Saving…' : 'Confirm & save part'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
