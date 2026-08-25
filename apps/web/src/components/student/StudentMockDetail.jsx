'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { getStudentAssignment, startAttempt } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  assignmentStatusLabel,
  assignmentStatusTone,
  formatBand,
} from './student-utils';

export default function StudentMockDetail() {
  const params = useParams();
  const router = useRouter();
  const assignmentId = params?.id;
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState('');

  useEffect(() => {
    if (!assignmentId) return undefined;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const assignment = await getStudentAssignment(assignmentId);
        if (!cancelled) setData(assignment);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load assignment');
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
    setStarting(skill);
    setError('');
    try {
      const attempt = await startAttempt({
        paperId,
        mockTestId: data.mockTest.id,
      });
      router.push(`/student/attempts/${attempt.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to start ${skill}`);
      setStarting('');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40" />
        <Skeleton className="h-56" />
      </div>
    );
  }

  if ((error && !data) || !data) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link href="/student/mocks">← Back to mocks</Link>
        </Button>
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error || 'Assignment not found'}
        </div>
      </div>
    );
  }

  const mockOpen =
    data.mockTest?.status === 'live' ||
    (data.mockTest?.status === 'scheduled' &&
      (!data.mockTest?.scheduledLaunchAt ||
        new Date(data.mockTest.scheduledLaunchAt).getTime() <= Date.now()));
  const mockClosed =
    data.mockTest?.availableUntil &&
    new Date(data.mockTest.availableUntil).getTime() <= Date.now();
  const canStartAttempts = mockOpen && !mockClosed;

  const papers = [
    { key: 'reading', label: 'Reading', paper: data.papers?.reading, band: data.readingBandScore },
    {
      key: 'listening',
      label: 'Listening',
      paper: data.papers?.listening,
      band: data.listeningBandScore,
    },
    {
      key: 'writing',
      label: 'Writing (Part 1 + Part 2)',
      paper: data.papers?.writing,
      band: data.writingBandScore,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/student/mocks">← Back to mocks</Link>
        </Button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
              {data.mockTest.title}
            </h1>
            {data.mockTest.instructions ? (
              <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
                {data.mockTest.instructions}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full border border-border bg-white px-2.5 py-1 text-[11px] font-semibold capitalize text-muted-foreground">
              Mock: {data.mockTest.status}
            </span>
            <span
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${assignmentStatusTone(data.status)}`}
            >
              {assignmentStatusLabel(data.status)}
            </span>
          </div>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {!canStartAttempts ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          {mockClosed
            ? 'This mock’s availability window has ended.'
            : data.mockTest.status === 'scheduled'
              ? 'This mock is scheduled but not open yet. Come back at the start time.'
              : 'This mock is not live yet. Wait for your admin to launch it.'}
        </section>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Reading', data.readingBandScore],
          ['Listening', data.listeningBandScore],
          ['Writing', data.writingBandScore],
          ['Overall', data.overallBandScore],
        ].map(([label, value]) => (
          <article key={label} className="rounded-xl border border-border bg-white p-4 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {label}
            </p>
            <p className="mt-2 text-2xl font-semibold">{formatBand(value)}</p>
          </article>
        ))}
      </section>

      <section className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-950">
        {data.attemptEngineNote}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Papers in this mock</h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {papers.map((item) => (
            <li
              key={item.key}
              className="rounded-xl border border-border bg-white p-4 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {item.label}
                  </p>
                  <p className="mt-1 text-sm font-semibold">
                    {item.paper?.title || 'Not attached yet'}
                  </p>
                </div>
                <p className="text-sm font-semibold">{formatBand(item.band)}</p>
              </div>
              {item.key === 'reading' && item.paper?.id ? (
                <Button
                  className="mt-4"
                  size="sm"
                  disabled={Boolean(starting) || !canStartAttempts}
                  onClick={() => handleStartSkill('reading')}
                >
                  {starting === 'reading'
                    ? 'Starting…'
                    : data.readingBandScore != null
                      ? 'Resume / retake Reading'
                      : 'Start Reading attempt'}
                </Button>
              ) : item.key === 'listening' && item.paper?.id ? (
                <Button
                  className="mt-4"
                  size="sm"
                  disabled={Boolean(starting) || !canStartAttempts}
                  onClick={() => handleStartSkill('listening')}
                >
                  {starting === 'listening'
                    ? 'Starting…'
                    : data.listeningBandScore != null
                      ? 'Resume / retake Listening'
                      : 'Start Listening attempt'}
                </Button>
              ) : item.key === 'writing' && item.paper?.id ? (
                <Button
                  className="mt-4"
                  size="sm"
                  disabled={Boolean(starting) || !canStartAttempts}
                  onClick={() => handleStartSkill('writing')}
                >
                  {starting === 'writing'
                    ? 'Starting…'
                    : data.writingBandScore != null
                      ? 'Resume / retake Writing'
                      : 'Start Writing attempt'}
                </Button>
              ) : (
                <p className="mt-4 text-xs text-muted-foreground">
                  {item.key === 'writing'
                    ? 'Attach a published Writing paper to this mock to start.'
                    : item.key === 'listening'
                      ? 'Attach a published Listening paper to this mock to start.'
                      : 'Paper not attached yet.'}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
