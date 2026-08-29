import { FileCheck2, LayoutDashboard, LayoutTemplate, Library, PenTool, ScrollText, UsersRound } from 'lucide-react';

export const adminNavigation = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/admin/users', label: 'Students & faculty', icon: UsersRound },
  { href: '/admin/papers', label: 'Paper library', icon: Library },
  { href: '/admin/builder', label: 'Reading builder', icon: PenTool },
  { href: '/admin/listening-builder', label: 'Listening builder', icon: PenTool },
  { href: '/admin/listening-assembler', label: 'Listening assembler', icon: LayoutTemplate },

  { href: '/admin/assembler', label: 'Paper assembler', icon: LayoutTemplate },
  { href: '/admin/mocks', label: 'Mock tests', icon: FileCheck2 },
  { href: '/admin/audit', label: 'Audit logs', icon: ScrollText },
];
