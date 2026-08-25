'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { listStudentAssignments } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import {
  assignmentStatusLabel,
  assignmentStatusTone,
  formatBand,
} from './student-utils';

export default function StudentResults() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await listStudentAssignments();
        if (!cancelled) setItems(data.items ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load results');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const scored = useMemo(
    () =>
      items.filter(
        (row) =>
          row.status === 'completed' ||
          row.overallBandScore != null ||
          row.readingBandScore != null ||
          row.listeningBandScore != null ||
          row.writingBandScore != null,
      ),
    [items],
  );

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Results</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Band scores from assigned mocks. Writing stays pending until faculty review finishes.
        </p>
      </section>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {!loading && !error && scored.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-white px-6 py-12 text-center text-sm text-muted-foreground">
          No scored attempts yet. Complete a mock or wait for faculty writing review.
        </div>
      ) : null}

      {!loading && scored.length > 0 ? (
        <ul className="space-y-3">
          {scored.map((row) => (
            <li key={row.id}>
              <Link
                href={`/student/mocks/${row.id}`}
                className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold">{row.mockTest.title}</h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Writing review: {row.writingReviewStatus}
                      {row.submittedAt
                        ? ` · submitted ${new Date(row.submittedAt).toLocaleString()}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${assignmentStatusTone(row.status)}`}
                  >
                    {assignmentStatusLabel(row.status)}
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ['Reading', row.readingBandScore],
                    ['Listening', row.listeningBandScore],
                    ['Writing', row.writingBandScore],
                    ['Overall', row.overallBandScore],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-border px-3 py-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {label}
                      </p>
                      <p className="mt-1 text-lg font-semibold">{formatBand(value)}</p>
                    </div>
                  ))}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
