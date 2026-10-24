'use client';

import { useEffect, useMemo, useState } from 'react';
import { useDraftGuard } from '@/hooks/useDraftGuard';
import DraftBanner from '@/components/admin/DraftBanner';
import dynamic from 'next/dynamic';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  FileEdit,
  ImageIcon,
  PenLine,
  Plus,
  Save,
  Search,
  Trash2,
  UploadCloud,
  X,
  FileText,
  BarChart2,
} from 'lucide-react';
import {
  createCmsWritingTask,
  deleteCmsWritingTask,
  listCmsWritingTasks,
  updateCmsWritingTask,
  uploadCmsImage,
} from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import WritingTaskPreview from './WritingTaskPreview';
import {
  WRITING_ESSAY_TYPES,
  WRITING_VISUAL_TYPES,
  writingTaskLabel,
  writingTypeLabel,
} from './writingCms';
import 'react-quill-new/dist/quill.snow.css';

const ReactQuill = dynamic(() => import('react-quill-new'), { ssr: false });
const QUILL_MODULES = {
  table: true,
  toolbar: {
    container: [
      ['bold', 'italic', 'underline'],
      [{ list: 'ordered' }, { list: 'bullet' }],
      ['table'],
      ['clean'],
    ],
    handlers: {
      table: function () {
        const tableModule = this.quill?.getModule?.('table');
        if (tableModule) {
          tableModule.insertTable(3, 3);
        }
      },
    },
  },
};

const EMPTY_HTML = '<p><br></p>';

function defaultTask(taskType = 'task1') {
  return {
    title: '',
    taskType,
    visualType: taskType === 'task1' ? 'bar' : '',
    essayType: taskType === 'task2' ? 'opinion' : '',
    promptHtml: EMPTY_HTML,
    chartImageUrl: '',
    minWordCount: taskType === 'task2' ? 250 : 150,
  };
}

