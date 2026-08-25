'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Papa from 'papaparse';
import { z } from 'zod';
import {
  ChevronLeft,
  ChevronRight,
  FileUp,
  MoreHorizontal,
  Plus,
  Search,
  UserCheck,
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
import { Card } from '@/components/ui/card';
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
      onCreated(`${role === 'student' ? 'Student' : 'Faculty member'} created`);
    } catch (err) {
      form.setError('root', {
        message: err instanceof Error ? err.message : 'Could not create account',
      });
    }
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add {role === 'student' ? 'student' : 'faculty member'}</DialogTitle>
          <DialogDescription>
            Create an active institute account. Share the temporary password securely.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          {[
            ['fullName', 'Full name', 'e.g. Aarya Shah', 'text'],
            ['email', 'Email address', 'name@example.com', 'email'],
            ['password', 'Temporary password', 'Minimum 8 characters', 'password'],
          ].map(([name, label, placeholder, type]) => (
            <label key={name} className="block space-y-1.5 text-sm font-medium">
              <span>{label}</span>
              <Input type={type} placeholder={placeholder} {...form.register(name)} />
              {form.formState.errors[name] ? (
                <span className="block text-xs font-normal text-red-600">
                  {form.formState.errors[name].message}
                </span>
              ) : null}
            </label>
          ))}
          {form.formState.errors.root ? (
            <p role="alert" className="text-sm text-red-600">
              {form.formState.errors.root.message}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? 'Creating…' : `Add ${role}`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ImportDialog({ open, onOpenChange, onImported }) {
  const [text, setText] = useState('email,fullName,password\n');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const students = parseStudentCsv(text);
      const result = await bulkImportStudents(students);
      onImported(`Imported ${result.created.length}; skipped ${result.skipped.length}.`);
      onOpenChange(false);
      setText('email,fullName,password\n');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import students from CSV</DialogTitle>
          <DialogDescription>
            Required headers: <code>email,fullName,password</code>. Quoted fields and commas in names are supported.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <textarea
            className="min-h-56 w-full resize-y rounded-md border border-input bg-white p-3 font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30"
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-label="Student CSV data"
          />
          {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              <FileUp /> {busy ? 'Importing…' : 'Validate and import'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function UserDetailsDialog({ userId, onOpenChange }) {
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId) return;
    getUser(userId)
      .then(setUser)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load user'));
  }, [userId]);

  return (
    <Dialog open={Boolean(userId)} onOpenChange={(open) => !open && onOpenChange(null)}>
      <DialogContent className="left-auto right-0 top-0 h-screen max-h-screen w-[min(100%,440px)] max-w-none translate-x-0 translate-y-0 rounded-none border-y-0 border-r-0">
        <DialogHeader>
          <DialogTitle>Account details</DialogTitle>
          <DialogDescription>
            Identity, access status, and role-specific operational information.
          </DialogDescription>
        </DialogHeader>
        {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
        {!user && !error ? <Skeleton className="h-48" /> : null}
        {user ? (
          <div className="space-y-6">
            <div className="flex items-center gap-4 rounded-lg bg-secondary p-4">
              <span className="grid size-12 place-items-center rounded-full bg-foreground text-sm font-bold text-white">{initials(user.fullName)}</span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{user.fullName}</p>
                <p className="truncate text-sm text-muted-foreground">{user.email}</p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div><dt className="text-xs text-muted-foreground">Role</dt><dd className="mt-1 font-semibold capitalize">{user.role}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Status</dt><dd className="mt-1"><Badge variant={user.status === 'active' ? 'success' : 'outline'}>{user.status}</Badge></dd></div>
              <div className="col-span-2"><dt className="text-xs text-muted-foreground">Added</dt><dd className="mt-1 font-semibold">{formatDate(user.createdAt)}</dd></div>
            </dl>
            <div className="rounded-lg border border-border p-4">
              <p className="text-sm font-semibold">{user.role === 'student' ? 'Learning activity' : 'Review workload'}</p>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                {user.role === 'student'
                  ? 'Attempt history and band progress will appear after the assessment engine launches.'
                  : 'Assigned writing reviews and turnaround metrics will appear with the review workflow.'}
              </p>
            </div>
          </div>
        ) : null}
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
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(searchParams.get('action') === 'import');
  const [detailId, setDetailId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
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
      const normalized = Array.isArray(result)
        ? { items: result, total: result.length, page: 1, pageCount: 1, counts: {} }
        : result;
      setItems(normalized.items ?? []);
      setMeta(normalized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load users');
    } finally {
      setLoading(false);
    }
  }, [page, search, status, tab]);

  useEffect(() => {
    const timer = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  const notifyAndReload = async (nextMessage) => {
    setMessage(nextMessage);
    await load();
  };

  const toggleStatus = useCallback(async (user) => {
    const next = user.status === 'active' ? 'inactive' : 'active';
    if (next === 'inactive' && !window.confirm(`Deactivate ${user.fullName}? They will not be able to sign in.`)) {
      return;
    }
    try {
      await updateUserStatus(user.id, next);
      setMessage(`${user.fullName} is now ${next}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  }, [load]);

  const changeTab = (value) => {
    setPage(1);
    router.replace(`/admin/users?tab=${value}`, { scroll: false });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">People</p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">Students & faculty</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Separate operational views for learners and writing reviewers.
          </p>
        </div>
        <div className="flex gap-2">
          {tab === 'student' ? (
            <Button variant="secondary" onClick={() => setImportOpen(true)}>
              <FileUp /> Import CSV
            </Button>
          ) : null}
          <Button onClick={() => setCreateOpen(true)}>
            <Plus /> Add {tab}
          </Button>
        </div>
      </div>

      <Tabs value={tab} onValueChange={changeTab}>
        <TabsList>
          <TabsTrigger value="student">
            Students
          </TabsTrigger>
          <TabsTrigger value="faculty">
            Faculty
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {message ? (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
          {message}
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder={`Search ${tab === 'student' ? 'students' : 'faculty'}…`}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="h-10 rounded-md border border-input bg-white px-3 text-sm"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-secondary/70 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Added</th>
                <th className="px-4 py-3 font-semibold" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                [1, 2, 3, 4].map((row) => (
                  <tr key={row}>
                    <td colSpan={4} className="px-4 py-3"><Skeleton className="h-10" /></td>
                  </tr>
                ))
              ) : items.length ? (
                items.map((user) => (
                  <tr key={user.id} className="hover:bg-secondary/35">
                    <td className="px-4 py-3">
                      <div className="flex min-w-52 items-center gap-3">
                        <span className="grid size-9 place-items-center rounded-full bg-secondary text-[11px] font-bold">
                          {initials(user.fullName)}
                        </span>
                        <div>
                          <p className="font-semibold">{user.fullName}</p>
                          <p className="text-xs text-muted-foreground">{user.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={user.status === 'active' ? 'success' : 'outline'}>{user.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-muted-foreground">{formatDate(user.createdAt)}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleStatus(user)}
                        >
                          {user.status === 'active' ? <UserRoundX /> : <UserCheck />}
                          {user.status === 'active' ? 'Deactivate' : 'Activate'}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          title="Open account details"
                          onClick={() => setDetailId(user.id)}
                        >
                          <MoreHorizontal />
                          <span className="sr-only">More actions</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="px-6 py-16 text-center">
                    <UsersRound className="mx-auto mb-3 size-7 text-muted-foreground" />
                    <p className="font-semibold">No {tab === 'student' ? 'students' : 'faculty'} found</p>
                    <p className="mt-1 text-sm text-muted-foreground">Adjust filters or add the first account.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-border px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted-foreground">
            {meta.total ?? 0} total · {meta.counts?.active ?? 0} active
          </p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Page {meta.page ?? page} of {Math.max(meta.pageCount ?? 1, 1)}
            </span>
            <Button variant="secondary" size="icon" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
              <ChevronLeft /><span className="sr-only">Previous page</span>
            </Button>
            <Button variant="secondary" size="icon" disabled={page >= (meta.pageCount ?? 1)} onClick={() => setPage((value) => value + 1)}>
              <ChevronRight /><span className="sr-only">Next page</span>
            </Button>
          </div>
        </div>
      </Card>

      <UserFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        role={tab}
        onCreated={notifyAndReload}
      />
      <ImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={notifyAndReload}
      />
      <UserDetailsDialog key={detailId ?? 'closed'} userId={detailId} onOpenChange={setDetailId} />
    </div>
  );
}
