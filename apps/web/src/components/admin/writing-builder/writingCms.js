export const WRITING_VISUAL_TYPES = [
  ['bar', 'Bar chart'],
  ['line', 'Line graph'],
  ['pie', 'Pie chart'],
  ['table', 'Table'],
  ['process', 'Process diagram'],
  ['map', 'Map'],
  ['mixed', 'Mixed charts'],
];

export const WRITING_ESSAY_TYPES = [
  ['opinion', 'Opinion'],
  ['discussion', 'Discussion'],
  ['problem_solution', 'Problem / solution'],
  ['advantages_disadvantages', 'Advantages / disadvantages'],
  ['two_part', 'Two-part question'],
];

export function writingTaskLabel(taskType) {
  return taskType === 'task2' ? 'Task 2' : 'Task 1';
}

export function writingTypeLabel(task) {
  if (!task) return '—';
  if (task.taskType === 'task2') {
    return WRITING_ESSAY_TYPES.find(([id]) => id === task.essayType)?.[1] || 'Essay';
  }
  return WRITING_VISUAL_TYPES.find(([id]) => id === task.visualType)?.[1] || 'Visual';
}

export function taskToWritingPrompt(task) {
  if (!task) return null;
  return {
    taskType: task.taskType,
    promptText: task.promptHtml || '',
    chartImageUrl: task.chartImageUrl || null,
    minWordCount: task.minWordCount || (task.taskType === 'task2' ? 250 : 150),
  };
}
