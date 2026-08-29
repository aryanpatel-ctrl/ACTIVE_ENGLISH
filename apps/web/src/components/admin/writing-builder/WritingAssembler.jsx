'use client';

import { useEffect, useMemo, useState } from 'react';
import { listCmsWritingTasks, publishCmsWritingPaper } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import WritingTaskPreview from './WritingTaskPreview';
import { writingTaskLabel, writingTypeLabel } from './writingCms';

export default function WritingAssembler() {
  const [tasks, setTasks] = useState([]);
  const [task1Id, setTask1Id] = useState('');
  const [task2Id, setTask2Id] = useState('');
  const [paperTitle, setPaperTitle] = useState('Academic Writing Practice');
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listCmsWritingTasks()
      .then((data) => setTasks(Array.isArray(data) ? data : []))
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Could not load tasks'));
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
        toast.error('This Task 1 is missing a chart. Edit it in Writing builder first.');
        return;
      }
      setTask1Id((current) => (current === task.id ? '' : task.id));
      return;
    }
    setTask2Id((current) => (current === task.id ? '' : task.id));
  };

  const partFor = (task) => {
    if (task.id === task1Id) return 'Part 1';
    if (task.id === task2Id) return 'Part 2';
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
        title: paperTitle.trim() || 'Academic Writing Practice',
        task1Id: selectedTask1.id,
        task2Id: selectedTask2.id,
      });
      toast.success(`Published “${result.title}”. Students can sit it immediately.`);
      setTask1Id('');
      setTask2Id('');
      setPaperTitle('Academic Writing Practice');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not publish writing paper');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">Writing</p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">Assembler</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Select one Task 1 and one Task 2. Publish creates a 60-minute paper for practice and
            mocks.
          </p>
        </div>
        <Button type="button" onClick={publish} disabled={saving || !ready}>
          {saving ? 'Publishing…' : 'Publish paper'}
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Paper title
            </label>
            <Input
              value={paperTitle}
              onChange={(e) => setPaperTitle(e.target.value)}
              placeholder="Academic Writing Practice"
            />
          </div>
          <div className="lg:w-64">
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Search
            </label>
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks…"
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
                onClick={() => setTypeFilter(id)}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="border-b border-border bg-secondary/70 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-24 px-4 py-3">Slot</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Task</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Words</th>
                <th className="px-4 py-3">Chart</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length ? (
                filtered.map((task) => {
                  const slot = partFor(task);
                  const selected = Boolean(slot);
                  return (
                    <tr
                      key={task.id}
                      className={`cursor-pointer ${selected ? 'bg-accent/70' : 'hover:bg-secondary/35'}`}
                      onClick={() => selectTask(task)}
                    >
                      <td className="px-4 py-3">
                        {selected ? (
                          <span className="inline-flex rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-white">
                            {slot}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold">{task.title}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {writingTaskLabel(task.taskType)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{writingTypeLabel(task)}</td>
                      <td className="px-4 py-3 text-muted-foreground">{task.minWordCount}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {task.taskType === 'task2' ? '—' : task.chartImageUrl ? 'Yes' : 'Missing'}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="6" className="px-6 py-16 text-center text-muted-foreground">
                    {searchQuery || typeFilter !== 'all'
                      ? 'No tasks match these filters.'
                      : 'No writing tasks yet. Create Task 1 and Task 2 in Writing builder first.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
          Click a Task 1 row for Part 1 and a Task 2 row for Part 2.
          {' '}
          Part 1 {selectedTask1 ? `· ${selectedTask1.title}` : '· not selected'}
          {' · '}
          Part 2 {selectedTask2 ? `· ${selectedTask2.title}` : '· not selected'}
        </div>
      </Card>

      {previewTasks.length ? (
        <div>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
            Live student preview
          </p>
          <WritingTaskPreview paperTitle={paperTitle || 'Writing preview'} tasks={previewTasks} />
        </div>
      ) : null}
    </div>
  );
}
