'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  ChevronRight,
  LogOut,
  Menu,
  PanelLeftClose,
  X,
} from 'lucide-react';
import { UserRole } from '@ielts/shared';
import { adminNavGroups, adminNavigation } from '@/config/admin-navigation';
import { fetchMe, getStoredAuth, logoutRequest } from '@/lib/auth-client';
import { cn } from '@/lib/cn';
import SiteLogo from '@/components/ui/SiteLogo';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useSessionGuard } from '@/hooks/useSessionGuard';

function navIsActive(item, pathname) {
  return item.exact ? pathname === item.href : pathname.startsWith(item.href);
}

export default function AdminShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useSessionGuard({ enabled: ready });

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      const stored = getStoredAuth();
      if (!stored.accessToken) {
        router.replace('/login');
        return;
      }

      try {
        const me = await fetchMe(stored.accessToken);
        if (cancelled) return;
        if (me.role !== UserRole.ADMIN) {
          router.replace('/login');
          return;
        }
        setUser(me);
        setReady(true);
      } catch {
        await logoutRequest();
        if (!cancelled) router.replace('/login');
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
      <div className="min-h-screen bg-background p-6" aria-label="Loading admin portal">
        <div className="mx-auto grid max-w-7xl gap-5 md:grid-cols-[240px_1fr]">
          <Skeleton className="hidden h-[calc(100vh-3rem)] md:block" />
          <div className="space-y-5">
            <Skeleton className="h-16" />
            <Skeleton className="h-32" />
            <Skeleton className="h-80" />
          </div>
        </div>
      </div>
    );
  }

  const sidebar = (
    <>
      <div className="flex h-18 items-center justify-between border-b border-border px-5">
        <Link href="/admin" aria-label="Active English admin overview">
          <SiteLogo height={31} priority />
        </Link>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="md:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <X />
          <span className="sr-only">Close navigation</span>
        </Button>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto p-3" aria-label="Admin navigation">
        {adminNavGroups.map((group) => (
          <div key={group.title}>
            <p className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              {group.title}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = navIsActive(item, pathname);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
                      active
                        ? 'bg-accent text-accent-foreground'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.8} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-3">
        <div className="flex items-center gap-3 rounded-lg px-3 py-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-foreground text-xs font-bold text-white">
            {user.fullName
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join('')
              .toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user.fullName}</p>
            <p className="truncate text-xs text-muted-foreground">Administrator</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0"
            onClick={handleLogout}
            title="Log out"
          >
            <LogOut />
            <span className="sr-only">Log out</span>
          </Button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-border bg-white md:flex">
        {sidebar}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/30"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          />
          <aside className="relative flex h-full w-[min(86vw,280px)] flex-col bg-white">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="md:pl-60">
        <header className="sticky top-0 z-30 flex h-18 items-center justify-between border-b border-border bg-white/95 px-4 backdrop-blur md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="md:hidden"
              onClick={() => setMobileOpen(true)}
            >
              <Menu />
              <span className="sr-only">Open navigation</span>
            </Button>
            <PanelLeftClose className="hidden size-4 text-muted-foreground md:block" />
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-muted-foreground sm:inline">Admin</span>
              <ChevronRight className="hidden size-3 text-muted-foreground sm:block" />
              <span className="truncate font-semibold">{current?.crumb ?? current?.label ?? 'Workspace'}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 sm:inline-flex">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              System online
            </span>
            <Button variant="ghost" size="icon" title="Notifications are coming with student attempts">
              <Bell />
              <span className="sr-only">Notifications</span>
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
