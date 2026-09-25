'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  Key,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { UserRole } from '@ielts/shared';
import { adminNavGroups, adminNavigation } from '@/config/admin-navigation';
import { fetchMe, getStoredAuth, logoutRequest } from '@/lib/auth-client';
import { cn } from '@/lib/cn';
import SiteLogo from '@/components/ui/SiteLogo';
import { Skeleton } from '@/components/ui/skeleton';
import { useSessionGuard } from '@/hooks/useSessionGuard';

function navIsActive(item, pathname) {
  if (item.exact || item.href === '/admin' || item.href === '/student' || item.href === '/faculty') {
    return pathname === item.href;
  }
  return pathname.startsWith(item.href);
}

export default function AdminShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState(() => {
    if (typeof window === 'undefined') return null;
    const stored = getStoredAuth();
    return stored?.user && stored.user.role === UserRole.ADMIN ? stored.user : null;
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
    if (stored?.user && stored.user.role === UserRole.ADMIN) {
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
        if (me.role !== UserRole.ADMIN) {
          router.replace('/login');
          return;
        }
        setUser(me);
        setReady(true);
      } catch (err) {
        if (cancelled) return;
        const stored = getStoredAuth();
        if (!stored?.user || stored.user.role !== UserRole.ADMIN) {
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

  const current = useMemo(
    () =>
      [...adminNavigation]
        .reverse()
        .find((item) => navIsActive(item, pathname)),
    [pathname],
  );

  const handleLogout = async () => {
    await logoutRequest();
    router.replace('/login');
  };

  if (!ready || !user) {
    return (
      <div className="admin-shell min-h-screen bg-[#fafafa] p-6" data-portal="admin" aria-label="Loading admin portal">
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
        {/* Top Header / Back Link matching Student shell */}
        <div className={cn('pt-3 px-2.5 pb-1 flex items-center justify-between', collapsed && 'px-1.5 justify-center')}>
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
              href="/admin"
              className="flex items-center gap-2 rounded-lg px-2 py-1 text-[13.5px] font-normal text-[#383d45] hover:bg-[#eaebeb] transition-colors"
            >
              <ChevronLeft className="size-4 text-[#565b61] shrink-0" />
              <span className="truncate">Admin Dashboard</span>
            </Link>
          )}

          {!collapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              className="hidden md:flex size-8 items-center justify-center rounded-lg text-[#565b61] hover:bg-[#eaebeb] transition-colors"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="size-3.5" />
            </button>
          )}
        </div>

        {/* ── Navigation Sections ── */}
        <div className={cn('space-y-3 px-2 py-1', collapsed && 'px-1.5 space-y-2')}>
          {adminNavGroups.map((group) => (
            <div key={group.title} className="space-y-0.5">
              {!collapsed && (
                <p className="px-3 pb-0.5 pt-1 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#71767d] truncate">
                  {group.title}
                </p>
              )}
              {group.items.map((item) => {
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
              href="/admin/profile"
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
              href="/admin/profile"
              className="flex h-9 items-center justify-center rounded-xl border border-[#d8dce0] bg-white text-[#4a4f57] hover:bg-[#f3f4f6] hover:text-[#1f2328] transition-colors shadow-2xs"
              title="Settings"
            >
              <Settings className="size-4" strokeWidth={1.75} />
            </Link>
            <Link
              href="/admin/papers"
              className="flex h-9 items-center justify-center rounded-xl border border-[#d8dce0] bg-white text-[#4a4f57] hover:bg-[#f3f4f6] hover:text-[#1f2328] transition-colors shadow-2xs"
              title="Search papers"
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
            className="grid size-8 shrink-0 place-items-center rounded-full bg-[#1f2328] text-xs font-semibold text-white shadow-2xs"
            title={`${user.fullName} (Administrator)`}
          >
            {user.fullName
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join('')
              .toUpperCase()}
          </span>
        ) : (
          <div className="flex items-center gap-2.5 rounded-xl border border-[#d8dce0] bg-white px-3 py-2 shadow-2xs">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#1f2328] text-xs font-semibold text-white">
              {user.fullName
                .split(/\s+/)
                .slice(0, 2)
                .map((part) => part[0])
                .join('')
                .toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#1f2328]">{user.fullName}</p>
              <p className="truncate text-[10.5px] text-[#71767d]">Administrator</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="text-[#71767d] hover:text-rose-600 transition-colors"
              title="Log out"
            >
              <LogOut className="size-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="admin-shell min-h-screen bg-[#fafafa] text-[#1f2328]" data-portal="admin">
      {/* Desktop Fixed Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden border-r border-[#e5e7eb] bg-[#f8f9fa] transition-[width] duration-200 ease-in-out md:block overflow-hidden',
          sidebarCollapsed ? 'w-[56px]' : 'w-[230px]',
        )}
      >
        {renderSidebar(sidebarCollapsed)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/30 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          />
          <aside className="relative flex h-full w-[min(86vw,260px)] flex-col bg-[#f8f9fa] shadow-2xl">
            {renderSidebar(false)}
          </aside>
        </div>
      )}

      {/* Main Canvas Area */}
      <div
        className={cn(
          'transition-[padding] duration-200 ease-in-out',
          sidebarCollapsed ? 'md:pl-[56px]' : 'md:pl-[230px]',
        )}
      >
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#e5e7eb] bg-white/95 px-4 backdrop-blur md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex size-8 items-center justify-center rounded-lg text-[#565b61] hover:bg-[#eaebeb] md:hidden"
              aria-label="Open navigation"
            >
              <Menu className="size-5" />
            </button>

            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                className="hidden md:flex size-8 items-center justify-center rounded-lg text-[#565b61] hover:bg-[#eaebeb] transition-colors"
                title="Expand sidebar"
              >
                <PanelLeftOpen className="size-4" />
              </button>
            )}

            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-[#71767d] sm:inline">Admin</span>
              <ChevronRight className="hidden size-3.5 text-[#a8adb3] sm:block" />
              <span className="truncate font-semibold text-[#1f2328]">
                {current?.crumb ?? current?.label ?? 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              System online
            </span>
            <button
              type="button"
              className="flex size-8 items-center justify-center rounded-xl border border-[#d8dce0] bg-white text-[#4a4f57] hover:bg-[#f3f4f6] hover:text-[#1f2328] transition-colors shadow-2xs"
              title="Notifications"
            >
              <Bell className="size-4" />
            </button>
          </div>
        </header>

        {/* Page Content Container */}
        <main className="mx-auto w-full max-w-7xl p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
