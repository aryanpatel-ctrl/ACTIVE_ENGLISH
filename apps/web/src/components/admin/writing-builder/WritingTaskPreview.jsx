'use client';

import { useMemo } from 'react';
import WritingCbtLayout from '@/components/writing/WritingCbtLayout';
import { taskToWritingPrompt } from './writingCms';

function promptReady(html) {
  return String(html ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().length > 0;
}

const EMPTY_TASKS = [];

export default function WritingTaskPreview({
  paperTitle = 'Writing preview',
  tasks = EMPTY_TASKS,
}) {
  const writingPrompts = useMemo(() => {
    return tasks
      .filter((task) => {
        if (!promptReady(task?.promptHtml)) return false;
        if (task.taskType !== 'task2' && !String(task.chartImageUrl || '').trim()) return false;
        return true;
      })
      .map(taskToWritingPrompt);
  }, [tasks]);

  if (!writingPrompts.length) {
    const wantsChart = tasks.some((task) => task?.taskType !== 'task2');
    return (
      <div className="flex h-full min-h-[420px] items-center justify-center rounded-lg border border-dashed border-border bg-secondary/40 p-6 text-center text-sm text-muted-foreground">
        Live student preview appears once this task has a prompt
        {wantsChart ? ' and a chart or diagram URL' : ''}.
      </div>
    );
  }

  return (
    <WritingCbtLayout
      paperTitle={paperTitle}
      writingPrompts={writingPrompts}
      durationMinutes={60}
      readOnly
      embedded
    />
  );
}
