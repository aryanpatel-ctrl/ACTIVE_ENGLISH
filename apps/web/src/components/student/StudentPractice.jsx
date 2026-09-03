'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck,
  Headphones,
  LayoutGrid,
  List,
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
  { id: 'scored', label: 'Completed' },
];

function isSubmitted(status) {
  return status === 'submitted' || status === 'auto_submitted';
}

function paperState(paper) {
  const latest = paper.latestAttempt;
  if (!latest || !isSubmitted(latest.status)) {
    return {
      key: 'not_started',
      label: 'Not Started',
      tone: 'bg-[#f1f3f4] text-[#5f6368] border-[#dadce0]',
    };
  }
  if (latest.bandScore != null) {
    return {
      key: 'scored',
      label: `Band ${formatBand(latest.bandScore)}`,
      tone: 'bg-[#e6f4ea] text-[#137333] border-[#ceead6]',
    };
  }
  return {
    key: 'scored',
    label: 'Completed',
    tone: 'bg-[#e6f4ea] text-[#137333] border-[#ceead6]',
  };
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

export default function StudentPractice({ skill = 'reading' }) {
  const router = useRouter();
  const listening = skill === 'listening';
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState('');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [seriesFilter, setSeriesFilter] = useState('all');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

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

  // Extract unique series
  const seriesList = useMemo(() => {
    const set = new Set();
    items.forEach((p) => set.add(extractSeries(p.title)));
    return Array.from(set);
  }, [items]);

  // Filtered items
  const visible = useMemo(() => {
    return items.filter((paper) => {
      const state = paperState(paper);
      const matchesStatus = statusFilter === 'all' || state.key === statusFilter;
      const matchesSeries = seriesFilter === 'all' || extractSeries(paper.title) === seriesFilter;
      const matchesQuery =
        !query.trim() ||
        String(paper.title || '')
          .toLowerCase()
          .includes(query.trim().toLowerCase());
      return matchesStatus && matchesSeries && matchesQuery;
    });
  }, [items, statusFilter, seriesFilter, query]);

  return (
    <div className="space-y-6">
      {/* ── Top Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e7eb] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
              {listening ? 'Listening Practice Library' : 'Reading Practice Library'}
            </h1>
            <span className="rounded-full border border-[#d2e3fc] bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#1967d2]">
              {items.length} {items.length === 1 ? 'Paper' : 'Papers'}
            </span>
          </div>
          <p className="text-xs text-[#565b61] mt-0.5">
            {listening
              ? 'Official four-part Cambridge listening papers with high-fidelity audio, question palette, and instant score checking.'
              : 'Official Cambridge academic reading tests with split-screen passage reader, timer, and automated band conversion.'}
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
                ? 'bg-white text-[#1967d2] font-semibold shadow-2xs border border-[#dadce0]'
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
                ? 'bg-white text-[#1967d2] font-semibold shadow-2xs border border-[#dadce0]'
                : 'text-[#5f6368] hover:text-[#1f2328]',
            )}
            title="Table view"
          >
            <List className="size-3.5" />
            <span>Table</span>
          </button>
        </div>
      </div>

      {/* ── Toolbar: Status Filters + Search + Series Filter ── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Status Filter Pills */}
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
                    ? 'border border-[#c2e7ff] bg-[#e8f0fe] text-[#1967d2] font-semibold'
                    : 'border border-[#dadce0] bg-white text-[#5f6368] hover:bg-[#f8f9fa] hover:text-[#1f2328]',
                )}
              >
                {f.label}
              </button>
            );
          })}

          {/* Series dropdown filter */}
          {seriesList.length > 1 && (
            <select
              value={seriesFilter}
              onChange={(e) => setSeriesFilter(e.target.value)}
              className="h-7 rounded-full border border-[#dadce0] bg-white px-3 text-xs font-medium text-[#3c4043] shadow-2xs focus:outline-none cursor-pointer hover:bg-[#f8f9fa]"
            >
              <option value="all">All Series ({seriesList.length})</option>
              {seriesList.map((s) => (
                <option key={s} value={s}>
                  Series: {s}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#5f6368]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${listening ? 'listening' : 'reading'} tests...`}
            className="h-8 w-full rounded-full border border-[#dadce0] bg-white pl-9 pr-8 text-xs text-[#1f2328] placeholder:text-[#5f6368] focus:border-[#1967d2] focus:ring-1 focus:ring-[#1967d2] focus:outline-none"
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
          No practice papers match your search or filter selection.
        </div>
      ) : null}

      {/* ── View 1: Card Grid Mode ── */}
      {!loading && visible.length > 0 && viewMode === 'grid' && (
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((paper) => {
            const latest = paper.latestAttempt;
            const isDone = latest && isSubmitted(latest.status);
            const state = paperState(paper);
            const sectionCount = paper._count?.sections ?? (listening ? 4 : 3);
            const series = extractSeries(paper.title);

            return (
              <div
                key={paper.id}
                className="group flex flex-col justify-between rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] hover:shadow-xs transition-all"
              >
                <div>
                  {/* Top metadata & status badge */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#5f6368]">
                      <span className="rounded bg-[#f1f3f4] px-1.5 py-0.5 font-semibold text-[#3c4043]">
                        {series}
                      </span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <Clock className="size-3 text-[#5f6368]" />
                        {listening ? '30m' : '60m'}
                      </span>
                    </div>

                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${state.tone}`}
                    >
                      {state.label}
                    </span>
                  </div>

                  {/* Title */}
                  <h2 className="mt-2.5 text-sm font-semibold text-[#1f2328] line-clamp-2 leading-snug group-hover:text-[#1967d2] transition-colors">
                    {paper.title}
                  </h2>

                  {/* Test Format specs */}
                  <div className="mt-2.5 flex items-center gap-3 text-xs text-[#565b61]">
                    <span>{sectionCount} {listening ? 'Audio Parts' : 'Passages'}</span>
                    <span>·</span>
                    <span>40 Questions</span>
                  </div>

                  {/* Scored strip for completed tests */}
                  {isDone && latest && (
                    <div className="mt-2.5 flex items-center justify-between rounded-lg border border-[#ceead6] bg-[#f6fcf8] px-2.5 py-1.5 text-[11px]">
                      <span className="text-[#5f6368]">
                        Sat {formatWhen(latest.submittedAt) || 'Recent'}
                        {latest.rawScore != null ? ` · Score ${latest.rawScore}/${latest.maxScore || 40}` : ''}
                      </span>
                      <span className="font-bold text-[#137333]">
                        Band {formatBand(latest.bandScore)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Bottom Action Buttons: Start Timed Test OR (Retake + Review Answers) */}
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#f1f3f4] pt-3">
                  {!isDone && (
                    <button
                      type="button"
                      disabled={startingId === paper.id}
                      onClick={() => void handleStart(paper.id)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#c2e7ff] bg-[#e8f0fe] px-3.5 text-xs font-semibold text-[#1967d2] hover:bg-[#d3e3fd] hover:border-[#a8d7fa] transition-colors shadow-2xs disabled:opacity-50"
                    >
                      <Play className="size-3 fill-current text-[#1967d2]" />
                      <span>{startingId === paper.id ? 'Launching…' : 'Start Timed Test'}</span>
                    </button>
                  )}

                  {isDone && (
                    <>
                      <button
                        type="button"
                        disabled={startingId === paper.id}
                        onClick={() => void handleStart(paper.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3 text-xs font-medium text-[#3c4043] hover:bg-[#f8f9fa] hover:text-[#1f2328] transition-colors shadow-2xs disabled:opacity-50"
                      >
                        <RotateCcw className="size-3 text-[#5f6368]" />
                        <span>{startingId === paper.id ? 'Launching…' : 'Retake'}</span>
                      </button>

                      {latest?.id && (
                        <Link
                          href={`/student/attempts/${latest.id}`}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-[#ceead6] bg-[#e6f4ea] px-3 text-xs font-semibold text-[#137333] hover:bg-[#c4eed0] transition-colors shadow-2xs"
                        >
                          <Eye className="size-3 text-[#137333]" />
                          <span>Review Answers</span>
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
                <th className="px-4 py-2.5 font-semibold">Test Paper Title</th>
                <th className="px-4 py-2.5 font-semibold">Series / Format</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold">Band Score</th>
                <th className="px-4 py-2.5 font-semibold">Last Attempt</th>
                <th className="px-4 py-2.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f3f4]">
              {visible.map((paper) => {
                const latest = paper.latestAttempt;
                const isDone = latest && isSubmitted(latest.status);
                const state = paperState(paper);
                const series = extractSeries(paper.title);

                return (
                  <tr key={paper.id} className="hover:bg-[#f8f9fa] transition-colors">
                    {/* Title */}
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#1f2328]">{paper.title}</p>
                      <p className="text-[11px] text-[#5f6368]">
                        {listening ? 'Listening 30m · 40 Questions' : 'Reading 60m · 3 Passages'}
                      </p>
                    </td>

                    {/* Series */}
                    <td className="px-4 py-3">
                      <span className="rounded bg-[#f1f3f4] px-2 py-0.5 text-[11px] font-medium text-[#3c4043]">
                        {series}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${state.tone}`}
                      >
                        {state.label}
                      </span>
                    </td>

                    {/* Band Score */}
                    <td className="px-4 py-3">
                      {isDone && latest?.bandScore != null ? (
                        <span className="font-bold text-[#137333]">
                          Band {formatBand(latest.bandScore)}
                        </span>
                      ) : (
                        <span className="text-[#8c8c8c]">—</span>
                      )}
                    </td>

                    {/* Last sat date */}
                    <td className="px-4 py-3 text-[#5f6368]">
                      {isDone && latest ? formatWhen(latest.submittedAt) || 'Recent' : '—'}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {!isDone && (
                          <button
                            type="button"
                            disabled={startingId === paper.id}
                            onClick={() => void handleStart(paper.id)}
                            className="inline-flex h-7 items-center gap-1 rounded-full border border-[#c2e7ff] bg-[#e8f0fe] px-3 text-xs font-semibold text-[#1967d2] hover:bg-[#d3e3fd] shadow-2xs transition-colors"
                          >
                            <Play className="size-2.5 fill-current text-[#1967d2]" />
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
                                className="inline-flex h-7 items-center gap-1 rounded-full border border-[#ceead6] bg-[#e6f4ea] px-2.5 text-xs font-semibold text-[#137333] hover:bg-[#c4eed0]"
                                title="Review Answers"
                              >
                                <Eye className="size-3 text-[#137333]" />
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
