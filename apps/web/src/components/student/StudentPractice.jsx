'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { listStudentPracticePapers } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';

export default function StudentPractice() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await listStudentPracticePapers();
        if (!cancelled) setItems(data.items ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load practice papers');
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

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Practice Reading</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Work through published Reading papers in the Cambridge CBT layout. Answers stay on this
          device for now — server-timed attempts come next.
        </p>
      </section>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : null}

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {!loading && !error && items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-white px-6 py-12 text-center text-sm text-muted-foreground">
          No published Reading papers yet. Ask an admin to publish one from the paper library.
        </div>
      ) : null}

      {!loading && items.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((paper) => (
            <li key={paper.id}>
              <Link
                href={`/student/practice/${paper.id}`}
                className="block h-full rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Reading · {paper._count?.sections ?? 0} sections
                </p>
                <h2 className="mt-2 text-base font-semibold">{paper.title}</h2>
                <p className="mt-2 text-xs text-muted-foreground">
                  {paper._count?.paperQuestions ?? 0} questions
                  {paper.sourceKey ? ` · ${paper.sourceKey}` : ''}
                </p>
                <p className="mt-4 text-sm font-semibold text-[var(--theme-red,#e91d24)]">
                  Start practice →
                </p>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
