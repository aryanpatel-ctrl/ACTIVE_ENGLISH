'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpenCheck, ClipboardList, Trophy } from 'lucide-react';
import { getStudentOverview } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  assignmentStatusLabel,
  assignmentStatusTone,
  formatBand,
} from './student-utils';

export default function StudentDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const overview = await getStudentOverview();
        if (!cancelled) setData(overview);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load dashboard');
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

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </div>
    );
  }

  const counts = data?.counts ?? {};

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Dashboard</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Track assigned mocks, continue practice Reading papers, and review scores as they land.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Assigned mocks', value: counts.assigned ?? 0 },
          { label: 'In progress', value: counts.inProgress ?? 0 },
          { label: 'Completed', value: counts.completed ?? 0 },
          { label: 'Average band', value: formatBand(data?.averageBand) },
        ].map((card) => (
          <article
            key={card.label}
            className="rounded-xl border border-border bg-white p-5 shadow-sm"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-3 text-3xl font-semibold tracking-tight">{card.value}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Your mocks</h2>
            <Button asChild variant="ghost" size="sm">
              <Link href="/student/mocks">
                View all <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          {(data?.upcoming ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No mocks assigned yet. Practice Reading is available anytime.
            </p>
          ) : (
            <ul className="space-y-3">
              {data.upcoming.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/student/mocks/${row.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 transition-colors hover:bg-secondary/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{row.mockTest.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Overall {formatBand(row.overallBandScore)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${assignmentStatusTone(row.status)}`}
                    >
                      {assignmentStatusLabel(row.status)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          <Link
            href="/student/practice"
            className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
          >
            <BookOpenCheck className="size-5 text-[var(--theme-red,#e91d24)]" />
            <h3 className="mt-3 text-base font-semibold">Practice Reading</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Open published Cambridge-format papers in the CBT UI.
            </p>
          </Link>
          <Link
            href="/student/results"
            className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
          >
            <Trophy className="size-5 text-[var(--theme-red,#e91d24)]" />
            <h3 className="mt-3 text-base font-semibold">Results</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Review Reading, Listening, Writing, and overall bands.
            </p>
          </Link>
          <Link
            href="/student/mocks"
            className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
          >
            <ClipboardList className="size-5 text-[var(--theme-red,#e91d24)]" />
            <h3 className="mt-3 text-base font-semibold">Assigned mocks</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              See schedule, papers, and progress for each mock.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
