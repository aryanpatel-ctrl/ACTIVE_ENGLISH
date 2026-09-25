'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Key,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Search,
  Settings,
  UserRound,
  X,
} from 'lucide-react';
import { UserRole } from '@ielts/shared';
import { facultyNavigation } from '@/config/faculty-navigation';
import { fetchMe, getStoredAuth, logoutRequest } from '@/lib/auth-client';
import { cn } from '@/lib/cn';
import SiteLogo from '@/components/ui/SiteLogo';
import { Skeleton } from '@/components/ui/skeleton';
import { useSessionGuard } from '@/hooks/useSessionGuard';

const navSections = [
  {
    title: 'FACULTY WORKSPACE',
    items: [
      { href: '/faculty', label: 'Dashboard', icon: LayoutDashboard, exact: true },
      { href: '/faculty/reviews', label: 'Writing Queue', icon: ClipboardList, exact: false },
      { href: '/faculty/results', label: 'Student Bands', icon: PenLine, exact: false },
    ],
  },
  {
    title: 'ACCOUNT',
    items: [
      { href: '/faculty/profile', label: 'Profile Settings', icon: UserRound, exact: true },
    ],
  },
];

function navIsActive(item, pathname) {
  if (item.exact || item.href === '/faculty' || item.href === '/faculty/profile') {
    return pathname === item.href;
  }
  return pathname.startsWith(item.href);
}

