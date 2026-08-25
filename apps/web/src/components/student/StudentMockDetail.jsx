'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { getStudentAssignment } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  assignmentStatusLabel,
  assignmentStatusTone,
  formatBand,
} from './student-utils';

export default function StudentMockDetail() {
  const params = useParams();
  const assignmentId = params?.id;
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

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

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40" />
        <Skeleton className="h-56" />
      </div>
    );
  }

  if (error || !data) {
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

  const papers = [
    { key: 'reading', label: 'Reading', paper: data.papers?.reading, band: data.readingBandScore },
    {
      key: 'listening',
      label: 'Listening',
      paper: data.papers?.listening,
      band: data.listeningBandScore,
    },
    {
      key: 'writing1',
      label: 'Writing Task 1',
      paper: data.papers?.writing1,
      band: data.writingBandScore,
    },
    {
      key: 'writing2',
      label: 'Writing Task 2',
      paper: data.papers?.writing2,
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
          <span
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${assignmentStatusTone(data.status)}`}
          >
            {assignmentStatusLabel(data.status)}
          </span>
        </div>
      </div>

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

      <section className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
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
                <Button asChild className="mt-4" size="sm">
                  <Link href={`/student/practice/${item.paper.id}`}>
                    Open Reading practice
                  </Link>
                </Button>
              ) : (
                <p className="mt-4 text-xs text-muted-foreground">
                  Timed attempt unlocks with the attempt engine.
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
