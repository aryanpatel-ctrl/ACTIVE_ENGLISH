'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { listStudentPracticePapers, startAttempt } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

const FILTERS = [
  { id: 'all', label: 'All papers' },
  { id: 'not_started', label: 'Not started' },
  { id: 'scored', label: 'Scored' },
];

function isSubmitted(status) {
  return status === 'submitted' || status === 'auto_submitted';
}

function paperState(paper) {
  const latest = paper.latestAttempt;
  if (!latest) {
    return { key: 'not_started', label: 'Not started', variant: 'outline' };
  }
  if (!isSubmitted(latest.status)) {
    return { key: 'not_started', label: 'Not finished', variant: 'neutral' };
  }
  if (latest.bandScore != null) {
    return {
      key: 'scored',
      label: `Band ${formatBand(latest.bandScore)}`,
      variant: 'success',
    };
  }
  return { key: 'scored', label: 'Submitted', variant: 'warning' };
}

function formatBand(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(Number(value) % 1 === 0 ? 0 : 1);
}

function formatWhen(value) {
  if (!value) return null;
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(value));
}

export default function StudentPractice({ skill = 'reading' }) {
  const router = useRouter();
  const listening = skill === 'listening';
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const data = await listStudentPracticePapers(skill);
        if (!cancelled) setItems(data.items ?? []);
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load practice papers');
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
    try {
      const attempt = await startAttempt({ paperId });
      router.push(`/student/attempts/${attempt.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to start attempt');
      setStartingId('');
    }
  };

  const visible = items.filter((paper) => {
    const state = paperState(paper);
    const matchesFilter = filter === 'all' || state.key === filter;
    const matchesQuery =
      !query.trim() ||
      String(paper.title || '')
        .toLowerCase()
        .includes(query.trim().toLowerCase());
    return matchesFilter && matchesQuery;
  });

  return (
    <div className="space-y-7">
      <section>
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
          Practice
        </p>
        <h1 className="text-3xl font-semibold tracking-[-0.04em]">
          {listening ? 'Listening' : 'Reading'}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          {listening
            ? 'Complete a four-part timed Listening paper with section audio, server autosave, and an instant band score when you submit.'
            : 'Complete a timed Reading paper with server autosave, a countdown, and an instant band score when you submit.'}
        </p>
      </section>

      {loading ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-64" />
            <Skeleton className="h-64" />
          </div>
        </div>
      ) : null}

      {!loading && items.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={
                  filter === item.id
                    ? 'rounded-full border border-foreground bg-foreground px-3 py-1.5 text-xs font-semibold text-white'
                    : 'rounded-full border border-border bg-white px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-secondary'
                }
              >
                {item.label}
              </button>
            ))}
          </div>
          <label className="relative block w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${listening ? 'Listening' : 'Reading'} papers`}
              className="pl-9"
            />
          </label>
        </div>
      ) : null}

      {!loading && items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-white px-6 py-12 text-center text-sm text-muted-foreground">
          No published {listening ? 'Listening' : 'Reading'} papers yet. Ask your institute to
          publish one.
        </div>
      ) : null}

      {!loading && items.length > 0 && visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-white px-6 py-12 text-center text-sm text-muted-foreground">
          No papers match this filter.
        </div>
      ) : null}

      {!loading && visible.length > 0 ? (
        <ul className="grid items-stretch gap-4 lg:grid-cols-3">
          {visible.map((paper) => {
            const latest = paper.latestAttempt;
            const state = paperState(paper);
            const sectionCount = paper._count?.sections ?? 0;
            const questionCount = paper._count?.paperQuestions ?? 0;
            const primaryLabel =
              startingId === paper.id
                ? 'Starting…'
                : paper.canRetake
                  ? 'Retake'
                  : 'Start timed attempt';

            return (
              <li
                key={paper.id}
                className="flex h-full flex-col rounded-xl border border-border bg-white shadow-sm"
              >
                <div className="flex flex-1 flex-col p-4">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {listening ? 'Listening' : 'Reading'} · {listening ? '30' : '60'} minutes
                    </p>
                    <Badge variant={state.variant}>{state.label}</Badge>
                  </div>
                  <h2 className="mt-2.5 text-base font-semibold leading-6">{paper.title}</h2>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border border-border px-3 py-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Format
                      </p>
                      <p className="mt-1 text-sm">
                        {sectionCount} {listening ? 'parts' : 'sections'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border px-3 py-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Questions
                      </p>
                      <p className="mt-1 text-sm">{questionCount} groups</p>
                    </div>
                  </div>
                  {paper.canRetake && latest ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Last submitted {formatWhen(latest.submittedAt) || formatWhen(latest.startedAt)}
                      {latest.rawScore != null && latest.maxScore != null
                        ? ` · ${latest.rawScore}/${latest.maxScore}`
                        : ''}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Answers save automatically. You can review your result after submitting.
                    </p>
                  )}
                </div>
                <div className="mt-auto flex flex-wrap gap-2 border-t border-border px-4 py-3">
                  <Button
                    size="sm"
                    disabled={startingId === paper.id}
                    onClick={() => void handleStart(paper.id)}
                  >
                    {primaryLabel}
                  </Button>
                  {paper.canRetake && latest?.id ? (
                    <Button asChild size="sm" variant="secondary">
                      <Link href={`/student/attempts/${latest.id}`}>View last sitting</Link>
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
