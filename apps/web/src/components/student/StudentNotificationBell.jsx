'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { toast } from 'sonner';
import {
  listStudentNotifications,
  markAllStudentNotificationsRead,
  markStudentNotificationRead,
} from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useVisibleInterval } from '@/hooks/useVisibleInterval';
import { safeNotificationLink } from '@/lib/safe-link';

export default function StudentNotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const panelRef = useRef(null);
  const knownIdsRef = useRef(null);
  const toastingRef = useRef(false);

  const load = async ({ announce } = { announce: true }) => {
    try {
      const data = await listStudentNotifications();
      const nextItems = data.items ?? [];
      const nextUnread = data.unreadCount ?? 0;

      if (announce && knownIdsRef.current) {
        const known = knownIdsRef.current;
        const fresh = nextItems.filter(
          (row) => !row.isRead && !known.has(row.id),
        );
        if (fresh.length && !toastingRef.current) {
          toastingRef.current = true;
          for (const row of fresh.slice(0, 3)) {
            toast.info(row.title, {
              description: row.message,
              action: safeNotificationLink(row.linkUrl)
                ? {
                    label: 'View',
                    onClick: () => {
                      window.location.assign(safeNotificationLink(row.linkUrl));
                    },
                  }
                : undefined,
            });
          }
          if (fresh.length > 3) {
            toast.info(`${fresh.length - 3} more notification${fresh.length - 3 === 1 ? '' : 's'}`);
          }
          toastingRef.current = false;
        }
      }

      knownIdsRef.current = new Set(nextItems.map((row) => row.id));
      setItems(nextItems);
      setUnreadCount(nextUnread);
    } catch {
      /* ignore transient errors in shell */
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch / prop sync, tracked for the exam-shell refactor
    load({ announce: false });
    const onFocus = () => load({ announce: true });
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  // Poll only while the tab is visible; a returning tab refreshes at once.
  useVisibleInterval(() => load({ announce: true }), 15000);

  useEffect(() => {
    if (!open) return undefined;
    function onDocClick(event) {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const handleOpen = async () => {
    setOpen((value) => !value);
    await load({ announce: false });
  };

  const handleRead = async (notification) => {
    if (!notification.isRead) {
      try {
        await markStudentNotificationRead(notification.id);
        setItems((prev) =>
          prev.map((row) =>
            row.id === notification.id ? { ...row, isRead: true } : row,
          ),
        );
        setUnreadCount((count) => Math.max(0, count - 1));
      } catch {
        /* ignore */
      }
    }
    setOpen(false);
  };

  const handleReadAll = async () => {
    try {
      await markAllStudentNotificationsRead();
      setItems((prev) => prev.map((row) => ({ ...row, isRead: true })));
      setUnreadCount(0);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <Button
        variant="ghost"
        size="icon"
        title="Notifications"
        onClick={handleOpen}
        className="relative"
      >
        <Bell />
        {unreadCount > 0 ? (
          <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-4 text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
        <span className="sr-only">Notifications</span>
      </Button>

      {open ? (
        <div className="absolute right-0 top-11 z-50 w-[min(92vw,360px)] overflow-hidden rounded-xl border border-border bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-border px-3 py-2">
            <p className="text-sm font-semibold">Notifications</p>
            {unreadCount > 0 ? (
              <button
                type="button"
                className="text-xs font-medium text-sky-700 hover:underline"
                onClick={handleReadAll}
              >
                Mark all read
              </button>
            ) : null}
          </div>
          <ul className="max-h-80 overflow-auto">
            {items.length === 0 ? (
              <li className="px-4 py-8 text-center text-sm text-muted-foreground">
                No notifications yet.
              </li>
            ) : (
              items.map((notification) => (
                <li key={notification.id}>
                  <Link
                    href={safeNotificationLink(notification.linkUrl) || '/student/results'}
                    onClick={() => handleRead(notification)}
                    className={cn(
                      'block border-b border-border px-4 py-3 text-left transition-colors hover:bg-secondary/50',
                      !notification.isRead && 'bg-sky-50/60',
                    )}
                  >
                    <p className="text-sm font-semibold">{notification.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {notification.message}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {new Date(notification.createdAt).toLocaleString()}
                    </p>
                  </Link>
                </li>
              ))
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
