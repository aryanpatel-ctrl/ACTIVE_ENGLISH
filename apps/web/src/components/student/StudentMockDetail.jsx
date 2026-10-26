'use client';

import { useVisibleInterval } from '@/hooks/useVisibleInterval';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { getStudentAssignment, startAttempt } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { formatBand, getMockWindow, mockBadge } from './student-utils';

/** The papers of a mock, in the order they are sat. */
const SECTION_ORDER = [
  {
    key: 'listening',
    label: 'Listening',
    timing: 'about 30 minutes',
    rules: [
      'The recording plays by itself, once. Check that your sound works before you start.',
      'Your answers are saved as you go and submitted automatically when the paper ends.',
    ],
  },
  {
    key: 'reading',
    label: 'Reading',
    timing: '1 hour',
    rules: [
      'You have 1 hour for all three passages.',
      'Your answers are saved as you go and submitted automatically when the time ends.',
    ],
  },
  {
    key: 'writing',
    label: 'Writing',
    timing: '1 hour',
    rules: [
      'Task 1 and Task 2 share one hour. Task 2 carries more marks than Task 1.',
      'Your answers are saved as you go and submitted automatically when the time ends.',
    ],
  },
];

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

  // A mock is always sat in the order of the real test. Only the papers it has are listed, and only
  // the first one not yet submitted can be started.
  const sections = SECTION_ORDER.map((def) => ({
    ...def,
    paper: data.papers?.[def.key],
    band: data[`${def.key}BandScore`],
    sat: Boolean(data.sat?.[def.key]),
  })).filter((item) => item.paper?.id);
  const nextKey = sections.find((item) => !item.sat)?.key ?? null;
  const allSat = sections.length > 0 && nextKey === null;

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

      {/* ── The papers, in the order they are sat ── */}
      <div className="space-y-3" data-testid="mock-sections">
        {allSat ? (
          <div
            data-testid="mock-all-sat"
            className="rounded-xl border border-[#bbf7d0] bg-[#f0fdf4] px-4 py-3 text-xs text-[#166534]"
          >
            You have completed every paper of this mock.
          </div>
        ) : null}
        {sections.map((item, index) => {
          const isNext = item.key === nextKey;
          const previous = sections[index - 1];
          return (
            <section
              key={item.key}
              data-testid={`mock-section-${item.key}`}
              className="rounded-xl border border-[#d8dce0] bg-white p-5 shadow-2xs"
            >
              <h2 className="text-xl font-semibold text-[#1f2328]">{`IELTS on Computer ${item.label}`}</h2>
              <p
                className={`mt-3 text-sm font-semibold ${item.sat ? 'text-[#15803d]' : 'text-[#dc2626]'}`}
                data-testid={`mock-section-${item.key}-status`}
              >
                {item.sat ? 'Completed' : 'Not completed'}
              </p>
              <p className="mt-3 text-sm text-[#383d45]">Timing: {item.timing}</p>

              {!item.sat ? (
                <details className="mt-4 rounded-md border border-[#d8dce0] px-4 py-3 text-sm text-[#383d45]">
                  <summary className="cursor-pointer select-none">
                    Test information.{' '}
                    {isNext ? <span className="text-[#15803d]">Confirmed</span> : null}
                  </summary>
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-[13px]">
                    {item.rules.map((rule) => (
                      <li key={rule}>{rule}</li>
                    ))}
                  </ul>
                </details>
              ) : null}

              {item.sat ? null : isNext && canStartAttempts ? (
                <button
                  type="button"
                  disabled={Boolean(starting)}
                  onClick={() => handleStartSkill(item.key)}
                  className="mt-4 inline-flex h-11 items-center gap-3 bg-[#222] px-5 text-sm font-medium text-white hover:bg-black disabled:opacity-50"
                >
                  <ArrowRight className="size-4" />
                  <span>{starting === item.key ? 'Starting…' : `Start IELTS on Computer ${item.label}`}</span>
                </button>
              ) : isNext ? (
                <p className="mt-4 text-xs text-[#71767d]">
                  {assignmentDone ? 'Sitting closed' : windowState.reason}
                </p>
              ) : (
                <p className="mt-4 text-xs text-[#71767d]">
                  {`Available after you complete ${previous?.label ?? 'the previous paper'}.`}
                </p>
              )}
            </section>
          );
        })}
        {!sections.length ? (
          <div className="rounded-xl border border-dashed border-[#d8dce0] bg-[#f8f9fa] px-6 py-10 text-center text-xs text-[#565b61]">
            No papers are attached to this mock yet.
          </div>
        ) : null}
      </div>

      {/* ── Results: only once released ── */}
      {released ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Listening', data.listeningBandScore],
              ['Reading', data.readingBandScore],
              ['Writing', data.writingBandScore],
              ['Est. overall', data.overallBandScore],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-[#e5e7eb] bg-white p-3.5 shadow-2xs">
                <p className="text-[10px] font-medium uppercase tracking-wider text-[#71767d]">{label}</p>
                <p className="mt-1 text-2xl font-semibold text-[#1f2328]">{formatBand(value)}</p>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-[#71767d]">
            The estimated overall band averages Reading, Listening and Writing. An official IELTS band also
            includes Speaking, which this mock does not test.
          </p>
        </div>
      ) : null}
    </div>
  );
}
