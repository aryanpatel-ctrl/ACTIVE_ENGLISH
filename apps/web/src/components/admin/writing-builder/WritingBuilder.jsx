'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ChevronLeft,
  ChevronRight,
  FileEdit,
  PenLine,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  createCmsWritingTask,
  deleteCmsWritingTask,
  listCmsWritingTasks,
  updateCmsWritingTask,
  uploadCmsImage,
} from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
  toolbar: [['bold', 'italic'], [{ list: 'bullet' }, { list: 'ordered' }]],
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
      toast.success('Chart uploaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not upload image');
    } finally {
      setUploading(false);
    }
  };

  const saveTask = async () => {
    if (!draft.title.trim()) {
      toast.error('Give this task a title');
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
        toast.success('Task saved');
      } else {
        await createCmsWritingTask(payload);
        toast.success('Task created');
      }
      setView('list');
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
      toast.success('Task deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete task');
    }
  };

  if (view === 'list') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">Writing</p>
            <h1 className="text-3xl font-semibold tracking-[-0.04em]">Builder</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              Author reusable Task 1 visuals and Task 2 essays. Assemble one of each into a 60-minute
              paper when they are ready.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => startNew('task2')}>
              <Plus /> Add Task 2
            </Button>
            <Button type="button" onClick={() => startNew('task1')}>
              <Plus /> Add Task 1
            </Button>
          </div>
        </div>

        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-border p-4 md:flex-row md:items-center">
            <div className="relative max-w-md flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search tasks…"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="flex gap-2">
              {[
                ['all', 'All'],
                ['task1', 'Task 1'],
                ['task2', 'Task 2'],
              ].map(([id, label]) => (
                <Button
                  key={id}
                  type="button"
                  size="sm"
                  variant={typeFilter === id ? 'default' : 'secondary'}
                  onClick={() => {
                    setTypeFilter(id);
                    setPage(1);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-border bg-secondary/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Visual / essay</th>
                  <th className="px-4 py-3">Words</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  [1, 2, 3].map((row) => (
                    <tr key={row}>
                      <td colSpan="5" className="px-4 py-3">
                        <Skeleton className="h-11" />
                      </td>
                    </tr>
                  ))
                ) : paginated.length ? (
                  paginated.map((task) => (
                    <tr key={task.id} className="hover:bg-secondary/35">
                      <td className="px-4 py-3 font-semibold">{task.title}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {writingTaskLabel(task.taskType)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {writingTypeLabel(task)}
                        {task.taskType === 'task1' && !task.chartImageUrl ? ' · missing chart' : ''}
                        {task._count?.writingPrompts ? ` · Used in ${task._count.writingPrompts} papers` : ''}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{task.minWordCount}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex gap-1">
                          <Button type="button" variant="ghost" size="icon" onClick={() => startEdit(task)}>
                            <FileEdit />
                            <span className="sr-only">Edit</span>
                          </Button>
                          <Button type="button" variant="ghost" size="icon" onClick={() => handleDelete(task.id)}>
                            <Trash2 />
                            <span className="sr-only">Delete</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="5" className="px-6 py-16 text-center text-muted-foreground">
                      {searchQuery || typeFilter !== 'all'
                        ? 'No tasks match these filters.'
                        : 'No writing tasks yet. Add Task 1 or Task 2 to start.'}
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

  const isTask2 = draft.taskType === 'task2';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <button
            type="button"
            className="mb-2 text-sm text-muted-foreground hover:text-foreground"
            onClick={() => setView('list')}
          >
            ← Back to tasks
          </button>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">
            {isTask2 ? 'Task 2 essay editor' : 'Task 1 visual editor'}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {isTask2
              ? 'Write at least 250 words. Students spend about 40 minutes on this part.'
              : 'Academic Task 1 needs a chart or diagram. Students spend about 20 minutes on this part.'}
          </p>
        </div>
        <Button type="button" onClick={saveTask} disabled={saving}>
          {saving ? 'Saving…' : editingId ? 'Save task' : 'Create task'}
        </Button>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2 font-semibold">
            <PenLine className="size-4 text-primary" />
            Task details
          </div>
          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Title
          </label>
          <Input
            className="mb-4"
            value={draft.title}
            onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
            placeholder={isTask2 ? 'e.g. Opinion: unpaid work' : 'e.g. Bar chart: UK visitors'}
          />

          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Task type
          </label>
          <div className="mb-4 flex gap-2">
            <Button
              type="button"
              size="sm"
              variant={!isTask2 ? 'default' : 'secondary'}
              onClick={() => setTaskType('task1')}
            >
              Task 1
            </Button>
            <Button
              type="button"
              size="sm"
              variant={isTask2 ? 'default' : 'secondary'}
              onClick={() => setTaskType('task2')}
            >
              Task 2
            </Button>
          </div>

          {isTask2 ? (
            <>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Essay type
              </label>
              <select
                className="mb-4 h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
                value={draft.essayType}
                onChange={(e) => setDraft((prev) => ({ ...prev, essayType: e.target.value }))}
              >
                {WRITING_ESSAY_TYPES.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Visual type
              </label>
              <select
                className="mb-4 h-10 w-full rounded-md border border-input bg-white px-3 text-sm"
                value={draft.visualType}
                onChange={(e) => setDraft((prev) => ({ ...prev, visualType: e.target.value }))}
              >
                {WRITING_VISUAL_TYPES.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Chart / diagram
              </label>
              <div className="mb-4">
                <input
                  id="writing-chart-file"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="hidden"
                  onChange={handleChartFile}
                  disabled={uploading}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={uploading}
                    onClick={() => document.getElementById('writing-chart-file')?.click()}
                  >
                    {uploading ? 'Uploading…' : draft.chartImageUrl ? 'Replace image' : 'Upload from computer'}
                  </Button>
                  {draft.chartImageUrl ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setDraft((prev) => ({ ...prev, chartImageUrl: '' }))}
                    >
                      Remove
                    </Button>
                  ) : null}
                </div>
                {draft.chartImageUrl.trim() ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={draft.chartImageUrl.trim()}
                    alt="Task 1 visual"
                    className="mt-3 max-h-48 rounded-md border border-border object-contain"
                  />
                ) : (
                  <p className="mt-2 text-xs text-muted-foreground">
                    JPG, PNG, WEBP, or GIF up to 8 MB. Uploaded to Cloudinary, not pasted as a URL.
                  </p>
                )}
              </div>
            </>
          )}

          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Minimum words
          </label>
          <Input
            className="mb-4 max-w-32"
            type="number"
            min={1}
            value={draft.minWordCount}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, minWordCount: Number(e.target.value) || prev.minWordCount }))
            }
          />

          <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Prompt
          </label>
          <div className="overflow-hidden rounded-md border border-border bg-white" style={{ height: 280 }}>
            <ReactQuill
              theme="snow"
              value={draft.promptHtml}
              onChange={(value) =>
                setDraft((prev) => (prev.promptHtml === value ? prev : { ...prev, promptHtml: value }))
              }
              modules={QUILL_MODULES}
              style={{ height: 230 }}
            />
          </div>
        </Card>

        <div className="min-h-[640px]">
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Live student preview
          </p>
          <WritingTaskPreview paperTitle={draft.title || 'Writing preview'} tasks={[draft]} />
        </div>
      </div>
    </div>
  );
}
