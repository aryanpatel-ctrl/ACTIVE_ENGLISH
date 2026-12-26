'use client';

import { useLatestRequest } from '@/hooks/useLatestRequest';
import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, FileUp, MoreHorizontal, Plus, Search, UserCheck, UserRoundX, UsersRound } from 'lucide-react';
import { listUsers, updateUserStatus } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs } from '@/components/ui/tabs';
import { toast } from 'sonner';
import UserFormDialog from './users/UserFormDialog';
import StudentImportDialog from './users/StudentImportDialog';
import UserDetailsDialog from './users/UserDetailsDialog';
import { formatDate, initials } from './users/user-utils';

const PAGE_SIZE = 20;

export default function UsersAdmin() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tab = searchParams.get('tab') === 'faculty' ? 'faculty' : 'student';
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, pageCount: 1, counts: {} });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(searchParams.get('action') === 'import');
  const [detailId, setDetailId] = useState(null);

  const beginRequest = useLatestRequest();
  const load = useCallback(async () => {
    const request = beginRequest();
    setLoading(true);
    try {
      const result = await listUsers({
        role: tab,
        status,
        search,
        page,
        pageSize: PAGE_SIZE,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });
      if (!request.isCurrent()) return; // a newer search has started; this answer is for old input
      const normalized = Array.isArray(result)
        ? { items: result, total: result.length, page: 1, pageCount: 1, counts: {} }
        : result;
      setItems(normalized.items ?? []);
      setMeta(normalized);
    } catch (err) {
      if (request.isCurrent()) toast.error(err instanceof Error ? err.message : 'Could not load users');
    } finally {
      if (request.isCurrent()) setLoading(false);
    }
  }, [beginRequest, page, search, status, tab]);

  useEffect(() => {
    const timer = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  const notifyAndReload = async (nextMessage) => {
    toast.success(nextMessage);
    await load();
  };

  const toggleStatus = useCallback(async (user) => {
    const next = user.status === 'active' ? 'inactive' : 'active';
    if (next === 'inactive' && !window.confirm(`Deactivate ${user.fullName}? They will not be able to sign in.`)) {
      return;
    }
    try {
      await updateUserStatus(user.id, next);
      toast.success(`${user.fullName} is now ${next}.`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Status update failed');
    }
  }, [load]);

  const changeTab = (value) => {
    setPage(1);
    router.replace(`/admin/users?tab=${value}`, { scroll: false });
  };

  return (
    <div className="space-y-6">
      {/* ── Top Header ── */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[10.5px] font-bold text-blue-700 mb-2">
            <span>◆</span>
            <span>User Identity Directory</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            Students & Faculty
          </h1>
          <p className="mt-1 text-xs text-[#71767d]">
            Manage test candidates, assign roles, inspect attempt records, and control portal access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {tab === 'student' && (
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#d8dce0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
            >
              <FileUp className="size-3.5 text-[#565b61]" />
              <span>Import CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
          >
            <Plus className="size-3.5" />
            <span>Add {tab === 'student' ? 'Student' : 'Faculty'}</span>
          </button>
        </div>
      </div>

      {/* ── Tabs & Filter Controls ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#d8dce0] bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => changeTab('student')}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'student'
                ? 'bg-[#1f2328] text-white shadow-2xs'
                : 'text-[#71767d] hover:text-[#1f2328]'
            }`}
          >
            Students
          </button>
          <button
            type="button"
            onClick={() => changeTab('faculty')}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'faculty'
                ? 'bg-[#1f2328] text-white shadow-2xs'
                : 'text-[#71767d] hover:text-[#1f2328]'
            }`}
          >
            Faculty
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#71767d]" />
            <input
              type="text"
              placeholder={`Search ${tab === 'student' ? 'students' : 'faculty'}…`}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-xl border border-[#d8dce0] bg-white pl-9 pr-3 text-xs text-[#1f2328] placeholder:text-[#71767d] focus:border-[#C86D3B] focus:outline-none shadow-2xs"
            />
          </div>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-[#d8dce0] bg-white px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none shadow-2xs"
          >
            <option value="">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* ── User Table Card ── */}
      <div className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#f0f1f2] bg-[#f8f9fa] text-[10.5px] font-bold uppercase tracking-wider text-[#71767d]">
              <tr>
                <th className="px-5 py-3.5">User Identity</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Enrolled Date</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f2]">
              {loading ? (
                [1, 2, 3, 4].map((row) => (
                  <tr key={row}>
                    <td colSpan={4} className="px-5 py-4">
                      <Skeleton className="h-10 rounded-xl bg-[#e5e7eb]" />
                    </td>
                  </tr>
                ))
              ) : items.length ? (
                items.map((user) => (
                  <tr key={user.id} className="hover:bg-[#f8f9fa]/70 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex min-w-52 items-center gap-3">
                        <span className="grid size-9 place-items-center rounded-full bg-[#f8f9fa] border border-[#e5e7eb] text-xs font-bold text-[#1f2328]">
                          {initials(user.fullName)}
                        </span>
                        <div>
                          <p className="font-bold text-[#1f2328]">{user.fullName}</p>
                          <p className="text-[11px] text-[#71767d]">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                          user.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-neutral-100 text-neutral-700 border border-neutral-300'
                        }`}
                      >
                        {user.status === 'active' ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <span className="text-[#71767d]">{formatDate(user.createdAt)}</span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleStatus(user)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f2328] hover:bg-[#f8f9fa] transition-colors"
                        >
                          {user.status === 'active' ? (
                            <>
                              <UserRoundX className="size-3 text-rose-600" />
                              <span>Deactivate</span>
                            </>
                          ) : (
                            <>
                              <UserCheck className="size-3 text-emerald-600" />
                              <span>Activate</span>
                            </>
                          )}
                        </button>
                        {tab === 'student' && (
                          <Link
                            href={`/admin/users/${user.id}`}
                            className="inline-flex items-center rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f2328] hover:bg-[#f8f9fa] transition-colors"
                          >
                            Attempts
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => setDetailId(user.id)}
                          className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#71767d] hover:text-[#1f2328] hover:bg-[#f8f9fa] transition-colors"
                          title="Account details"
                        >
                          <MoreHorizontal className="size-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="px-6 py-16 text-center">
                    <UsersRound className="mx-auto mb-3 size-8 text-[#71767d]" />
                    <p className="font-bold text-[#1f2328]">No {tab === 'student' ? 'students' : 'faculty'} found</p>
                    <p className="mt-1 text-xs text-[#71767d]">Adjust search filter or add the first account.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ── Pagination Footer ── */}
        <div className="flex items-center justify-between border-t border-[#f0f1f2] px-5 py-3 text-xs text-[#71767d]">
          <span>{meta.total ?? 0} {tab === 'student' ? 'students' : 'faculty members'}</span>
          <div className="flex items-center gap-2">
            <span>Page {meta.page ?? page} of {Math.max(meta.pageCount ?? 1, 1)}</span>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((v) => v - 1)}
              className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#1f2328] disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= (meta.pageCount ?? 1)}
              onClick={() => setPage((v) => v + 1)}
              className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#1f2328] disabled:opacity-40"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Dialogs */}
      <UserFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        role={tab}
        onCreated={notifyAndReload}
      />
      <StudentImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={notifyAndReload}
      />
      <UserDetailsDialog
        userId={detailId}
        onOpenChange={setDetailId}
      />
    </div>
  );
}
