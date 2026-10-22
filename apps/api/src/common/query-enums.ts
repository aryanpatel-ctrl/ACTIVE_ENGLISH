/** Allowed values for query-string enums, usable with Nest's ParseEnumPipe. */
export const PRACTICE_SKILLS = {
  reading: 'reading',
  listening: 'listening',
  writing: 'writing',
  writing_task1: 'writing_task1',
  writing_task2: 'writing_task2',
} as const;

export const TASK_TYPES = { task1: 'task1', task2: 'task2' } as const;
