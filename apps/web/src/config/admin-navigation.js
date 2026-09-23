import {
  AudioLines,
  BookOpen,
  BookOpenCheck,
  ClipboardCheck,
  FileText,
  Headphones,
  LayoutDashboard,
  Library,
  PenLine,
  ShieldCheck,
  UserRound,
  UsersRound,
} from 'lucide-react';

export const adminNavGroups = [
  {
    title: 'Workspace',
    items: [
      { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
      { href: '/admin/users', label: 'Students & faculty', icon: UsersRound },
      { href: '/admin/papers', label: 'Paper library', icon: Library },
      { href: '/admin/profile', label: 'Profile', icon: UserRound },
    ],
  },
  {
    title: 'Reading',
    items: [
      { href: '/admin/builder', label: 'Builder', crumb: 'Reading builder', icon: BookOpen },
      { href: '/admin/assembler', label: 'Assembler', crumb: 'Reading assembler', icon: BookOpenCheck },
    ],
  },
  {
    title: 'Listening',
    items: [
      { href: '/admin/listening-builder', label: 'Builder', crumb: 'Listening builder', icon: Headphones },
      { href: '/admin/listening-assembler', label: 'Assembler', crumb: 'Listening assembler', icon: AudioLines },
    ],
  },
  {
    title: 'Writing',
    items: [
      { href: '/admin/writing-builder', label: 'Builder', crumb: 'Writing builder', icon: PenLine },
      { href: '/admin/writing-assembler', label: 'Assembler', crumb: 'Writing assembler', icon: FileText },
    ],
  },
  {
    title: 'Exams',
    items: [
      { href: '/admin/mocks', label: 'Mock tests', icon: ClipboardCheck },
      { href: '/admin/audit', label: 'Audit logs', icon: ShieldCheck },
    ],
  },
];

export const adminNavigation = adminNavGroups.flatMap((group) =>
  group.items.map((item) => ({
    ...item,
    crumb: item.crumb ?? item.label,
  })),
);
