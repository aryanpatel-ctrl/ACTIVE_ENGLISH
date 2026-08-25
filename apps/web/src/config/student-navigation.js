import {
  BookOpenCheck,
  ClipboardList,
  LayoutDashboard,
  Trophy,
} from 'lucide-react';

export const studentNavigation = [
  { href: '/student', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/student/mocks', label: 'My mocks', icon: ClipboardList },
  { href: '/student/practice', label: 'Practice Reading', icon: BookOpenCheck },
  { href: '/student/results', label: 'Results', icon: Trophy },
];
