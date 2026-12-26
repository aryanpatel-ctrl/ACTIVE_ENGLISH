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
import { CountBarChart, MockSkillChart } from '@/components/charts/lazy';
import { getMockResults, releaseMockResults, resendMockResult } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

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
          toast.error(err instanceof Error ? err.message : 'Could not load mock results');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mockId]);

  const reload = () =>
    getMockResults(mockId)
      .then(setData)
      .catch(() => undefined);

  async function releaseNow() {
    if (
      !window.confirm(
        'Release results now to every student who has a band? A student whose Writing is not marked yet will see it as "not given" and get no overall band.',
      )
    ) {
      return;
    }
    try {
      const out = await releaseMockResults(mockId);
      toast.success(`Released to ${out.released} student(s).`);
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not release the results');
    }
  }

  async function resend(assignmentId) {
    try {
      await resendMockResult(mockId, assignmentId);
      toast.success('Result email sent again.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send the email');
    }
  }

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

  const skillChartData = useMemo(
    () =>
      (data?.charts?.skillAverages ?? []).map((row) => ({
        name: row.name,
        average: row.average ?? 0,
        hasData: row.average != null,
      })),
    [data],
  );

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

  if (!data) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-white px-6 py-12 text-center text-sm text-muted-foreground">
        Mock results unavailable.
      </div>
    );
  }

  const { mock, summary, charts } = data;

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
            Mock analytics
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-[-0.04em]">{mock.title}</h1>
            <Badge
              variant={
                mock.status === 'completed' || mock.status === 'live'
                  ? 'success'
                  : mock.status === 'cancelled'
                    ? 'outline'
                    : 'warning'
              }
            >
              {mock.status}
            </Badge>
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Completion, skill averages, writing review backlog, and per-student bands.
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
              <p className="mt-1 text-xs text-muted-foreground">
                {summary.attemptRate ?? 0}% started
              </p>
            </div>
            <span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
              <UsersRound className="size-4" />
            </span>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Completion</p>
              <p className="mt-3 text-3xl font-semibold tracking-[-0.05em]">
                {summary.completionRate}%
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {summary.completed} completed · {summary.inProgress} in progress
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
              <p className="text-xs font-medium text-muted-foreground">Average est. overall</p>
              <p className="mt-3 text-3xl font-semibold tracking-[-0.05em]">
                {formatBand(summary.averageOverall)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                R {formatBand(summary.averageReading)} · L{' '}
                {formatBand(summary.averageListening)} · W{' '}
                {formatBand(summary.averageWriting)}
              </p>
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
              <p className="mt-1 text-xs text-muted-foreground">
                {summary.writingReviewsCompleted ?? 0} reviewed
              </p>
            </div>
            <span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
              <FilePenLine className="size-4" />
            </span>
          </div>
        </Card>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div>
              <h2 className="font-semibold">Attempt status</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                How far students have progressed on this mock.
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-56">
              <CountBarChart data={charts?.statusBreakdown ?? []} xKey="name" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <h2 className="font-semibold">Average band by skill</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Institute averages from scored assignments on this mock.
              </p>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-56">
              <MockSkillChart data={skillChartData} />
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <h2 className="font-semibold">Estimated overall band distribution</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Count of students at each overall band (0.5 steps).
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-56">
            <CountBarChart data={charts?.overallDistribution ?? []} xKey="band" />
          </div>
        </CardContent>
      </Card>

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
                <th className="px-4 py-3 font-semibold">Est. overall</th>
                <th className="px-4 py-3 font-semibold">Attempt</th>
                <th className="px-4 py-3 font-semibold">Writing review</th>
                <th className="px-4 py-3 font-semibold">Result to student</th>
                <th className="px-4 py-3 font-semibold">Submitted</th>
                <th className="px-4 py-3 font-semibold">Integrity</th>
                <th className="px-4 py-3 font-semibold">Sittings</th>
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
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {formatBand(student.readingBandScore)}
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {formatBand(student.listeningBandScore)}
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {formatBand(student.writingBandScore)}
                    </td>
                    <td className="px-4 py-3 font-semibold tabular-nums">
                      {formatBand(student.overallBandScore)}
                    </td>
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
                    <td className="px-4 py-3" data-testid="release-cell">
                      {student.resultsReleasedAt ? (
                        <div className="space-y-1">
                          <Badge variant="success">Released</Badge>
                          {student.writingBandSource === 'ai' ? (
                            <p className="text-[11px] text-muted-foreground">Writing: AI-assessed</p>
                          ) : null}
                          <button
                            type="button"
                            className="block text-[11px] font-semibold text-primary hover:underline"
                            onClick={() => void resend(student.assignmentId)}
                          >
                            Resend email
                          </button>
                        </div>
                      ) : student.status === 'not_started' ? (
                        <span className="text-muted-foreground">Not sat</span>
                      ) : (
                        <Badge variant="warning">Waiting for marking</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatSubmitted(student.submittedAt)}
                    </td>
                    <td className="px-4 py-3 tabular-nums">
                      {student.integrity?.leaveCount ?? 0} leaves
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {['reading', 'listening', 'writing'].map((skill) => {
                          const sitting = student.attempts?.[skill];
                          if (!sitting) return null;
                          return (
                            <Button key={skill} asChild size="sm" variant="ghost">
                              <Link href={`/admin/attempts/${sitting.id}`}>
                                {skill[0].toUpperCase()}
                              </Link>
                            </Button>
                          );
                        })}
                        <Button asChild size="sm" variant="secondary">
                          <Link href={`/admin/users/${student.studentId}`}>Student</Link>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={12} className="px-6 py-16 text-center">
                    <UsersRound className="mx-auto mb-3 size-7 text-muted-foreground" />
                    <p className="font-semibold">No students match these filters</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <CardContent className="flex items-center justify-between border-t border-border px-5 py-3 text-sm text-muted-foreground">
          <div className="space-y-1">
            <p>
              Students see their result only when it is released: after every paper they sat is marked
              {data.mock?.writingMarking === 'ai' ? ' (Writing is assessed by AI on this mock)' : ' (Writing is scored by faculty on this mock)'}.
            </p>
            <p data-testid="release-counts">
              {summary.resultsReleased ?? 0} released · {summary.awaitingRelease ?? 0} waiting
              {summary.awaitingRelease ? (
                <button
                  type="button"
                  className="ml-3 font-semibold text-primary hover:underline"
                  onClick={() => void releaseNow()}
                >
                  Release now to everyone waiting
                </button>
              ) : null}
            </p>
          </div>
          <p className="shrink-0 font-medium text-foreground">
            Showing {students.length} of {summary.assigned}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
