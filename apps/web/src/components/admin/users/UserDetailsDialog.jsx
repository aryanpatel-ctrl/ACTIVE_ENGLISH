'use client';

import { useEffect, useState } from 'react';
import { getUser } from '@/lib/auth-client';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { formatDate, initials } from './user-utils';

export default function UserDetailsDialog({ userId, onOpenChange }) {
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    getUser(userId)
      .then((next) => {
        if (!cancelled) setUser(next);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Could not load user');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return (
    <Dialog open={Boolean(userId)} onOpenChange={(open) => !open && onOpenChange(null)}>
      <DialogContent className="left-auto right-0 top-0 h-screen max-h-screen w-[min(100%,420px)] max-w-none translate-x-0 translate-y-0 rounded-none border-y-0 border-r-0 bg-white p-6 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[#1f2328]">Account Details</DialogTitle>
          <DialogDescription className="text-xs text-[#71767d]">
            Identity, access permissions, and activity metadata.
          </DialogDescription>
        </DialogHeader>
        {!user ? (
          <div className="space-y-4 pt-4">
            <Skeleton className="h-20 rounded-xl bg-[#e5e7eb]" />
            <Skeleton className="h-32 rounded-xl bg-[#e5e7eb]" />
          </div>
        ) : (
          <div className="space-y-6 pt-4 text-xs">
            <div className="flex items-center gap-3.5 rounded-xl bg-[#f8f9fa] border border-[#e5e7eb] p-4">
              <span className="grid size-12 place-items-center rounded-full bg-[#1f2328] text-sm font-bold text-white shadow-2xs">
                {initials(user.fullName)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[#1f2328]">{user.fullName}</p>
                <p className="truncate text-[11px] text-[#71767d]">{user.email}</p>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-3.5 text-xs">
              <div className="rounded-xl border border-[#f0f1f2] p-3 bg-white">
                <dt className="text-[10.5px] font-semibold text-[#71767d] uppercase">Role</dt>
                <dd className="mt-1 font-bold text-[#1f2328] capitalize">{user.role}</dd>
              </div>
              <div className="rounded-xl border border-[#f0f1f2] p-3 bg-white">
                <dt className="text-[10.5px] font-semibold text-[#71767d] uppercase">Status</dt>
                <dd className="mt-1">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                      user.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
                    }`}
                  >
                    {user.status}
                  </span>
                </dd>
              </div>
              <div className="col-span-2 rounded-xl border border-[#f0f1f2] p-3 bg-white">
                <dt className="text-[10.5px] font-semibold text-[#71767d] uppercase">Enrolled Date</dt>
                <dd className="mt-1 font-bold text-[#1f2328]">{formatDate(user.createdAt)}</dd>
              </div>
            </dl>

            <div className="rounded-xl border border-[#e5e7eb] bg-[#FAF7F2] p-4">
              <p className="font-bold text-[#1f2328]">
                {user.role === 'student' ? 'Student CBT Activity' : 'Faculty Workload'}
              </p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-[#6E6A63]">
                {user.role === 'student'
                  ? 'IELTS-style CBT attempts and 4-criterion AI writing evaluations.'
                  : 'Assigned writing essays and turnaround scoring records.'}
              </p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
