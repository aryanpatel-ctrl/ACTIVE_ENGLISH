import {
  BookOpenCheck,
  ClipboardList,
  Headphones,
  LayoutDashboard,
  PenLine,
  Trophy,
  UserRound,
} from 'lucide-react';

export const studentNavigation = [
  { href: '/student', label: 'Dashboard', icon: LayoutDashboard, exact: true },
  { href: '/student/mocks', label: 'My mocks', icon: ClipboardList },
  { href: '/student/practice', label: 'Practice Reading', icon: BookOpenCheck },
  { href: '/student/listening', label: 'Practice Listening', icon: Headphones },
  { href: '/student/writing', label: 'Practice Writing', icon: PenLine },
  { href: '/student/results', label: 'Results', icon: Trophy },
  { href: '/student/profile', label: 'Profile', icon: UserRound },
];
