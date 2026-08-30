import {
  ClipboardList,
  LayoutDashboard,
  PenLine,
  UserRound,
} from 'lucide-react';

export const facultyNavigation = [
  {
    href: '/faculty',
    label: 'Dashboard',
    icon: LayoutDashboard,
    exact: true,
  },
  {
    href: '/faculty/reviews',
    label: 'Writing queue',
    icon: ClipboardList,
    exact: false,
  },
  {
    href: '/faculty/results',
    label: 'Student bands',
    icon: PenLine,
    exact: false,
  },
  {
    href: '/faculty/profile',
    label: 'Profile',
    icon: UserRound,
  },
];

export const facultyReviewNavHint = {
  href: '/faculty/reviews',
  label: 'Review writing',
  icon: PenLine,
};