export default function WritingBuilder() {
  const [view, setView] = useState('list');
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [editingId, setEditingId] = useState(null);
  const [draft, setDraft] = useState(defaultTask());
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  const guard = useDraftGuard({
    enabled: view === 'edit',
    storageKey: `writing:${editingId ?? 'new'}`,
    value: draft,
  });
  const restoreDraft = () => {
    const saved = guard.restoreDraft();
    if (saved) setDraft({ ...defaultTask(saved.taskType === 'task2' ? 'task2' : 'task1'), ...saved });
  };
  const backToList = () => {
    if (guard.confirmLeave()) setView('list');
  };

  const load = async () => {
    setLoading(true);
    try {
      const data = await listCmsWritingTasks();
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load writing tasks');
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
    return tasks.filter((task) => {
      if (typeFilter !== 'all' && task.taskType !== typeFilter) return false;
      if (!q) return true;
      return String(task.title || '').toLowerCase().includes(q);
    });
  }, [tasks, searchQuery, typeFilter]);

  const totalPages = Math.ceil(filtered.length / rowsPerPage) || 1;
  const paginated = filtered.slice((page - 1) * rowsPerPage, page * rowsPerPage);

  const startNew = (taskType = 'task1') => {
    setEditingId(null);
    setDraft(defaultTask(taskType));
    setView('edit');
  };

  const startEdit = (task) => {
    setEditingId(task.id);
    setDraft({
      title: task.title || '',
      taskType: task.taskType === 'task2' ? 'task2' : 'task1',
      visualType: task.visualType || (task.taskType === 'task1' ? 'bar' : ''),
      essayType: task.essayType || (task.taskType === 'task2' ? 'opinion' : ''),
      promptHtml: task.promptHtml || EMPTY_HTML,
      chartImageUrl: task.chartImageUrl || '',
      minWordCount: task.minWordCount || (task.taskType === 'task2' ? 250 : 150),
    });
    setView('edit');
  };

  const setTaskType = (taskType) => {
    setDraft((prev) => ({
      ...prev,
      taskType,
      visualType: taskType === 'task1' ? prev.visualType || 'bar' : '',
      essayType: taskType === 'task2' ? prev.essayType || 'opinion' : '',
      chartImageUrl: taskType === 'task1' ? prev.chartImageUrl : '',
      minWordCount: taskType === 'task2' ? 250 : 150,
    }));
  };

  const handleChartFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadCmsImage(file);
      setDraft((prev) => ({ ...prev, chartImageUrl: uploaded.url }));
      toast.success('Visual chart uploaded successfully');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not upload image');
    } finally {
      setUploading(false);
    }
  };

  const saveTask = async () => {
    if (!draft.title.trim()) {
      toast.error('Give this writing task a title');
      return;
    }
    setSaving(true);
    const payload = {
      title: draft.title.trim(),
      taskType: draft.taskType,
      visualType: draft.taskType === 'task1' ? draft.visualType : undefined,
      essayType: draft.taskType === 'task2' ? draft.essayType : undefined,
      promptHtml: draft.promptHtml,
      chartImageUrl: draft.chartImageUrl.trim() || undefined,
      minWordCount: Number(draft.minWordCount) || (draft.taskType === 'task2' ? 250 : 150),
    };
    try {
      if (editingId) {
        await updateCmsWritingTask(editingId, payload);
        guard.markSaved(draft);
        toast.success('Writing task updated successfully');
      } else {
        const created = await createCmsWritingTask(payload);
        guard.markSaved(draft);
        // Stay in the editor like the Reading and Listening builders, and keep editing this task
        // (not a second new one) if Save is pressed again.
        if (created?.id) setEditingId(created.id);
        toast.success('Writing task created successfully');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save task');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this writing task?')) return;
    try {
      await deleteCmsWritingTask(id);
      setTasks((prev) => prev.filter((task) => task.id !== id));
      toast.success('Writing task deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete task');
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
              <span>Writing Prompt CMS</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
              Writing Builder
            </h1>
            <p className="mt-1 text-xs text-[#71767d]">
              Author Task 1 (graphs, tables, process diagrams) and Task 2 discursive essays. Assemble one of each into a 60-min IELTS Writing test.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => startNew('task1')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dce0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
            >
              <BarChart2 className="size-3.5 text-[#565b61]" />
              <span>Add Task 1 (Visual)</span>
            </button>
            <button
              type="button"
              onClick={() => startNew('task2')}
              className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
            >
              <FileText className="size-3.5" />
              <span>Add Task 2 (Essay)</span>
            </button>
          </div>
        </div>

        {/* ── Filter Bar & Table Card ── */}
        <div className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xs">
          <div className="flex flex-col gap-3 border-b border-[#f0f1f2] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#71767d]" />
              <input
                type="text"
                placeholder="Search writing prompts…"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] pl-9 pr-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-xl border border-[#d8dce0] bg-white p-1 shadow-2xs">
              {[
                ['all', 'All Types'],
                ['task1', 'Task 1 (Visual)'],
                ['task2', 'Task 2 (Essay)'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(id);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                    typeFilter === id
                      ? 'bg-[#1f2328] text-white shadow-2xs'
                      : 'text-[#71767d] hover:text-[#1f2328]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="border-b border-[#f0f1f2] bg-[#f8f9fa] text-[10.5px] font-bold uppercase tracking-wider text-[#71767d]">
                <tr>
                  <th className="px-5 py-3.5">Prompt Title</th>
                  <th className="px-5 py-3.5">Task Module</th>
                  <th className="px-5 py-3.5">Format / Category</th>
                  <th className="px-5 py-3.5">Word Requirement</th>
                  <th className="px-5 py-3.5">Visual Asset</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f1f2]">
                {loading ? (
                  [1, 2, 3].map((row) => (
                    <tr key={row}>
                      <td colSpan={6} className="px-5 py-4">
                        <Skeleton className="h-10 rounded-xl bg-[#e5e7eb]" />
                      </td>
                    </tr>
                  ))
                ) : paginated.length ? (
                  paginated.map((task) => (
                    <tr key={task.id} className="hover:bg-[#f8f9fa]/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#f8f9fa] border border-[#e5e7eb] text-[#1f2328]">
                            <PenLine className="size-4 text-[#565b61]" />
                          </span>
                          <span className="font-bold text-[#1f2328]">{task.title}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#1f2328]">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                            task.taskType === 'task1'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : 'bg-purple-50 text-purple-700 border border-purple-200'
                          }`}
                        >
                          {writingTaskLabel(task.taskType)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-[#71767d]">
                        {writingTypeLabel(task)}
                      </td>
                      <td className="px-5 py-3.5 text-[#71767d] font-semibold">
                        Min {task.minWordCount} words
                      </td>
                      <td className="px-5 py-3.5">
                        {task.taskType === 'task1' ? (
                          task.chartImageUrl ? (
                            <span className="text-emerald-700 font-semibold text-xs flex items-center gap-1">
                              <ImageIcon className="size-3" />
                              <span>Attached</span>
                            </span>
                          ) : (
                            <span className="text-rose-600 font-semibold text-xs">Missing Chart</span>
                          )
                        ) : (
                          <span className="text-[#71767d]">N/A (Essay)</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEdit(task)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f2328] hover:bg-[#f8f9fa] transition-colors"
                          >
                            <FileEdit className="size-3 text-[#565b61]" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(task.id)}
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
                    <td colSpan={6} className="px-6 py-16 text-center text-[#71767d]">
                      <PenLine className="mx-auto mb-3 size-8 text-[#71767d]" />
                      <p className="font-bold text-[#1f2328]">No writing prompts created yet</p>
                      <p className="mt-1 text-xs">Create your first Task 1 or Task 2 prompt.</p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* ── Pagination Footer ── */}
          <div className="flex items-center justify-between border-t border-[#f0f1f2] px-5 py-3 text-xs text-[#71767d]">
            <span>{filtered.length} total tasks</span>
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
            <span>Back to Writing Tasks</span>
          </button>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            {editingId ? 'Edit Writing Task' : 'New Writing Task'}
          </h1>
          <p className="mt-1 text-xs text-[#71767d]">
            {draft.taskType === 'task1' ? 'Task 1: Visual data report (150 words minimum)' : 'Task 2: Discursive essay (250 words minimum)'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            onClick={saveTask}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors disabled:opacity-50"
          >
            <Save className="size-3.5" />
            <span>{saving ? 'Saving…' : 'Save Writing Task'}</span>
          </button>
        </div>
      </div>

      {/* ── Task Configuration Card ── */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs space-y-6">
        {/* Module Type Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[#1f2328]">Task Format</label>
          <div className="inline-flex rounded-xl border border-[#d8dce0] bg-[#fafafa] p-1">
            <button
              type="button"
              onClick={() => setTaskType('task1')}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                draft.taskType === 'task1'
                  ? 'bg-[#1f2328] text-white shadow-2xs'
                  : 'text-[#71767d] hover:text-[#1f2328]'
              }`}
            >
              Task 1 (Visual Data / Chart)
            </button>
            <button
              type="button"
              onClick={() => setTaskType('task2')}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
                draft.taskType === 'task2'
                  ? 'bg-[#1f2328] text-white shadow-2xs'
                  : 'text-[#71767d] hover:text-[#1f2328]'
              }`}
            >
              Task 2 (Discursive Essay)
            </button>
          </div>
        </div>

        {/* Title & Category Row */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#1f2328]">Internal Title</label>
            <input
              type="text"
              className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
              value={draft.title}
              onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
              placeholder={draft.taskType === 'task1' ? 'e.g. Electricity Production by Source' : 'e.g. Remote Work vs Office Work'}
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#1f2328]">
              {draft.taskType === 'task1' ? 'Visual Chart Type' : 'Essay Rubric Type'}
            </label>
            {draft.taskType === 'task1' ? (
              <select
                className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                value={draft.visualType}
                onChange={(e) => setDraft((prev) => ({ ...prev, visualType: e.target.value }))}
              >
                {WRITING_VISUAL_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            ) : (
              <select
                className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                value={draft.essayType}
                onChange={(e) => setDraft((prev) => ({ ...prev, essayType: e.target.value }))}
              >
                {WRITING_ESSAY_TYPES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Task 1 Visual Chart Upload Zone */}
        {draft.taskType === 'task1' && (
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#1f2328]">Visual Chart Image</label>
            <div className="rounded-2xl border-2 border-dashed border-[#d8dce0] bg-[#fafafa] p-6 text-center">
              {draft.chartImageUrl ? (
                <div className="space-y-3">
                  <div className="relative mx-auto max-w-sm overflow-hidden rounded-xl border border-[#e5e7eb] bg-white p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary and remote assets are served directly, not through next/image */}
                    <img src={draft.chartImageUrl} alt="Visual chart" className="h-auto w-full object-contain" />
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#0969da] hover:underline">
                    <span>Replace Chart Image</span>
                    <input type="file" accept="image/*" onChange={handleChartFile} className="hidden" />
                  </label>
                </div>
              ) : (
                <div className="space-y-2">
                  <UploadCloud className="mx-auto size-8 text-[#71767d]" />
                  <p className="text-xs font-bold text-[#1f2328]">
                    {uploading ? 'Uploading chart…' : 'Upload graph, chart, or diagram'}
                  </p>
                  <p className="text-[11px] text-[#71767d]">PNG, JPG, or WEBP up to 5MB.</p>
                  <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors">
                    <span>Browse Image</span>
                    <input type="file" accept="image/*" onChange={handleChartFile} disabled={uploading} className="hidden" />
                  </label>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Prompt HTML Editor */}
        <div className="space-y-1">
          <label className="text-xs font-semibold text-[#1f2328]">
            Prompt Instructions & Essay Topic
          </label>
          <div className="overflow-hidden rounded-xl border border-[#d8dce0] bg-white" style={{ minHeight: 280 }}>
            <ReactQuill
              theme="snow"
              value={draft.promptHtml}
              onChange={(value) => setDraft((prev) => ({ ...prev, promptHtml: value }))}
              modules={QUILL_MODULES}
              style={{ height: 220 }}
            />
          </div>
        </div>
      </div>

      {/* ── Live Preview Modal ── */}
      {showPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="relative flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#e5e7eb] px-6 py-4">
              <div>
                <h3 className="font-bold text-sm text-[#1f2328]">Live CBT Writing Prompt Preview</h3>
                <p className="text-xs text-[#71767d]">{draft.title || 'Untitled Writing Task'}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="rounded-lg p-1.5 text-[#71767d] hover:bg-[#f8f9fa] hover:text-[#1f2328]"
              >
                <X className="size-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto bg-[#fafafa]">
              <WritingTaskPreview tasks={[draft]} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
