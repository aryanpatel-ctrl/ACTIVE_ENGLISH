'use client';

import { useLatestRequest } from '@/hooks/useLatestRequest';
import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Papa from 'papaparse';
import { z } from 'zod';
import {
  ChevronLeft,
  ChevronRight,
  FileUp,
  GraduationCap,
  MoreHorizontal,
  Plus,
  Search,
  UserCheck,
  UserRound,
  UserRoundX,
  UsersRound,
} from 'lucide-react';
import {
  bulkImportStudents,
  createUser,
  getUser,
  listUsers,
  updateUserStatus,
} from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';

const PAGE_SIZE = 20;

const userSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter the full name'),
  email: z.string().trim().email('Enter a valid email'),
  password: z.string().min(8, 'Use at least 8 characters'),
});

function formatDate(value) {
  return new Intl.DateTimeFormat('en', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value));
}

function initials(name) {
  return String(name)
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

function parseStudentCsv(text) {
  const parsed = Papa.parse(text.trim(), {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
    transform: (value) => value.trim(),
  });
  if (parsed.errors.length) throw new Error(parsed.errors[0].message);

  const rows = parsed.data.map((row, index) => {
    const candidate = {
      email: row.email,
      fullName: row.fullName ?? row.name,
      password: row.password,
    };
    const result = userSchema.safeParse(candidate);
    if (!result.success) {
      throw new Error(`Row ${index + 2}: ${result.error.issues[0].message}`);
    }
    return result.data;
  });
  if (!rows.length) throw new Error('CSV has no student rows');
  return rows;
}

function UserFormDialog({ open, onOpenChange, role, onCreated }) {
  const form = useForm({
    resolver: zodResolver(userSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  });

  const submit = form.handleSubmit(async (values) => {
    try {
      await createUser({ ...values, role });
      form.reset();
      onOpenChange(false);
      onCreated(`Added ${values.fullName} as ${role}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create user');
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl p-6 bg-white">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[#1f2328]">Add {role === 'student' ? 'Student' : 'Faculty Member'}</DialogTitle>
          <DialogDescription className="text-xs text-[#71767d]">
            Credentials can be changed by the user upon first login.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4 pt-2 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-[#1f2328]">Full Name</label>
            <Input className="h-10 rounded-xl" {...form.register('fullName')} placeholder="Aarav Sharma" />
            {form.formState.errors.fullName && (
              <p className="text-rose-600 text-[11px]">{form.formState.errors.fullName.message}</p>
            )}
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-[#1f2328]">Email Address</label>
            <Input className="h-10 rounded-xl" type="email" {...form.register('email')} placeholder="student@ieltsedge.in" />
            {form.formState.errors.email && (
              <p className="text-rose-600 text-[11px]">{form.formState.errors.email.message}</p>
            )}
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-[#1f2328]">Temporary Password</label>
            <Input className="h-10 rounded-xl" type="password" {...form.register('password')} placeholder="Min. 8 characters" />
            {form.formState.errors.password && (
              <p className="text-rose-600 text-[11px]">{form.formState.errors.password.message}</p>
            )}
          </div>
          <DialogFooter className="pt-2">
            <Button type="button" variant="secondary" className="rounded-xl" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting} className="rounded-xl bg-[#1f2328] hover:bg-[#C86D3B]">
              {form.formState.isSubmitting ? 'Creating…' : `Add ${role}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function StudentImportDialog({ open, onOpenChange, onImported }) {
  const [text, setText] = useState(
    'fullName,email,password\nAarav Sharma,aarav@example.com,Student123!\nPriya Patel,priya@example.com,Student123!',
  );
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const rows = parseStudentCsv(text);
      const result = await bulkImportStudents(rows);
      onOpenChange(false);
      onImported(`Imported ${result.created ?? rows.length} students.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl rounded-2xl p-6 bg-white">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold text-[#1f2328]">Import Students via CSV</DialogTitle>
          <DialogDescription className="text-xs text-[#71767d]">
            Paste CSV data with headers: <code className="rounded bg-[#f8f9fa] px-1.5 py-0.5 font-mono text-[#1f2328]">fullName, email, password</code>.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          <textarea
            className="min-h-52 w-full resize-y rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] p-3 font-mono text-xs text-[#1f2328] outline-none focus:border-[#C86D3B] focus:ring-1 focus:ring-[#C86D3B]"
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-label="Student CSV data"
          />
          <DialogFooter>
            <Button type="button" variant="secondary" className="rounded-xl" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy} className="rounded-xl bg-[#1f2328] hover:bg-[#C86D3B]">
              <FileUp className="size-4" /> {busy ? 'Importing…' : 'Validate & Import'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function UserDetailsDialog({ userId, onOpenChange }) {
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
