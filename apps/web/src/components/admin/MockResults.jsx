'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FilePenLine,
  Loader2,
  UsersRound,
} from 'lucide-react';
import { getMockResults } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

function formatBand(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(1);
}

function formatSubmitted(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function attemptVariant(status) {
  if (status === 'completed') return 'success';
  if (status === 'in_progress') return 'warning';
  return 'outline';
}

function attemptLabel(status) {
  if (status === 'completed') return 'Completed';
  if (status === 'in_progress') return 'In progress';
  return 'Not started';
}

function reviewVariant(status) {
  if (status === 'completed') return 'success';
  if (status === 'pending') return 'warning';
  return 'outline';
}

function reviewLabel(status) {
  if (status === 'completed') return 'Reviewed';
  if (status === 'pending') return 'Pending review';
  return 'No writing yet';
}

function initials(name) {
  return String(name)
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

export default function MockResults({ mockId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  useEffect(() => {
    let cancelled = false;
    getMockResults(mockId)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Could not load mock results');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mockId]);

  const students = useMemo(() => {
    const rows = data?.students ?? [];
    return rows.filter((row) => {
      const matchesStatus = !statusFilter || row.status === statusFilter;
      const query = search.trim().toLowerCase();
      const matchesSearch =
        !query ||
        row.fullName.toLowerCase().includes(query) ||
        row.email.toLowerCase().includes(query);
      return matchesStatus && matchesSearch;
    });
  }, [data, search, statusFilter]);

  if (loading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <Skeleton key={item} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-80" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error || 'Mock results unavailable'}
      </div>
    );
  }

  const { mock, summary } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <Button asChild variant="ghost" size="sm" className="-ml-2 mb-3">
            <Link href="/admin/mocks">
              <ArrowLeft /> Mock tests
            </Link>
          </Button>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Mock operations
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-[-0.04em]">{mock.title}</h1>
            <Badge variant={mock.status === 'completed' || mock.status === 'live' ? 'success' : mock.status === 'cancelled' ? 'outline' : 'warning'}>
              {mock.status}
            </Badge>
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Assignment progress, skill band scores, and writing review backlog for this mock.
          </p>
        </div>
        <Button asChild variant="secondary">
          <Link href={`/admin/mocks/${mock.id}`}>Edit composition</Link>
        </Button>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Mock result metrics">
        <Card className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Assigned</p>
              <p className="mt-3 text-3xl font-semibold tracking-[-0.05em]">{summary.assigned}</p>
              <p className="mt-1 text-xs text-muted-foreground">Students on this mock</p>
            </div>
            <span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
              <UsersRound className="size-4" />
            </span>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Attempted</p>
              <p className="mt-3 text-3xl font-semibold tracking-[-0.05em]">{summary.attempted}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {summary.completed} completed · {summary.completionRate}% done
              </p>
            </div>
            <span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
              <ClipboardList className="size-4" />
            </span>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Average overall</p>
              <p className="mt-3 text-3xl font-semibold tracking-[-0.05em]">
                {formatBand(summary.averageOverall)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">From completed overall bands</p>
            </div>
            <span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
              <BarChart3 className="size-4" />
            </span>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Pending writing reviews</p>
              <p className="mt-3 text-3xl font-semibold tracking-[-0.05em]">
                {summary.pendingWritingReviews}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Waiting for faculty marking</p>
            </div>
            <span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
              <FilePenLine className="size-4" />
            </span>
          </div>
        </Card>
      </section>

      <Card className="overflow-hidden">
        <CardHeader>
          <div>
            <h2 className="font-semibold">Student results</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Reading, Listening, Writing, overall band, and attempt status.
            </p>
          </div>
        </CardHeader>
        <div className="flex flex-col gap-3 border-b border-border px-5 pb-4 sm:flex-row sm:items-center">
          <Input
            className="sm:max-w-sm"
            placeholder="Search student name or email…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select
            className="h-10 rounded-md border border-input bg-white px-3 text-sm"
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filter by attempt status"
          >
            <option value="">All statuses</option>
            <option value="not_started">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="border-b border-border bg-secondary/70 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-semibold">Student</th>
                <th className="px-4 py-3 font-semibold">R</th>
                <th className="px-4 py-3 font-semibold">L</th>
                <th className="px-4 py-3 font-semibold">W</th>
                <th className="px-4 py-3 font-semibold">Overall</th>
                <th className="px-4 py-3 font-semibold">Attempt</th>
                <th className="px-4 py-3 font-semibold">Writing review</th>
                <th className="px-4 py-3 font-semibold">Submitted</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {students.length ? (
                students.map((student) => (
                  <tr key={student.assignmentId} className="hover:bg-secondary/35">
                    <td className="px-4 py-3">
                      <div className="flex min-w-52 items-center gap-3">
                        <span className="grid size-9 place-items-center rounded-full bg-secondary text-[11px] font-bold">
                          {initials(student.fullName)}
                        </span>
                        <div>
                          <p className="font-semibold">{student.fullName}</p>
                          <p className="text-xs text-muted-foreground">{student.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{formatBand(student.readingBandScore)}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{formatBand(student.listeningBandScore)}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{formatBand(student.writingBandScore)}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{formatBand(student.overallBandScore)}</td>
                    <td className="px-4 py-3">
                      <Badge variant={attemptVariant(student.status)}>
                        {student.status === 'in_progress' ? (
                          <Clock3 className="mr-1 size-3" />
                        ) : student.status === 'completed' ? (
                          <CheckCircle2 className="mr-1 size-3" />
                        ) : (
                          <Loader2 className="mr-1 size-3" />
                        )}
                        {attemptLabel(student.status)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={reviewVariant(student.writingReviewStatus)}>
                        {reviewLabel(student.writingReviewStatus)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{formatSubmitted(student.submittedAt)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center">
                    <UsersRound className="mx-auto mb-3 size-7 text-muted-foreground" />
                    <p className="font-semibold">No students match these filters</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardContent className="flex flex-col gap-2 p-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            Demo operational data is seeded for institute walkthroughs. Live scoring and writing review
            workflows will replace these values when the attempt engines ship.
          </p>
          <p className="shrink-0 font-medium text-foreground">
            Showing {students.length} of {summary.assigned}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
