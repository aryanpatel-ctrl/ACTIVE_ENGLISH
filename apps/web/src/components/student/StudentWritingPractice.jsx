'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search } from 'lucide-react';
import { listStudentPracticePapers, startAttempt } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { formatBand } from './student-utils';

const FILTERS = [
  { id: 'all', label: 'All papers' },
  { id: 'not_started', label: 'Not started' },
  { id: 'awaiting', label: 'Awaiting review' },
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
  const parts = paper.writingParts ?? [];
  const reviewed = parts.filter((part) => part.status === 'reviewed').length;
  if (reviewed > 0 && reviewed < parts.length) {
    return {
      key: 'awaiting',
      label: `${reviewed}/${parts.length} parts scored`,
      variant: 'warning',
    };
  }
  if (parts.some((part) => part.status === 'in_review')) {
    return { key: 'awaiting', label: 'In review', variant: 'warning' };
  }
  return { key: 'awaiting', label: 'Awaiting review', variant: 'warning' };
}

function taskLabel(taskType) {
  return taskType === 'task2' ? 'Part 2' : 'Part 1';
}

function formatWhen(value) {
  if (!value) return null;
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
  }).format(new Date(value));
}

export default function StudentWritingPractice() {
  const router = useRouter();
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
        const data = await listStudentPracticePapers('writing');
        if (!cancelled) setItems(data.items ?? []);
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load writing papers');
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

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((paper) => {
      const state = paperState(paper);
      if (filter !== 'all' && state.key !== filter) return false;
      if (!needle) return true;
      return String(paper.title || '').toLowerCase().includes(needle);
    });
  }, [items, filter, query]);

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

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Practice
          </p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">Writing</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            One timed paper with Part 1 and Part 2. Faculty score the four IELTS criteria;
            your band appears on Results when both parts are reviewed.
          </p>
        </div>
      </div>

      {items.length > 0 ? (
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
              placeholder="Search papers"
              className="pl-9"
            />
          </label>
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-white px-6 py-12 text-center text-sm text-muted-foreground">
          No published Writing papers yet. Ask your institute to publish a Part 1 + Part 2 paper.
        </div>
      ) : null}

      {items.length > 0 && visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-white px-6 py-12 text-center text-sm text-muted-foreground">
          No papers match this filter.
        </div>
      ) : null}

      {visible.length > 0 ? (
        <ul className="grid items-stretch gap-4 lg:grid-cols-3">
          {visible.map((paper) => {
            const state = paperState(paper);
            const latest = paper.latestAttempt;
            const prompts = paper.writingPrompts ?? [];
            const part1 = prompts.find((row) => row.taskType === 'task1');
            const part2 = prompts.find((row) => row.taskType === 'task2');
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
                      Writing · 60 minutes
                    </p>
                    <Badge variant={state.variant}>{state.label}</Badge>
                  </div>
                  <h2 className="mt-2.5 text-base font-semibold leading-6">{paper.title}</h2>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      <span className="font-semibold text-foreground">Part 1</span>{' '}
                      {part1?.minWordCount ?? 150}+ words
                      {part1?.chartImageUrl ? ' · chart' : ''}
                    </span>
                    <span className="text-border">|</span>
                    <span>
                      <span className="font-semibold text-foreground">Part 2</span>{' '}
                      {part2?.minWordCount ?? 250}+ words
                    </span>
                  </div>
                  {paper.canRetake && latest ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Last submitted {formatWhen(latest.submittedAt) || formatWhen(latest.startedAt)}
                      {paper.completedAttemptCount > 1
                        ? ` · ${paper.completedAttemptCount} attempts`
                        : ''}
                      {(paper.writingParts ?? []).length
                        ? ` · ${(paper.writingParts ?? [])
                            .map(
                              (part) =>
                                `${taskLabel(part.taskType)} ${
                                  part.bandScore != null
                                    ? formatBand(part.bandScore)
                                    : part.status === 'reviewed'
                                      ? 'scored'
                                      : 'pending'
                                }`,
                            )
                            .join(' · ')}`
                        : ''}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Switch parts with the arrows inside the exam — official CBT layout.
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
