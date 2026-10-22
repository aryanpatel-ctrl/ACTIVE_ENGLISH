'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  Inbox,
  PenLine,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { getFacultyOverview } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';

const CRITERIA = [
  {
    code: 'TA / TR',
    title: 'Task Achievement / Response',
    detail: 'Part 1 covers all key trends and figures. Part 2 addresses all parts of the prompt with clear position.',
    color: 'border-l-[#1967d2]',
  },
  {
    code: 'CC',
    title: 'Coherence & Cohesion',
    detail: 'Logical progression of ideas, clear paragraphing, and seamless linking devices throughout.',
    color: 'border-l-[#137333]',
  },
  {
    code: 'LR',
    title: 'Lexical Resource',
    detail: 'Wide range of vocabulary with natural collocation, rare minor errors, and sophisticated phrasing.',
    color: 'border-l-[#7e22ce]',
  },
  {
    code: 'GRA',
    title: 'Grammar Range & Accuracy',
    detail: 'Variety of complex sentence structures with high level of accuracy and controlled punctuation.',
    color: 'border-l-[#b06000]',
  },
];

function firstName(fullName) {
  const part = String(fullName || '')
    .trim()
    .split(/\s+/)[0];
  return part || 'Faculty';
}

function taskLabel(taskType) {
  return taskType === 'task2' ? 'Task 2 (Essay)' : 'Task 1 (Report)';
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

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 rounded-xl bg-[#f0f1f2]" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
        </div>
        <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <Skeleton className="h-72 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-72 rounded-xl bg-[#f0f1f2]" />
        </div>
      </div>
    );
  }

  const mix = [
    { key: 'pending', label: 'Pending Marking', value: pending, className: 'bg-[#f59e0b]' },
    { key: 'inReview', label: 'In Progress', value: inReview, className: 'bg-[#1967d2]' },
    { key: 'reviewed', label: 'Completed', value: reviewed, className: 'bg-[#137333]' },
  ];

  return (
    <div className="space-y-6">
      {/* ── High-Level Enterprise Page Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e7eb] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
              Faculty Scoring Desk
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#ceead6] bg-[#e6f4ea] px-2.5 py-0.5 text-[11px] font-semibold text-[#137333]">
              <span className="size-1.5 rounded-full bg-[#137333]" />
              Reviewer: {firstName(data?.facultyName)}
            </span>
          </div>
          <p className="text-xs text-[#565b61] mt-0.5">
            Evaluate IELTS Writing Task 1 and Task 2 submissions with official 4-criterion grading.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/faculty/results"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3.5 text-xs font-medium text-[#3c4043] shadow-2xs hover:bg-[#f8f9fa] hover:text-[#1f2328] transition-colors"
          >
            <Trophy className="size-3.5 text-[#5f6368]" />
            <span>Student Bands</span>
          </Link>

          <Link
            href="/faculty/reviews"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#c2e7ff] bg-[#e8f0fe] px-4 text-xs font-semibold text-[#1967d2] shadow-2xs hover:bg-[#d3e3fd] transition-colors"
          >
            <ClipboardList className="size-3.5 text-[#1967d2]" />
            <span>{openCount ? `Review Queue (${openCount})` : 'Writing Queue'}</span>
          </Link>
        </div>
      </div>

      {/* ── 4 Executive KPI Metric Cards (Refined Light Theme) ── */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Pending Marking */}
        <div className="rounded-xl border border-[#feefc3] bg-[#fffdf7] p-4 shadow-2xs hover:border-[#fdd663] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#b06000]">
              Pending Marking
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#fef7e0] text-[#b06000]">
              <Clock3 className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#b06000]">
            {pending}
          </p>
          <p className="mt-1 text-[11px] text-[#b06000]/80">
            {oldestWait || 'Ready to claim and evaluate'}
          </p>
        </div>

        {/* Card 2: In Review */}
        <div className="rounded-xl border border-[#d2e3fc] bg-[#f8fbff] p-4 shadow-2xs hover:border-[#adc9f9] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#1967d2]">
              Claimed by You
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#e8f0fe] text-[#1967d2]">
              <PenLine className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#1967d2]">
            {inReview}
          </p>
          <p className="mt-1 text-[11px] text-[#1967d2]/80">
            {inReview ? 'Draft saved — finish marking' : 'No active drafts in progress'}
          </p>
        </div>

        {/* Card 3: Completed Bands */}
        <div className="rounded-xl border border-[#ceead6] bg-[#f6fcf8] p-4 shadow-2xs hover:border-[#a8dab5] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#137333]">
              Bands Released
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#e6f4ea] text-[#137333]">
              <CheckCircle2 className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#137333]">
            {reviewed}
          </p>
          <p className="mt-1 text-[11px] text-[#137333]/80">
            {data?.releasedThisWeek != null
              ? `${data.releasedThisWeek} script${data.releasedThisWeek === 1 ? '' : 's'} graded this week`
              : 'Official scores published'}
          </p>
        </div>

        {/* Card 4: Average Released Band */}
        <div className="rounded-xl border border-[#e9d5ff] bg-[#faf5ff] p-4 shadow-2xs hover:border-[#d8b4fe] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7e22ce]">
              Avg Released Band
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#f3e8ff] text-[#7e22ce]">
              <Trophy className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#7e22ce]">
            {formatBand(data?.averageReleasedBand)}
          </p>
          <p className="mt-1 text-[11px] text-[#7e22ce]/80">
            {unassigned ? `${unassigned} unassigned in pool` : 'Examiner rating standard'}
          </p>
        </div>
      </div>

      {/* ── Workload Breakdown Bar ── */}
      <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <h2 className="text-xs font-semibold text-[#1f2328]">Review Pipeline Workload</h2>
            <p className="text-[11px] text-[#565b61]">
              {openCount
                ? `${openCount} script${openCount === 1 ? '' : 's'} awaiting grading.`
                : 'All submissions marked and up to date.'}
              {data?.mocksAwaitingWriting
                ? ` ${data.mocksAwaitingWriting} mock exam${data.mocksAwaitingWriting === 1 ? '' : 's'} waiting on Writing.`
                : ''}
            </p>
          </div>
          <span className="text-xs font-semibold text-[#1f2328] tabular-nums">
            Total Handled: {openCount + reviewed}
          </span>
        </div>

        <div className="flex h-2 overflow-hidden rounded-full bg-[#f1f3f4]">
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

        <div className="mt-3 flex flex-wrap gap-4 text-xs text-[#565b61]">
          {mix.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${item.className}`} />
              {item.label}: <span className="font-semibold text-[#1f2328]">{item.value}</span>
            </span>
          ))}
        </div>
      </div>

      {/* ── 2-Column Section: Urgent Queue + Official Rubric Reference ── */}
      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        {/* Urgent Queue Card */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white shadow-2xs overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#e5e7eb] px-4 py-3 bg-[#f8f9fa]">
            <div>
              <h2 className="text-xs font-semibold text-[#1f2328]">High-Priority Queue</h2>
              <p className="text-[11px] text-[#565b61]">Oldest student submissions ready to score.</p>
            </div>
            <Link
              href="/faculty/reviews"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1967d2] hover:underline"
            >
              Full queue <ArrowRight className="size-3" />
            </Link>
          </div>

          {(data?.queue ?? []).length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-[#565b61]">
              <Inbox className="mx-auto size-6 text-[#8c8c8c] mb-1.5" />
              Writing review queue is empty. Submissions will appear as students submit essays.
            </div>
          ) : (
            <div className="divide-y divide-[#f1f3f4]">
              {data.queue.slice(0, 5).map((row) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between gap-3 p-3.5 hover:bg-[#f8f9fa] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-xs font-semibold text-[#1f2328]">
                        {row.student?.fullName}
                      </span>
                      <span
                        className={cn(
                          'inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold border',
                          row.status === 'pending'
                            ? 'border-[#feefc3] bg-[#fffdf7] text-[#b06000]'
                            : 'border-[#d2e3fc] bg-[#f8fbff] text-[#1967d2]',
                        )}
                      >
                        {row.status === 'pending' ? 'Pending' : 'In Review'}
                      </span>
                      {row.submittedAt && waitLabel(row.submittedAt) && (
                        <span className="text-[10.5px] text-[#8c8c8c]">
                          · {waitLabel(row.submittedAt)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[#565b61]">
                      {taskLabel(row.taskType)} · {row.wordCount} words · {row.paper?.title}
                    </p>
                  </div>

                  <Link
                    href={`/faculty/reviews/${row.id}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#c2e7ff] bg-[#e8f0fe] px-3 py-1 text-xs font-semibold text-[#1967d2] hover:bg-[#d3e3fd] transition-colors shadow-2xs"
                  >
                    <span>{row.status === 'reviewed' ? 'View' : 'Score'}</span>
                    <ArrowRight className="size-3" />
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* IELTS 4-Criterion Rubric Card */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white shadow-2xs p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#f0f1f2]">
              <div>
                <h2 className="text-xs font-semibold text-[#1f2328]">IELTS Band Rubric</h2>
                <p className="text-[11px] text-[#565b61]">4 criteria (0.0–9.0 in 0.5 steps)</p>
              </div>
              <Sparkles className="size-3.5 text-[#1967d2]" />
            </div>

            <div className="mt-3 space-y-2.5">
              {CRITERIA.map((item) => (
                <div
                  key={item.code}
                  className={cn(
                    'rounded-lg border border-[#e5e7eb] border-l-3 bg-[#fafafa] p-2.5 transition-colors',
                    item.color,
                  )}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-[#1f2328]">{item.title}</p>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#565b61]">
                      {item.code}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#565b61] leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] p-2.5 text-[11px] text-[#565b61] text-center">
            Writing band = (Task 1 + 2 × Task 2) ÷ 3. The estimated overall band averages Listening, Reading and Writing (no Speaking) with the official 0.25 / 0.75 rounding.
          </div>
        </div>
      </div>

      {/* ── Recently Released Bands Table ── */}
      <div className="rounded-xl border border-[#e5e7eb] bg-white shadow-2xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#e5e7eb] px-4 py-3 bg-[#f8f9fa]">
          <div>
            <h2 className="text-xs font-semibold text-[#1f2328]">Recently Released Scores</h2>
            <p className="text-[11px] text-[#565b61]">Scripts you marked and published to candidates.</p>
          </div>
          <Link
            href="/faculty/reviews?status=reviewed"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#1967d2] hover:underline"
          >
            All reviewed <ArrowRight className="size-3" />
          </Link>
        </div>

        {(data?.recentScores ?? []).length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-[#565b61]">
            No scores released yet. Mark a submission from the review queue to populate this table.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5e7eb] bg-[#f8f9fa] text-[11px] font-semibold text-[#5f6368]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Student</th>
                  <th className="px-4 py-2.5 font-semibold">Paper Title</th>
                  <th className="px-4 py-2.5 font-semibold">Task</th>
                  <th className="px-4 py-2.5 font-semibold">Band Score</th>
                  <th className="px-4 py-2.5 font-semibold">Released Date</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f3f4]">
                {data.recentScores.map((row) => (
                  <tr key={row.id} className="hover:bg-[#f8f9fa] transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1f2328]">{row.student?.fullName}</p>
                      <p className="text-[11px] text-[#8c8c8c]">{row.student?.email}</p>
                    </td>
                    <td className="px-4 py-3 text-[#565b61]">{row.paper?.title}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex rounded-full border border-[#e2e4e7] bg-[#f8f9fa] px-2 py-0.5 text-[10px] font-semibold text-[#383d45]">
                        {row.taskType === 'task2' ? 'Part 2' : 'Part 1'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-[#137333]">
                      Band {formatBand(row.score?.bandScore)}
                    </td>
                    <td className="px-4 py-3 text-[#5f6368]">
                      {formatWhen(row.score?.reviewedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/faculty/reviews/${row.id}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#dadce0] bg-white px-3 py-1 text-xs font-semibold text-[#1967d2] hover:bg-[#f8f9fa] transition-colors shadow-2xs"
                      >
                        View <ArrowRight className="size-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
