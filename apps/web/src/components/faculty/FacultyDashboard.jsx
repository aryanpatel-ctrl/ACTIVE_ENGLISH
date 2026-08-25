'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getFacultyOverview } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export default function FacultyDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getFacultyOverview()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load overview');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const cards = [
    { key: 'pending', label: 'Pending', value: data?.pending },
    { key: 'inReview', label: 'In review', value: data?.inReview },
    { key: 'reviewed', label: 'Reviewed', value: data?.reviewed },
    { key: 'unassigned', label: 'Unassigned', value: data?.unassigned },
  ];

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          Faculty dashboard
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Score Writing Part 1 and Part 2 on the four IELTS criteria. Students are notified
          when a band is released.
        </p>
      </section>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((card) => (
            <article
              key={card.key}
              className="rounded-xl border border-border bg-white px-5 py-4 shadow-sm"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {card.label}
              </p>
              <p className="mt-2 text-3xl font-semibold tabular-nums">
                {card.value ?? 0}
              </p>
            </article>
          ))}
        </div>
      )}

      <Button asChild>
        <Link href="/faculty/reviews">Open writing queue</Link>
      </Button>
    </div>
  );
}
