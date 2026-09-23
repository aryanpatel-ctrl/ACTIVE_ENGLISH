'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { listFacultySubmissions } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { toast } from 'sonner';

const TABS = [
  { id: 'pending', label: 'Pending' },
  { id: 'in_review', label: 'In review' },
  { id: 'reviewed', label: 'Reviewed' },
  { id: 'all', label: 'All' },
];

function statusTone(status) {
  if (status === 'pending') return 'border-amber-200 bg-amber-50 text-amber-900';
  if (status === 'in_review') return 'border-sky-200 bg-sky-50 text-sky-900';
  if (status === 'reviewed') return 'border-emerald-200 bg-emerald-50 text-emerald-900';
  return 'border-border bg-secondary text-muted-foreground';
}

export default function FacultyReviewQueue() {
  const searchParams = useSearchParams();
  const initialTab = TABS.some((item) => item.id === searchParams.get('status'))
    ? searchParams.get('status')
    : 'pending';
  const [tab, setTab] = useState(initialTab);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch / prop sync, tracked for the exam-shell refactor
    setLoading(true);
    listFacultySubmissions(tab)
      .then((data) => {
        if (!cancelled) setItems(data.items ?? []);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load queue');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab]);

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          Writing review queue
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Open a submission to claim it, score the four criteria, and release the band.
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
              tab === item.id
                ? 'border-foreground bg-foreground text-white'
                : 'border-border bg-white text-muted-foreground hover:bg-secondary',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
{loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : null}

      {!loading && items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-white px-6 py-12 text-center text-sm text-muted-foreground">
          No submissions in this tab yet. They appear when students submit Writing.
        </div>
      ) : null}

      {!loading && items.length > 0 ? (
        <ul className="space-y-3">
          {items.map((row) => (
            <li
              key={row.id}
              className="rounded-xl border border-border bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold">{row.paper?.title}</h2>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize ${statusTone(row.status)}`}
                    >
                      {row.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {row.student?.fullName} ·{' '}
                    {row.taskType === 'task2' ? 'Part 2' : 'Part 1'} ·{' '}
                    {row.wordCount} words
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Submitted {new Date(row.submittedAt).toLocaleString()}
                    {row.score?.bandScore != null
                      ? ` · Band ${Number(row.score.bandScore).toFixed(1)}`
                      : ''}
                  </p>
                </div>
                <Button asChild size="sm">
                  <Link href={`/faculty/reviews/${row.id}`}>
                    {row.status === 'reviewed' ? 'View' : 'Open'}
                  </Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
