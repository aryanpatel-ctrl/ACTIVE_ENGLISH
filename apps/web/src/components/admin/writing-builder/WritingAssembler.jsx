'use client';

import { useEffect, useMemo, useState } from 'react';
import { listCmsWritingTasks, publishCmsWritingPaper } from '@/lib/auth-client';
import {
  CheckCircle2,
  CircleAlert,
  FileText,
  PenLine,
  Plus,
  Search,
  ImageIcon,
  X,
  Layers,
  BarChart2,
} from 'lucide-react';
import { toast } from 'sonner';
import WritingTaskPreview from './WritingTaskPreview';
import { writingTaskLabel, writingTypeLabel } from './writingCms';

export default function WritingAssembler() {
  const [tasks, setTasks] = useState([]);
  const [task1Id, setTask1Id] = useState('');
  const [task2Id, setTask2Id] = useState('');
  const [paperTitle, setPaperTitle] = useState('Cambridge Academic Writing Practice');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listCmsWritingTasks()
      .then((data) => setTasks(Array.isArray(data) ? data : []))
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Could not load writing tasks'));
  }, []);

  const selectedTask1 = tasks.find((task) => task.id === task1Id) || null;
  const selectedTask2 = tasks.find((task) => task.id === task2Id) || null;
  const ready = Boolean(selectedTask1 && selectedTask2);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (typeFilter !== 'all' && task.taskType !== typeFilter) return false;
      if (!q) return true;
      return String(task.title || '').toLowerCase().includes(q);
    });
  }, [tasks, searchQuery, typeFilter]);

  const previewTasks = useMemo(
    () => [selectedTask1, selectedTask2].filter(Boolean),
    [selectedTask1, selectedTask2],
  );

  const selectTask = (task) => {
    if (task.taskType === 'task1') {
      if (!task.chartImageUrl) {
        toast.error('This Task 1 is missing a visual chart. Please edit it in the Writing Builder first.');
        return;
      }
      setTask1Id((current) => (current === task.id ? '' : task.id));
      return;
    }
    setTask2Id((current) => (current === task.id ? '' : task.id));
  };

  const partFor = (task) => {
    if (task.id === task1Id) return 'Part 1 (Task 1)';
    if (task.id === task2Id) return 'Part 2 (Task 2)';
    return '';
  };

  const publish = async () => {
    if (!selectedTask1 || !selectedTask2) {
      toast.error('Select one Task 1 and one Task 2.');
      return;
    }
    setSaving(true);
    try {
      const result = await publishCmsWritingPaper({
        title: paperTitle.trim() || 'Cambridge Academic Writing Practice',
        task1Id: selectedTask1.id,
        task2Id: selectedTask2.id,
      });
      toast.success(`Published “${result.title}”. Students can sit it immediately.`);
      setTask1Id('');
      setTask2Id('');
      setPaperTitle('Cambridge Academic Writing Practice');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not publish writing paper');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* ── Top Header ── */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C86D3B]/20 bg-[#FAF7F2] px-2.5 py-0.5 text-[10.5px] font-bold text-[#C86D3B] mb-2">
            <span>◆</span>
            <span>Writing Paper Assembler</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            Assemble Writing Paper
          </h1>
          <p className="mt-1 text-xs text-[#71767d]">
            Select exactly one Task 1 (150 words) and one Task 2 (250 words) to compose a standard 60-minute IELTS Academic Writing test.
          </p>
        </div>

        <button
          type="button"
          onClick={publish}
          disabled={saving || !ready}
          className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors disabled:opacity-40"
        >
          <FileText className="size-3.5" />
          <span>{saving ? 'Publishing…' : 'Publish Writing Paper'}</span>
        </button>
      </div>

      {/* ── Dual Task Visual Stepper Tray ── */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#f0f1f2] pb-3">
          <div className="flex items-center gap-2">
            <Layers className="size-4 text-[#C86D3B]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#1f2328]">
              Writing Test Composition (Task 1 + Task 2)
            </h2>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1 text-xs font-bold ${
              ready
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            {ready ? (
              <CheckCircle2 className="size-3.5 text-emerald-600" />
            ) : (
              <CircleAlert className="size-3.5 text-amber-600" />
            )}
            <span>
              {ready ? 'Task 1 & Task 2 Configured — Ready' : 'Task 1 or Task 2 Missing — Incomplete'}
            </span>
          </div>
        </div>

        {/* 2 Slot Cards */}
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Task 1 Slot */}
          <div
            className={`relative rounded-2xl border p-4 transition-all ${
              selectedTask1
                ? 'border-[#C86D3B] bg-[#FAF7F2] shadow-2xs'
                : 'border-dashed border-[#d8dce0] bg-[#fafafa]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`grid size-6 place-items-center rounded-full text-xs font-bold ${
                    selectedTask1 ? 'bg-[#1f2328] text-white' : 'bg-[#e5e7eb] text-[#71767d]'
                  }`}
                >
                  1
                </span>
                <span className="text-xs font-bold text-[#1f2328]">
                  Part 1: Task 1 (Visual Data / 150w)
                </span>
              </div>

              {selectedTask1 && (
                <button
                  type="button"
                  onClick={() => setTask1Id('')}
                  className="text-[#71767d] hover:text-rose-600 p-0.5 rounded-md"
                  title="Remove Task 1"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="mt-3 min-h-[44px]">
              {selectedTask1 ? (
                <div className="flex items-center gap-3">
                  {selectedTask1.chartImageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element -- Cloudinary and remote assets are served directly, not through next/image
                    <img
                      src={selectedTask1.chartImageUrl}
                      alt=""
                      className="size-10 rounded-lg border border-[#d8dce0] object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-xs text-[#1f2328] truncate">
                      {selectedTask1.title}
                    </p>
                    <p className="text-[11px] text-[#71767d]">
                      {writingTypeLabel(selectedTask1)} · Min {selectedTask1.minWordCount} words
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#71767d] italic">
                  Empty Task 1 slot. Select a Task 1 prompt from the library below.
                </p>
              )}
            </div>
          </div>

          {/* Task 2 Slot */}
          <div
            className={`relative rounded-2xl border p-4 transition-all ${
              selectedTask2
                ? 'border-[#C86D3B] bg-[#FAF7F2] shadow-2xs'
                : 'border-dashed border-[#d8dce0] bg-[#fafafa]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`grid size-6 place-items-center rounded-full text-xs font-bold ${
                    selectedTask2 ? 'bg-[#1f2328] text-white' : 'bg-[#e5e7eb] text-[#71767d]'
                  }`}
                >
                  2
                </span>
                <span className="text-xs font-bold text-[#1f2328]">
                  Part 2: Task 2 (Discursive Essay / 250w)
                </span>
              </div>

              {selectedTask2 && (
                <button
                  type="button"
                  onClick={() => setTask2Id('')}
                  className="text-[#71767d] hover:text-rose-600 p-0.5 rounded-md"
                  title="Remove Task 2"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="mt-3 min-h-[44px]">
              {selectedTask2 ? (
                <div>
                  <p className="font-bold text-xs text-[#1f2328] truncate">
                    {selectedTask2.title}
                  </p>
                  <p className="text-[11px] text-[#71767d]">
                    {writingTypeLabel(selectedTask2)} · Min {selectedTask2.minWordCount} words
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#71767d] italic">
                  Empty Task 2 slot. Select a Task 2 essay prompt from the library below.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Paper Title input */}
        <div className="pt-2">
          <label className="text-xs font-semibold text-[#1f2328] mb-1 block">
            Paper Title
          </label>
          <input
            type="text"
            value={paperTitle}
            onChange={(e) => setPaperTitle(e.target.value)}
            placeholder="Cambridge Academic Writing Practice"
            className="h-10 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
          />
        </div>
      </div>

      {/* ── Task Library Card ── */}
      <div className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-[#f0f1f2] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#71767d]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search prompts by title…"
              className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] pl-9 pr-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-xl border border-[#d8dce0] bg-white p-1 shadow-2xs">
            {[
              ['all', 'All Tasks'],
              ['task1', 'Task 1'],
              ['task2', 'Task 2'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTypeFilter(id)}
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
                <th className="w-28 px-5 py-3.5">Assigned Slot</th>
                <th className="px-5 py-3.5">Task Prompt Title</th>
                <th className="px-5 py-3.5">Task Type</th>
                <th className="px-5 py-3.5">Format / Style</th>
                <th className="px-5 py-3.5">Min Words</th>
                <th className="px-5 py-3.5">Visual Asset</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f2]">
              {filtered.length ? (
                filtered.map((task) => {
                  const slot = partFor(task);
                  const isSelected = Boolean(slot);

                  return (
                    <tr
                      key={task.id}
                      onClick={() => selectTask(task)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#FAF7F2] hover:bg-[#FAF7F2]/80'
                          : 'hover:bg-[#f8f9fa]/70'
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        {isSelected ? (
                          <span className="inline-flex rounded-full bg-[#1f2328] px-2.5 py-0.5 text-[10.5px] font-bold text-white shadow-2xs">
                            {slot}
                          </span>
                        ) : (
                          <span className="text-[#71767d]">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-[#1f2328]">
                        <div className="flex items-center gap-2">
                          <PenLine className="size-3.5 text-[#565b61]" />
                          <span>{task.title}</span>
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
                      <td className="px-5 py-3.5 text-[#71767d]">
                        {task.minWordCount} words
                      </td>
                      <td className="px-5 py-3.5">
                        {task.taskType === 'task1' ? (
                          task.chartImageUrl ? (
                            <span className="text-emerald-700 font-semibold flex items-center gap-1">
                              <ImageIcon className="size-3" />
                              <span>Chart Ready</span>
                            </span>
                          ) : (
                            <span className="text-rose-600 font-semibold">Missing Chart</span>
                          )
                        ) : (
                          <span className="text-[#71767d]">N/A (Essay)</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            selectTask(task);
                          }}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-all ${
                            isSelected
                              ? 'border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100'
                              : 'border border-[#d8dce0] bg-white text-[#1f2328] hover:bg-[#f8f9fa]'
                          }`}
                        >
                          {isSelected ? 'Remove' : 'Assign Slot'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-[#71767d]">
                    <PenLine className="mx-auto mb-3 size-8 text-[#71767d]" />
                    <p className="font-bold text-[#1f2328]">No writing tasks found</p>
                    <p className="mt-1 text-xs">Create Task 1 and Task 2 prompts in Writing Builder first.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── Selected Tasks Live Preview ── */}
      {previewTasks.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-[#1f2328]">Assembled Paper Preview</h2>
          <WritingTaskPreview tasks={previewTasks} />
        </div>
      )}
    </div>
  );
}
