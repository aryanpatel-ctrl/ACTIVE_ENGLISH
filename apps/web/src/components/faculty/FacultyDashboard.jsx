'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Inbox,
  PenLine,
  Trophy,
} from 'lucide-react';
import { getFacultyOverview } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

const CRITERIA = [
  {
    code: 'TA / TR',
    title: 'Task Achievement',
    detail: 'Part 1 covers the data. Part 2 answers the question fully.',
  },
  {
    code: 'CC',
    title: 'Coherence & cohesion',
    detail: 'Clear paragraphing, logical flow, and linking.',
  },
  {
    code: 'LR',
    title: 'Lexical resource',
    detail: 'Range and precision of vocabulary, including collocation.',
  },
  {
    code: 'GRA',
    title: 'Grammar range & accuracy',
    detail: 'Sentence variety with controlled error rate.',
  },
];

function firstName(fullName) {
  const part = String(fullName || '')
    .trim()
    .split(/\s+/)[0];
  return part || 'Faculty';
}

function taskLabel(taskType) {
  return taskType === 'task2' ? 'Part 2' : 'Part 1';
}

function formatBand(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(1);
}

function formatWhen(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function waitLabel(value) {
  if (!value) return null;
  const minutes = Math.max(0, Math.round((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 60) return `${minutes}m waiting`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h waiting`;
  return `${Math.round(hours / 24)}d waiting`;
}

function statusVariant(status) {
  if (status === 'pending') return 'warning';
  if (status === 'in_review') return 'neutral';
  if (status === 'reviewed') return 'success';
  return 'outline';
}

function statusLabel(status) {
  if (status === 'in_review') return 'In review';
  if (status === 'reviewed') return 'Reviewed';
  return 'Pending';
}

export default function FacultyDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getFacultyOverview()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load overview');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const pending = data?.pending ?? 0;
  const inReview = data?.inReview ?? 0;
  const reviewed = data?.reviewed ?? 0;
  const unassigned = data?.unassigned ?? 0;
  const openCount = pending + inReview;
  const workloadTotal = Math.max(openCount + reviewed, 1);
  const oldestWait = waitLabel(data?.oldestPendingAt);

  const metrics = [
    {
      key: 'pending',
      label: 'Pending',
      value: pending,
      hint: oldestWait || 'Ready to claim and score',
      icon: Clock3,
    },
    {
      key: 'inReview',
      label: 'In review',
      value: inReview,
      hint: inReview ? 'Claimed by you — finish scoring' : 'Nothing in progress',
      icon: PenLine,
    },
    {
      key: 'reviewed',
      label: 'Reviewed',
      value: reviewed,
      hint:
        data?.releasedThisWeek != null
          ? `${data.releasedThisWeek} band${data.releasedThisWeek === 1 ? '' : 's'} this week`
          : 'Bands already released',
      icon: CheckCircle2,
    },
    {
      key: 'unassigned',
      label: 'Unassigned',
      value: unassigned,
      hint: unassigned ? 'Not yet claimed by faculty' : 'Queue is assigned',
      icon: Inbox,
    },
  ];

  const mix = [
    { key: 'pending', label: 'Pending', value: pending, className: 'bg-amber-400' },
    { key: 'inReview', label: 'In review', value: inReview, className: 'bg-sky-500' },
    { key: 'reviewed', label: 'Reviewed', value: reviewed, className: 'bg-emerald-500' },
  ];

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Scoring desk
          </p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">
            Welcome back, {firstName(data?.facultyName)}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Score Writing Part 1 and Part 2 on the four IELTS criteria. Students are notified
            as soon as a band is released.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link href="/faculty/results">
              <Trophy /> Student bands
            </Link>
          </Button>
          <Button asChild>
            <Link href="/faculty/reviews">
              <ClipboardList />
              {openCount ? `Open queue (${openCount})` : 'Open writing queue'}
            </Link>
          </Button>
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Faculty metrics">
        {metrics.map((card) => {
          const Icon = card.icon;
          return (
            <article
              key={card.key}
              className="rounded-xl border border-border bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {card.label}
                  </p>
                  <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">
                    {card.value}
                  </p>
                </div>
                <span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
                  <Icon className="size-4" />
                </span>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">{card.hint}</p>
            </article>
          );
        })}
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
        <div className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold">Workload mix</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {openCount
                ? `${openCount} script${openCount === 1 ? '' : 's'} still need a band.`
                : 'No open scripts. New submissions appear here after students submit Writing.'}
              {data?.mocksAwaitingWriting
                ? ` ${data.mocksAwaitingWriting} mock sitting${data.mocksAwaitingWriting === 1 ? '' : 's'} waiting on Writing.`
                : ''}
            </p>
          </div>
          <p className="text-sm tabular-nums text-muted-foreground">
            Avg released band{' '}
            <span className="font-semibold text-foreground">
              {formatBand(data?.averageReleasedBand)}
            </span>
          </p>
        </div>
        <div className="px-5 pb-5">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-secondary">
            {mix.map((item) =>
              item.value ? (
                <span
                  key={item.key}
                  className={item.className}
                  style={{ width: `${(item.value / workloadTotal) * 100}%` }}
                  title={`${item.label}: ${item.value}`}
                />
              ) : null,
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
            {mix.map((item) => (
              <span key={item.key} className="inline-flex items-center gap-1.5">
                <span className={`size-2 rounded-full ${item.className}`} />
                {item.label} · {item.value}
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Card className="rounded-xl shadow-sm">
          <CardHeader>
            <div>
              <h2 className="font-semibold">Next to score</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Oldest open scripts first. Claim from the queue, then mark the four criteria.
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/faculty/reviews">
                Full queue <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {(data?.queue ?? []).length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">
                The writing queue is clear. You will see Part 1 and Part 2 here as soon as
                students submit.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {data.queue.map((row) => (
                  <li key={row.id}>
                    <Link
                      href={`/faculty/reviews/${row.id}`}
                      className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-secondary/50"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold">
                            {row.student?.fullName}
                          </p>
                          <Badge variant={statusVariant(row.status)}>
                            {statusLabel(row.status)}
                          </Badge>
                        </div>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {taskLabel(row.taskType)} · {row.wordCount} words ·{' '}
                          {row.paper?.title}
                          {row.submittedAt ? ` · ${waitLabel(row.submittedAt)}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-sm font-semibold text-primary">
                        {row.status === 'reviewed' ? 'View' : 'Score'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-xl shadow-sm">
          <CardHeader>
            <div>
              <h2 className="font-semibold">How writing is scored</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Each criterion is 0–9 in 0.5 steps. The overall band is IELTS-rounded.
              </p>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {CRITERIA.map((item) => (
              <div
                key={item.code}
                className="rounded-lg border border-border px-4 py-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold">{item.title}</p>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {item.code}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.detail}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-xl shadow-sm">
        <CardHeader>
          <div>
            <h2 className="font-semibold">Recently released bands</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Scripts you scored. Students see the band on Results as soon as it is saved.
            </p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/faculty/reviews?status=reviewed">
              Reviewed <ArrowRight />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {(data?.recentScores ?? []).length === 0 ? (
            <p className="px-5 pb-5 text-sm text-muted-foreground">
              No bands released yet. Score a script from the queue to populate this list.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-y border-border bg-secondary/70 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-5 py-3 font-semibold">Student</th>
                    <th className="px-5 py-3 font-semibold">Paper</th>
                    <th className="px-5 py-3 font-semibold">Part</th>
                    <th className="px-5 py-3 font-semibold">Band</th>
                    <th className="px-5 py-3 font-semibold">Released</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.recentScores.map((row) => (
                    <tr key={row.id} className="hover:bg-secondary/40">
                      <td className="px-5 py-3">
                        <Link
                          href={`/faculty/reviews/${row.id}`}
                          className="font-semibold hover:underline"
                        >
                          {row.student?.fullName}
                        </Link>
                        <p className="text-xs text-muted-foreground">{row.student?.email}</p>
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">{row.paper?.title}</td>
                      <td className="px-5 py-3">{taskLabel(row.taskType)}</td>
                      <td className="px-5 py-3 font-semibold tabular-nums">
                        {formatBand(row.score?.bandScore)}
                      </td>
                      <td className="px-5 py-3 text-muted-foreground">
                        {formatWhen(row.score?.reviewedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
