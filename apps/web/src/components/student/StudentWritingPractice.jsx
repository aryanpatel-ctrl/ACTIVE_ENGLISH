'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { listStudentPracticePapers, startAttempt } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export default function StudentWritingPractice() {
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await listStudentPracticePapers('writing');
        if (!cancelled) setItems(data.items ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load writing papers');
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

  const handleStart = async (paperId) => {
    setStartingId(paperId);
    setError('');
    try {
      const attempt = await startAttempt({ paperId });
      router.push(`/student/attempts/${attempt.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start attempt');
      setStartingId('');
    }
  };

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          Practice Writing
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          One timed paper with Part 1 and Part 2. Use the arrows to switch tasks inside
          the exam — the same layout as the official CBT.
        </p>
      </section>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2">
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
          No published Writing papers yet.
        </div>
      ) : null}

      {!loading && items.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((paper) => (
            <li
              key={paper.id}
              className="rounded-xl border border-border bg-white p-5 shadow-sm"
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Writing · 60 minutes · Part 1 + Part 2
              </p>
              <h2 className="mt-2 text-base font-semibold">{paper.title}</h2>
              <p className="mt-2 text-xs text-muted-foreground">
                {paper.sourceKey || 'writing paper'} ·{' '}
                {paper.writingPrompts?.length ?? 0} tasks
              </p>
              <div className="mt-4">
                <Button
                  size="sm"
                  disabled={startingId === paper.id}
                  onClick={() => handleStart(paper.id)}
                >
                  {startingId === paper.id ? 'Starting…' : 'Start timed attempt'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
