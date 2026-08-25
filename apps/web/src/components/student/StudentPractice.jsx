'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { listStudentPracticePapers, startAttempt } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export default function StudentPractice({ skill = 'reading' }) {
  const router = useRouter();
  const listening = skill === 'listening';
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
        const data = await listStudentPracticePapers(skill);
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
  }, [skill]);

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

  const handleResume = (attemptId) => {
    router.push(`/student/attempts/${attemptId}`);
  };

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          {listening ? 'Practice Listening' : 'Practice Reading'}
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {listening
            ? 'Four-part timed Listening with per-section audio, the same question primitives as Reading, and an instant band score on submit.'
            : 'Start a timed Reading attempt with server autosave, countdown, and instant band score on submit.'}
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
          No published {listening ? 'Listening' : 'Reading'} papers yet.
        </div>
      ) : null}

      {!loading && items.length > 0 ? (
        <ul className="grid gap-3 md:grid-cols-2">
          {items.map((paper) => {
            const latest = paper.latestAttempt;
            const band =
              latest?.bandScore != null
                ? Number(latest.bandScore).toFixed(
                    Number(latest.bandScore) % 1 === 0 ? 0 : 1,
                  )
                : null;
            let primaryLabel = 'Start timed attempt';
            if (paper.canResume) primaryLabel = 'Resume attempt';
            else if (paper.canRetake) primaryLabel = 'Retake';
            if (startingId === paper.id) {
              primaryLabel = paper.canRetake ? 'Starting…' : 'Starting…';
            }

            return (
              <li
                key={paper.id}
                className="rounded-xl border border-border bg-white p-5 shadow-sm"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {listening ? 'Listening' : 'Reading'} · {paper._count?.sections ?? 0}{' '}
                  {listening ? 'parts' : 'sections'} · {listening ? '30' : '60'} minutes
                </p>
                <h2 className="mt-2 text-base font-semibold">{paper.title}</h2>
                <p className="mt-2 text-xs text-muted-foreground">
                  {paper._count?.paperQuestions ?? 0} question groups
                  {paper.sourceKey ? ` · ${paper.sourceKey}` : ''}
                </p>
                {band != null ? (
                  <p className="mt-2 text-sm font-semibold text-[#e91d24]">
                    Last band: {band}
                    {latest?.rawScore != null && latest?.maxScore != null
                      ? ` · ${latest.rawScore}/${latest.maxScore}`
                      : ''}
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={startingId === paper.id}
                    onClick={() => {
                      if (paper.canResume && latest?.id) {
                        handleResume(latest.id);
                        return;
                      }
                      void handleStart(paper.id);
                    }}
                  >
                    {primaryLabel}
                  </Button>
                  {paper.canRetake && latest?.id ? (
                    <Button
                      asChild
                      size="sm"
                      variant="secondary"
                    >
                      <Link href={`/student/attempts/${latest.id}`}>View results</Link>
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant="secondary">
                      <Link href={`/student/practice/${paper.id}`}>Preview only</Link>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
