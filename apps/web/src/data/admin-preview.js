export const students = [
  {
    name: 'Riya Shah',
    test: 'Cambridge 18 · Full Mock',
    band: '7.5',
    reading: 38,
    listening: 35,
    writing: '7.0',
    status: 'Ready',
    email: 'riya.shah@student.local',
    attendance: '94%',
    note: 'Strong reading accuracy. Needs tighter Task 2 conclusions.',
  },
  {
    name: 'Aarav Mehta',
    test: 'Listening Section 3',
    band: '7.0',
    reading: 34,
    listening: 36,
    writing: '6.5',
    status: 'Active',
    email: 'aarav.mehta@student.local',
    attendance: '89%',
    note: 'Listening attempt in progress in Lab 2. Autosave confirmed on server.',
  },
  {
    name: 'Nora Patel',
    test: 'Writing Task 2',
    band: 'Review',
    reading: 31,
    listening: 33,
    writing: 'Pending',
    status: 'Review',
    email: 'nora.patel@student.local',
    attendance: '97%',
    note: 'Essay awaiting teacher feedback against IELTS band descriptors.',
  },
  {
    name: 'Kabir Rao',
    test: 'Reading Test 4',
    band: '8.0',
    reading: 39,
    listening: 37,
    writing: '7.5',
    status: 'Ready',
    email: 'kabir.rao@student.local',
    attendance: '92%',
    note: 'Consistent high band. Candidate for advanced strategy session.',
  },
  {
    name: 'Isha Khan',
    test: 'Full Mock · Version 2',
    band: '6.5',
    reading: 29,
    listening: 31,
    writing: '6.0',
    status: 'Flagged',
    email: 'isha.khan@student.local',
    attendance: '81%',
    note: 'Vocabulary range and time management need focused intervention.',
  },
];

export const previewTabs = [
  { id: 'students', label: 'Students' },
  { id: 'add', label: 'Add student' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'mock', label: 'Create mock test' },
];

export const previewCommands = {
  students: 'Show every student, score, sync state and teacher action in one clean operating view.',
  add: 'Add one student, import a CSV list, or generate secure institute login credentials.',
  analytics: 'Track band movement, module accuracy and writing-review workload.',
  mock: 'Build a full IELTS mock test and launch it to students with strict timers.',
};

export const tabOrder = previewTabs.map((tab) => tab.id);

export const TAB_DURATION = 4000;

export const adminRailIcons = ['⌘', '✦', '↗', '◷', '≡', '✉', '☏', '◎'];
