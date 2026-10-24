'use client';

import { useVisibleInterval } from '@/hooks/useVisibleInterval';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, BookOpenCheck, Headphones, PenLine, Play } from 'lucide-react';
import { getStudentAssignment, startAttempt } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { formatBand, getMockWindow, mockBadge } from './student-utils';

export default function StudentMockDetail() {
  const params = useParams();
  const router = useRouter();
  const assignmentId = params?.id;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState('');
  const [now, setNow] = useState(() => Date.now());

  useVisibleInterval(() => setNow(Date.now()), 15_000);

  useEffect(() => {
    if (!assignmentId) return undefined;
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const assignment = await getStudentAssignment(assignmentId);
        if (!cancelled) setData(assignment);
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load assignment');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [assignmentId]);

  const handleStartSkill = async (skill) => {
    const paperId =
      skill === 'listening'
        ? data?.papers?.listening?.id
        : skill === 'writing'
          ? data?.papers?.writing?.id
          : data?.papers?.reading?.id;
    if (!paperId) return;

    const windowState = getMockWindow(data?.mockTest);
    if (!windowState.canStart) {
      toast.error(windowState.reason || 'Mock is not open yet');
      return;
    }

    setStarting(skill);
    try {
      const attempt = await startAttempt({
        paperId,
        mockTestId: data.mockTest.id,
      });
      router.push(`/student/attempts/${attempt.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Failed to start ${skill}`);
      setStarting('');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-32 rounded-full bg-[#f0f1f2]" />
        <Skeleton className="h-28 rounded-xl bg-[#f0f1f2]" />
        <div className="grid gap-3 sm:grid-cols-4">
          <Skeleton className="h-20 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-20 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-20 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-20 rounded-xl bg-[#f0f1f2]" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <Link
          href="/student/mocks"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#d8dce0] bg-white px-3.5 text-xs font-medium text-[#1f2328] hover:bg-[#f3f4f6]"
        >
          <ArrowLeft className="size-3.5" />
          <span>Back to Mocks</span>
        </Link>
        <div className="rounded-xl border border-dashed border-[#d8dce0] bg-[#f8f9fa] px-6 py-12 text-center text-xs text-[#565b61]">
          Assignment not found.
        </div>
      </div>
    );
  }

  const windowState = getMockWindow(data.mockTest, now);
  const badge = mockBadge(data, now);
  const assignmentDone = data.status === 'completed';
  const canStartAttempts = windowState.canStart && !assignmentDone;
  const released = Boolean(data.resultsReleased);
  const anySat = Boolean(data.sat?.reading || data.sat?.listening || data.sat?.writing);

  const papers = [
    { key: 'reading', label: 'Reading', paper: data.papers?.reading, band: data.readingBandScore, sat: data.sat?.reading, icon: BookOpenCheck },
    {
      key: 'listening',
      label: 'Listening',
      paper: data.papers?.listening,
      band: data.listeningBandScore,
      sat: data.sat?.listening,
      icon: Headphones,
    },
    {
      key: 'writing',
      label: 'Writing (Part 1 + Part 2)',
      paper: data.papers?.writing,
      band: data.writingBandScore,
      sat: data.sat?.writing,
      icon: PenLine,
    },
  ];

  return (
    <div className="space-y-6">
      {/* ── Top Navigation & Title ── */}
      <div className="space-y-3 border-b border-[#e5e7eb] pb-5">
        <div>
          <Link
            href="/student/mocks"
            className="inline-flex h-7 items-center gap-1 text-xs font-medium text-[#565b61] hover:text-[#1f2328]"
          >
            <ArrowLeft className="size-3.5" />
            <span>All Mocks</span>
          </Link>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
              {data.mockTest.title}
            </h1>
            {data.mockTest.instructions ? (
              <p className="mt-1 max-w-2xl text-xs text-[#565b61]">
                {data.mockTest.instructions}
              </p>
            ) : null}
            <p className="mt-1 text-xs text-[#71767d]">
              {windowState.opensAt
                ? `Opens ${new Date(windowState.opensAt).toLocaleString()}`
                : 'No scheduled start time'}
              {windowState.closesAt
                ? ` · Closes ${new Date(windowState.closesAt).toLocaleString()}`
                : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.tone}`}
            >
              {badge.label}
            </span>
          </div>
        </div>
      </div>

      {!canStartAttempts ? (
        <div className="rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] px-4 py-3 text-xs text-[#565b61]">
          {assignmentDone
            ? 'This mock sitting is complete. Each skill has one attempt.'
            : windowState.reason}
        </div>
      ) : null}

      {/* ── Results: only once released ── */}
      {!released && anySat ? (
        <div
          data-testid="results-pending"
          className="rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] px-4 py-3 text-xs text-[#565b61]"
        >
          Your results are not shown yet. When every paper you sat has been marked
          {data.writingMarking === 'ai' ? ' (Writing is assessed by AI)' : ' (Writing is marked by your faculty)'}
          , you will get one email and your bands will appear here.
        </div>
      ) : null}
      {released && data.writingBandSource === 'ai' ? (
        <div
          data-testid="ai-assessed-note"
          className="rounded-xl border border-[#e5e7eb] bg-[#fffbeb] px-4 py-3 text-xs text-[#92400e]"
        >
          Your Writing band was assessed by AI. Your faculty may review it, and if it changes you will be told.
        </div>
      ) : null}

      {/* ── 4 Score Cards ── */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Reading', data.readingBandScore],
          ['Listening', data.listeningBandScore],
          ['Writing', data.writingBandScore],
          ['Est. overall', data.overallBandScore],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-[#e5e7eb] bg-white p-3.5 shadow-2xs">
            <p className="text-[10px] font-medium uppercase tracking-wider text-[#71767d]">
              {label}
            </p>
            <p className="mt-1 text-2xl font-semibold text-[#1f2328]">{formatBand(value)}</p>
          </div>
        ))}
      </div>
      <p className="-mt-2 text-[11px] text-[#71767d]">
        The estimated overall band averages Reading, Listening and Writing. An official IELTS band also
        includes Speaking, which this mock does not test.
      </p>

      {/* ── Papers Breakdown in this Mock ── */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#1f2328]">Exam Papers in this Mock</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {papers.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.key}
                className="flex flex-col justify-between rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] transition-all"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328]">
                      <Icon className="size-3.5 text-[#565b61]" />
                      {item.label}
                    </span>
                    <span className="text-xs font-semibold text-[#1f2328]">
                      {released && item.band != null ? `Band ${formatBand(item.band)}` : '—'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs font-medium text-[#383d45] line-clamp-2">
                    {item.paper?.title || 'Not attached yet'}
                  </p>
                </div>

                <div className="mt-4 border-t border-[#f0f1f2] pt-3">
                  {item.paper?.id && (item.sat || item.band != null) ? (
                    <span className="text-xs font-medium text-[#059669]">Submitted</span>
                  ) : item.paper?.id && canStartAttempts ? (
                    <button
                      type="button"
                      disabled={Boolean(starting)}
                      onClick={() => handleStartSkill(item.key)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#1f2328] bg-[#1f2328] px-3.5 text-xs font-medium text-white hover:bg-black disabled:opacity-50 transition-colors"
                    >
                      <Play className="size-3 fill-current text-white" />
                      <span>{starting === item.key ? 'Starting…' : `Start ${item.label.split(' ')[0]}`}</span>
                    </button>
                  ) : item.paper?.id ? (
                    <span className="text-xs text-[#71767d]">
                      {assignmentDone ? 'Sitting closed' : windowState.reason}
                    </span>
                  ) : (
                    <span className="text-xs text-[#71767d]">Paper not attached</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
