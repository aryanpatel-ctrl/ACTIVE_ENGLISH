'use client';

import { useMemo } from 'react';
import WritingCbtLayout from '@/components/writing/WritingCbtLayout';
import { taskToWritingPrompt } from './writingCms';

function promptReady(html) {
  return (
    String(html ?? '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim().length > 0
  );
}

const EMPTY_TASKS = [];

export default function WritingTaskPreview({
  paperTitle = 'Writing preview',
  tasks = EMPTY_TASKS,
  task = null,
}) {
  const allTasks = useMemo(() => {
    if (Array.isArray(tasks) && tasks.length > 0) return tasks;
    if (task) return [task];
    return [];
  }, [tasks, task]);

  const writingPrompts = useMemo(() => {
    return allTasks
      .filter((t) => {
        if (!promptReady(t?.promptHtml)) return false;
        if (t.taskType !== 'task2' && !String(t.chartImageUrl || '').trim()) return false;
        return true;
      })
      .map(taskToWritingPrompt);
  }, [allTasks]);

  if (!writingPrompts.length) {
    const wantsChart = allTasks.some((t) => t?.taskType !== 'task2');
    return (
      <div className="flex h-full min-h-[380px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#d8dce0] bg-[#FAF7F2] p-8 text-center text-xs text-[#71767d]">
        <p className="font-bold text-[#1f2328] mb-1">Live Cambridge CBT Preview Pending</p>
        <p className="max-w-md">
          Student exam preview will appear once this prompt contains instructions
          {wantsChart ? ' and a visual chart or graph image is uploaded' : ''}.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xs">
      <WritingCbtLayout
        paperTitle={paperTitle}
        writingPrompts={writingPrompts}
        durationMinutes={60}
        readOnly
        embedded
      />
    </div>
  );
}