export default function FacultyShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState(() => {
    if (typeof window === 'undefined') return null;
    const stored = getStoredAuth();
    return stored?.user && stored.user.role === UserRole.FACULTY ? stored.user : null;
  });
  // Always false for the first render. Seeding this from localStorage made the
  // server emit the loading skeleton while the client emitted the full shell,
  // which is the hydration mismatch React reported. The effect below flips it
  // straight after mount, so the skeleton is still momentary.
  const [ready, setReady] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useSessionGuard({ enabled: ready });

  useEffect(() => {
    // Recovers what the initialiser used to do, but after hydration.
    const stored = getStoredAuth();
    if (stored?.user && stored.user.role === UserRole.FACULTY) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only value; see above
      setReady(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const me = await fetchMe();
        if (cancelled) return;
        if (me.role !== UserRole.FACULTY) {
          router.replace('/login');
          return;
        }
        setUser(me);
        setReady(true);
      } catch (err) {
        if (cancelled) return;
        const stored = getStoredAuth();
        if (!stored?.user || stored.user.role !== UserRole.FACULTY) {
          await logoutRequest();
          if (!cancelled) router.replace('/login');
        }
      }
    }

    boot();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const current = useMemo(() => {
    for (const section of navSections) {
      const match = section.items.find((item) => navIsActive(item, pathname));
      if (match) return match;
    }
    return null;
  }, [pathname]);

  const handleLogout = async () => {
    await logoutRequest();
    router.replace('/login');
  };

  if (!ready || !user) {
    return (
      <div className="min-h-screen bg-[#fafafa] p-6" aria-label="Loading faculty portal">
        <div className="mx-auto grid max-w-7xl gap-5 md:grid-cols-[220px_1fr]">
          <Skeleton className="hidden h-[calc(100vh-3rem)] rounded-xl md:block bg-[#e5e7eb]" />
          <div className="space-y-5">
            <Skeleton className="h-14 rounded-xl bg-[#e5e7eb]" />
            <Skeleton className="h-32 rounded-xl bg-[#e5e7eb]" />
            <Skeleton className="h-80 rounded-xl bg-[#e5e7eb]" />
          </div>
        </div>
      </div>
    );
  }

  const renderSidebar = (collapsed = false) => (
    <div className="flex h-full flex-col justify-between overflow-hidden bg-[#f8f9fa] text-[#1f2328] select-none">
      {/* ── Top Section (Back Link / Collapse Toggle + Nav Links) ── */}
      <div className="overflow-y-auto overflow-x-hidden">
        {/* Top Back Link matching Student shell */}
        <div className={cn('pt-3 px-2.5 pb-1', collapsed && 'px-1.5 flex justify-center')}>
          {collapsed ? (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="flex size-9 items-center justify-center rounded-xl text-[#383d45] hover:bg-[#eaebeb] transition-colors"
              title="Expand sidebar"
            >
              <ChevronRight className="size-4 text-[#565b61]" />
            </button>
          ) : (
            <Link
              href="/faculty"
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13.5px] font-normal text-[#383d45] hover:bg-[#eaebeb] transition-colors"
            >
              <ChevronLeft className="size-4 text-[#565b61] shrink-0" />
              <span className="truncate">Faculty Desk</span>
            </Link>
          )}
        </div>

        {/* ── Navigation Sections ── */}
        <div className={cn('space-y-3 px-2 py-1', collapsed && 'px-1.5 space-y-2')}>
          {navSections.map((sec) => (
            <div key={sec.title} className="space-y-0.5">
              {!collapsed && (
                <p className="px-3 pb-0.5 pt-1 text-[11px] font-medium uppercase tracking-[0.06em] text-[#71767d] truncate">
                  {sec.title}
                </p>
              )}
              {sec.items.map((item) => {
                const Icon = item.icon;
                const active = navIsActive(item, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      'group flex items-center rounded-xl text-[13.5px] transition-colors',
                      collapsed
                        ? 'size-9 mx-auto justify-center'
                        : 'h-[38px] gap-3 px-3',
                      active
                        ? 'bg-[#e8eaeb] text-[#1f2328] font-medium shadow-2xs'
                        : 'text-[#383d45] font-normal hover:bg-[#eaebec] hover:text-[#1f2328]',
                    )}
                  >
                    <Icon
                      className={cn(
                        'size-4 shrink-0',
                        active ? 'text-[#1f2328]' : 'text-[#4a4f57] group-hover:text-[#1f2328]',
                      )}
                      strokeWidth={1.8}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* ── Bottom Section (Action Buttons + User Profile) ── */}
      <div className={cn('p-3 space-y-2', collapsed && 'p-1.5 space-y-1.5 flex flex-col items-center')}>
        {/* Action Buttons */}
        {collapsed ? (
          <div className="flex flex-col gap-1.5 items-center">
            <Link
              href="/faculty/profile"
              className="flex size-8 items-center justify-center rounded-xl border border-[#d8dce0] bg-white text-[#4a4f57] hover:bg-[#f3f4f6] hover:text-[#1f2328] transition-colors shadow-2xs"
              title="Settings"
            >
              <Settings className="size-3.5" strokeWidth={1.75} />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex size-8 items-center justify-center rounded-xl border border-[#d8dce0] bg-white text-[#4a4f57] hover:bg-[#f3f4f6] hover:text-rose-600 transition-colors shadow-2xs"
              title="Log out"
            >
              <Key className="size-3.5" strokeWidth={1.75} />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              className="flex h-9 items-center justify-center rounded-xl border border-[#d8dce0] bg-white text-[#4a4f57] hover:bg-[#f3f4f6] hover:text-[#1f2328] transition-colors shadow-2xs"
              title="Notifications"
            >
              <Bell className="size-4" strokeWidth={1.75} />
            </button>
            <Link
              href="/faculty/profile"
              className="flex h-9 items-center justify-center rounded-xl border border-[#d8dce0] bg-white text-[#4a4f57] hover:bg-[#f3f4f6] hover:text-[#1f2328] transition-colors shadow-2xs"
              title="Settings"
            >
              <Settings className="size-4" strokeWidth={1.75} />
            </Link>
            <Link
              href="/faculty/reviews"
              className="flex h-9 items-center justify-center rounded-xl border border-[#d8dce0] bg-white text-[#4a4f57] hover:bg-[#f3f4f6] hover:text-[#1f2328] transition-colors shadow-2xs"
              title="Search reviews"
            >
              <Search className="size-4" strokeWidth={1.75} />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="flex h-9 items-center justify-center rounded-xl border border-[#d8dce0] bg-white text-[#4a4f57] hover:bg-[#f3f4f6] hover:text-rose-600 transition-colors shadow-2xs"
              title="Log out"
            >
              <Key className="size-4" strokeWidth={1.75} />
            </button>
          </div>
        )}

        {/* User Account Pill */}
        {collapsed ? (
          <span
            className="grid size-7 place-items-center rounded-full bg-[#1f2328] text-[10px] font-bold text-white shadow-2xs ring-2 ring-[#1f2328]/20 cursor-pointer"
            title={`${user.fullName} (Faculty Reviewer)`}
          >
            {user.fullName
              .split(/\s+/)
              .slice(0, 1)
              .map((part) => part[0])
              .join('')
              .toUpperCase()}
          </span>
        ) : (
          <div className="flex h-11 items-center justify-between rounded-xl border border-[#d8dce0] bg-white px-2.5 shadow-2xs">
            <div className="flex min-w-0 items-center gap-2">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#1f2328] text-[10px] font-bold text-white shadow-2xs ring-2 ring-[#1f2328]/20">
                {user.fullName
                  .split(/\s+/)
                  .slice(0, 1)
                  .map((part) => part[0])
                  .join('')
                  .toUpperCase()}
              </span>
              <span className="truncate text-[12.5px] font-normal text-[#1f2328]">
                {user.fullName}
              </span>
            </div>
            <span className="ml-1 shrink-0 text-[11px] font-medium text-[#565b61]">
              FACULTY
            </span>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-white text-[#1f2328]">
      {/* ── Desktop Sidebar (Dynamic Width: 220px expanded, 56px collapsed) ── */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-[#e2e4e7] bg-[#f8f9fa] overflow-hidden transition-all duration-200 md:flex',
          sidebarCollapsed ? 'w-[56px]' : 'w-[220px]',
        )}
      >
        {renderSidebar(sidebarCollapsed)}
      </aside>

      {/* ── Mobile Sidebar Overlay ── */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu"
          />
          <aside className="relative flex h-full w-[240px] flex-col border-r border-[#e2e4e7] bg-[#f8f9fa] shadow-xl overflow-hidden">
            {renderSidebar(false)}
          </aside>
        </div>
      )}

      {/* ── Main Content Area (Dynamic Left Padding: 220px vs 56px) ── */}
      <div
        className={cn(
          'transition-all duration-200',
          sidebarCollapsed ? 'md:pl-[56px]' : 'md:pl-[220px]',
        )}
      >
        {/* ── Header Bar ── */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#e2e4e7] bg-white px-4 md:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined' && window.innerWidth < 768) {
                  setMobileOpen(true);
                } else {
                  setSidebarCollapsed((prev) => !prev);
                }
              }}
              className="flex size-8 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#4a4f57] hover:bg-[#f3f4f6] hover:text-[#1f2328] transition-colors shadow-2xs"
              title="Toggle sidebar"
            >
              <Menu className="size-4" />
            </button>

            <div className="flex min-w-0 items-center gap-2 text-xs">
              <span className="hidden text-[#71767d] sm:inline">Faculty Desk</span>
              <ChevronRight className="hidden size-3 text-[#a8adb3] sm:block" />
              <span className="truncate font-semibold text-[#1f2328]">
                {current?.label ?? 'Dashboard'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden items-center gap-1.5 rounded-full border border-[#d1fae5] bg-[#ecfdf5] px-2.5 py-1 text-[11px] font-semibold text-[#065f46] sm:inline-flex">
              <span className="size-1.5 animate-pulse rounded-full bg-[#10b981]" />
              Official Examiner Desk
            </span>
            <Link
              href="/faculty/reviews"
              className="hidden items-center gap-1 rounded-full border border-[#dadce0] bg-white px-3 py-1 text-xs font-medium text-[#3c4043] shadow-2xs hover:bg-[#f8f9fa] transition-colors sm:inline-flex"
            >
              <Search className="size-3 text-[#5f6368]" />
              <span>Reviews</span>
            </Link>
          </div>
        </header>

        {/* ── Body Canvas ── */}
        <main className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}
