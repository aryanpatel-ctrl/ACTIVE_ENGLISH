'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck,
  LayoutGrid,
  List,
  PenLine,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { listStudentPracticePapers, startAttempt } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { formatBand } from './student-utils';

const STATUS_FILTERS = [
  { id: 'all', label: 'All Papers' },
  { id: 'not_started', label: 'Not Started' },
  { id: 'awaiting', label: 'Awaiting Review' },
  { id: 'scored', label: 'Scored' },
];

function isSubmitted(status) {
  return status === 'submitted' || status === 'auto_submitted';
}

function paperState(paper) {
  const latest = paper.latestAttempt;
  if (!latest) {
    return { key: 'not_started', label: 'Not Started', tone: 'bg-[#f1f3f4] text-[#5f6368] border-[#dadce0]' };
  }
  if (!isSubmitted(latest.status)) {
    return { key: 'not_started', label: 'In Progress', tone: 'bg-[#fef7e0] text-[#b06000] border-[#feefc3]' };
  }
  if (latest.bandScore != null) {
    return {
      key: 'scored',
      label: `Band ${formatBand(latest.bandScore)}`,
      tone: 'bg-[#f3e8ff] text-[#7e22ce] border-[#e9d5ff]',
    };
  }
  const parts = paper.writingParts ?? [];
  const reviewed = parts.filter((part) => part.status === 'reviewed').length;
  if (reviewed > 0 && reviewed < parts.length) {
    return {
      key: 'awaiting',
      label: `${reviewed}/${parts.length} parts scored`,
      tone: 'bg-[#fef7e0] text-[#b06000] border-[#feefc3]',
    };
  }
  return { key: 'awaiting', label: 'AI / Faculty Review', tone: 'bg-[#fef7e0] text-[#b06000] border-[#feefc3]' };
}

function taskLabel(taskType) {
  return taskType === 'task2' ? 'Part 2' : 'Part 1';
}

function formatWhen(value) {
  if (!value) return null;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(new Date(value));
}

function extractSeries(title) {
  if (!title) return 'Practice Paper';
  if (title.toLowerCase().includes('plus 3')) return 'Plus 3';
  if (title.toLowerCase().includes('plus 2')) return 'Plus 2';
  if (title.toLowerCase().includes('plus 1')) return 'Plus 1';
  if (title.toLowerCase().includes('cambridge')) {
    const match = title.match(/cambridge\s*(\d+)/i);
    return match ? `Cam ${match[1]}` : 'Cambridge';
  }
  return 'Cambridge';
}

