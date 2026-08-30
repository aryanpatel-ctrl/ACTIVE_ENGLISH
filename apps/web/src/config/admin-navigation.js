import {
  FileCheck2,
  LayoutDashboard,
  LayoutTemplate,
  Library,
  PenTool,
  ScrollText,
  UsersRound,
} from 'lucide-react';

export const adminNavGroups = [
  {
    title: 'Workspace',
    items: [
      { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
      { href: '/admin/users', label: 'Students & faculty', icon: UsersRound },
      { href: '/admin/papers', label: 'Paper library', icon: Library },
      { href: '/admin/profile', label: 'Profile', icon: PenTool },
    ],
  },
  {
    title: 'Reading',
    items: [
      { href: '/admin/builder', label: 'Builder', crumb: 'Reading builder', icon: PenTool },
      { href: '/admin/assembler', label: 'Assembler', crumb: 'Reading assembler', icon: LayoutTemplate },
    ],
  },
  {
    title: 'Listening',
    items: [
      { href: '/admin/listening-builder', label: 'Builder', crumb: 'Listening builder', icon: PenTool },
      { href: '/admin/listening-assembler', label: 'Assembler', crumb: 'Listening assembler', icon: LayoutTemplate },
    ],
  },
  {
    title: 'Writing',
    items: [
      { href: '/admin/writing-builder', label: 'Builder', crumb: 'Writing builder', icon: PenTool },
      { href: '/admin/writing-assembler', label: 'Assembler', crumb: 'Writing assembler', icon: LayoutTemplate },
    ],
  },
  {
    title: 'Exams',
    items: [
      { href: '/admin/mocks', label: 'Mock tests', icon: FileCheck2 },
      { href: '/admin/audit', label: 'Audit logs', icon: ScrollText },
    ],
  },
];

export const adminNavigation = adminNavGroups.flatMap((group) =>
  group.items.map((item) => ({
    ...item,
    crumb: item.crumb ?? item.label,
  })),
);
