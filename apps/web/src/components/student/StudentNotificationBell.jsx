'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import {
  listStudentNotifications,
  markAllStudentNotificationsRead,
  markStudentNotificationRead,
} from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

export default function StudentNotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const panelRef = useRef(null);

  const load = async () => {
    try {
      const data = await listStudentNotifications();
      setItems(data.items ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      /* ignore transient errors in shell */
    }
  };

  useEffect(() => {
    load();
    const id = setInterval(load, 30000);
    return () => clearInterval(id);
  }, []);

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
    await load();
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
                    href={notification.linkUrl || '/student/results'}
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