export default function StudentWritingPractice() {
  const router = useRouter();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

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
      if (statusFilter !== 'all' && state.key !== statusFilter) return false;
      if (!needle) return true;
      return String(paper.title || '').toLowerCase().includes(needle);
    });
  }, [items, statusFilter, query]);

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

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e7eb] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
              Writing Practice Library
            </h1>
            <span className="rounded-full border border-[#e9d5ff] bg-[#f3e8ff] px-2.5 py-0.5 text-[11px] font-semibold text-[#7e22ce]">
              {items.length} {items.length === 1 ? 'Paper' : 'Papers'}
            </span>
          </div>
          <p className="text-xs text-[#565b61] mt-0.5">
            Full-format 60-minute IELTS Writing papers with Task 1 & Task 2. Instant AI grading across 4 official criteria.
          </p>
        </div>

        {/* View Switcher Toggle */}
        <div className="flex items-center gap-1 rounded-lg border border-[#dadce0] bg-[#f8f9fa] p-0.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={cn(
              'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
              viewMode === 'grid'
                ? 'bg-white text-[#7e22ce] font-semibold shadow-2xs border border-[#dadce0]'
                : 'text-[#5f6368] hover:text-[#1f2328]',
            )}
            title="Grid view"
          >
            <LayoutGrid className="size-3.5" />
            <span>Grid</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={cn(
              'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
              viewMode === 'table'
                ? 'bg-white text-[#7e22ce] font-semibold shadow-2xs border border-[#dadce0]'
                : 'text-[#5f6368] hover:text-[#1f2328]',
            )}
            title="Table view"
          >
            <List className="size-3.5" />
            <span>Table</span>
          </button>
        </div>
      </div>

      {/* ── Toolbar: Status Filters + Search ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={cn(
                  'rounded-full px-3.5 py-1 text-xs font-medium transition-all shadow-2xs',
                  active
                    ? 'border border-[#e9d5ff] bg-[#f3e8ff] text-[#7e22ce] font-semibold'
                    : 'border border-[#dadce0] bg-white text-[#5f6368] hover:bg-[#f8f9fa] hover:text-[#1f2328]',
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#5f6368]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search writing papers..."
            className="h-8 w-full rounded-full border border-[#dadce0] bg-white pl-9 pr-8 text-xs text-[#1f2328] placeholder:text-[#5f6368] focus:border-[#7e22ce] focus:ring-1 focus:ring-[#7e22ce] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5f6368] hover:text-[#1f2328]"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-44 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-44 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-44 rounded-xl bg-[#f0f1f2]" />
        </div>
      ) : null}

      {!loading && visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] px-6 py-12 text-center text-xs text-[#565b61]">
          No writing papers match your search or filter selection.
        </div>
      ) : null}

      {/* ── View 1: Card Grid Mode ── */}
      {!loading && visible.length > 0 && viewMode === 'grid' && (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((paper) => {
            const state = paperState(paper);
            const latest = paper.latestAttempt;
            const series = extractSeries(paper.title);
            const prompts = paper.writingPrompts ?? [];
            const part1 = prompts.find((row) => row.taskType === 'task1');
            const part2 = prompts.find((row) => row.taskType === 'task2');
            const isDone = latest && isSubmitted(latest.status);

            return (
              <div
                key={paper.id}
                className="group flex flex-col justify-between rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] hover:shadow-xs transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5f6368]">
                      <span className="rounded bg-[#f1f3f4] px-1.5 py-0.5 font-semibold text-[#3c4043]">
                        {series}
                      </span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <Clock className="size-3 text-[#5f6368]" />
                        60m
                      </span>
                    </div>

                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${state.tone}`}
                    >
                      {state.label}
                    </span>
                  </div>

                  <h2 className="mt-2.5 text-sm font-semibold text-[#1f2328] line-clamp-2 leading-snug group-hover:text-[#7e22ce] transition-colors">
                    {paper.title}
                  </h2>

                  <div className="mt-3 flex items-center gap-2 text-xs">
                    <span className="rounded-md border border-[#f1f3f4] bg-[#f8f9fa] px-2 py-0.5 font-medium text-[#3c4043]">
                      Task 1: {part1?.minWordCount ?? 150}+ w
                    </span>
                    <span className="rounded-md border border-[#f1f3f4] bg-[#f8f9fa] px-2 py-0.5 font-medium text-[#3c4043]">
                      Task 2: {part2?.minWordCount ?? 250}+ w
                    </span>
                  </div>

                  {isDone && latest && (
                    <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#e9d5ff] bg-[#faf5ff] px-2.5 py-1.5 text-[11px]">
                      <span className="text-[#5f6368]">
                        Submitted {formatWhen(latest.submittedAt) || 'Recent'}
                      </span>
                      <span className="font-bold text-[#7e22ce]">
                        {latest.bandScore != null ? `Band ${formatBand(latest.bandScore)}` : 'In AI Evaluation'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#f1f3f4] pt-3">
                  {!isDone && (
                    <button
                      type="button"
                      disabled={startingId === paper.id}
                      onClick={() => void handleStart(paper.id)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#e9d5ff] bg-[#f3e8ff] px-3.5 text-xs font-semibold text-[#7e22ce] hover:bg-[#ebd5ff] hover:border-[#dfbbfd] transition-colors shadow-2xs disabled:opacity-50"
                    >
                      <Play className="size-3 fill-current text-[#7e22ce]" />
                      <span>{startingId === paper.id ? 'Launching…' : 'Start Timed Test'}</span>
                    </button>
                  )}

                  {isDone && (
                    <>
                      <button
                        type="button"
                        disabled={startingId === paper.id}
                        onClick={() => void handleStart(paper.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3 text-xs font-medium text-[#3c4043] hover:bg-[#f8f9fa] transition-colors shadow-2xs disabled:opacity-50"
                      >
                        <RotateCcw className="size-3 text-[#5f6368]" />
                        <span>Retake</span>
                      </button>

                      {latest?.id && (
                        <Link
                          href={`/student/attempts/${latest.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-[#e9d5ff] bg-[#f3e8ff] px-3 text-xs font-semibold text-[#7e22ce] hover:bg-[#ebd5ff] transition-colors shadow-2xs"
                        >
                          <Eye className="size-3 text-[#7e22ce]" />
                          <span>Review Essay</span>
                        </Link>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── View 2: Detailed Table Mode ── */}
      {!loading && visible.length > 0 && viewMode === 'table' && (
        <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e5e7eb] bg-[#f8f9fa] text-[11px] font-semibold text-[#5f6368]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Writing Paper Title</th>
                <th className="px-4 py-2.5 font-semibold">Series / Criteria</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold">Band Score</th>
                <th className="px-4 py-2.5 font-semibold">Last Attempt</th>
                <th className="px-4 py-2.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f3f4]">
              {visible.map((paper) => {
                const latest = paper.latestAttempt;
                const state = paperState(paper);
                const series = extractSeries(paper.title);
                const isDone = latest && isSubmitted(latest.status);

                return (
                  <tr key={paper.id} className="hover:bg-[#f8f9fa] transition-colors">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1f2328]">{paper.title}</p>
                      <p className="text-[11px] text-[#5f6368]">
                        Task 1 (150+ words) & Task 2 (250+ words) · 60m
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      <span className="rounded bg-[#f1f3f4] px-2 py-0.5 text-[11px] font-medium text-[#3c4043]">
                        {series}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${state.tone}`}
                      >
                        {state.label}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      {isDone && latest?.bandScore != null ? (
                        <span className="font-bold text-[#7e22ce]">
                          Band {formatBand(latest.bandScore)}
                        </span>
                      ) : (
                        <span className="text-[#8c8c8c]">Under Review</span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-[#5f6368]">
                      {latest ? formatWhen(latest.submittedAt) || 'Recent' : '—'}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {!isDone && (
                          <button
                            type="button"
                            disabled={startingId === paper.id}
                            onClick={() => void handleStart(paper.id)}
                            className="inline-flex h-7 items-center gap-1 rounded-full border border-[#e9d5ff] bg-[#f3e8ff] px-3 text-xs font-semibold text-[#7e22ce] hover:bg-[#ebd5ff] shadow-2xs transition-colors"
                          >
                            <Play className="size-2.5 fill-current text-[#7e22ce]" />
                            <span>{startingId === paper.id ? '...' : 'Start'}</span>
                          </button>
                        )}

                        {isDone && (
                          <>
                            <button
                              type="button"
                              disabled={startingId === paper.id}
                              onClick={() => void handleStart(paper.id)}
                              className="inline-flex h-7 items-center gap-1 rounded-full border border-[#dadce0] bg-white px-2.5 text-xs font-medium text-[#3c4043] hover:bg-[#f8f9fa]"
                            >
                              <RotateCcw className="size-2.5 text-[#5f6368]" />
                              <span>Retake</span>
                            </button>

                            {latest?.id && (
                              <Link
                                href={`/student/attempts/${latest.id}`}
                                className="inline-flex h-7 items-center gap-1 rounded-full border border-[#e9d5ff] bg-[#f3e8ff] px-2.5 text-xs font-semibold text-[#7e22ce] hover:bg-[#ebd5ff]"
                                title="Review Essay"
                              >
                                <Eye className="size-3 text-[#7e22ce]" />
                                <span>Review</span>
                              </Link>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
