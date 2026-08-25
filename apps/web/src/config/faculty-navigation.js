import {
  ClipboardList,
  LayoutDashboard,
  PenLine,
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
];

export const facultyReviewNavHint = {
  href: '/faculty/reviews',
  label: 'Review writing',
  icon: PenLine,
};
