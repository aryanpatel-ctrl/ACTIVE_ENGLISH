'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Filter,
  Inbox,
  PenLine,
  Search,
  Sparkles,
} from 'lucide-react';
import { listFacultySubmissions } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { toast } from 'sonner';

const TABS = [
  { id: 'pending', label: 'Pending Marking' },
  { id: 'in_review', label: 'In Review' },
  { id: 'reviewed', label: 'Reviewed & Released' },
  { id: 'all', label: 'All Submissions' },
];

function statusBadge(status) {
  if (status === 'pending') {
    return {
      label: 'Pending',
      tone: 'border-[#feefc3] bg-[#fffdf7] text-[#b06000]',
    };
  }
  if (status === 'in_review') {
    return {
      label: 'In Review',
      tone: 'border-[#d2e3fc] bg-[#f8fbff] text-[#1967d2]',
    };
  }
  if (status === 'reviewed') {
    return {
      label: 'Reviewed',
      tone: 'border-[#ceead6] bg-[#f6fcf8] text-[#137333]',
    };
  }
  return {
    label: status || 'Unknown',
    tone: 'border-[#e2e4e7] bg-[#f8f9fa] text-[#565b61]',
  };
}

function timeAgo(dateString) {
  if (!dateString) return '—';
  const diff = Date.now() - new Date(dateString).getTime();
  const minutes = Math.max(0, Math.floor(diff / 60000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

function formatBand(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(1);
}

export default function FacultyReviewQueue() {
  const searchParams = useSearchParams();
  const initialTab = TABS.some((item) => item.id === searchParams.get('status'))
    ? searchParams.get('status')
    : 'pending';
  const [tab, setTab] = useState(initialTab);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [taskFilter, setTaskFilter] = useState('all'); // 'all' | 'task1' | 'task2'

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

  const filteredItems = useMemo(() => {
    return items.filter((row) => {
      if (taskFilter === 'task1' && row.taskType !== 'task1') return false;
      if (taskFilter === 'task2' && row.taskType !== 'task2') return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const studentName = row.student?.fullName?.toLowerCase() || '';
      const studentEmail = row.student?.email?.toLowerCase() || '';
      const paperTitle = row.paper?.title?.toLowerCase() || '';
      return studentName.includes(q) || studentEmail.includes(q) || paperTitle.includes(q);
    });
  }, [items, searchQuery, taskFilter]);

  return (
    <div className="space-y-6">
      {/* ── High-Level Enterprise Page Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e7eb] pb-5">
        <div>
          <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
            Writing Review Queue
          </h1>
          <p className="text-xs text-[#565b61] mt-0.5">
            Select candidate submissions to grade across Task Achievement, Coherence, Lexical Resource, and Grammar.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#dadce0] bg-[#f8f9fa] px-3 py-1 text-xs font-semibold text-[#1f2328]">
            <PenLine className="size-3.5 text-[#1967d2]" />
            <span>{items.length} Submissions in Queue</span>
          </span>
        </div>
      </div>

      {/* ── Segmented Control Filter Tabs ── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-full border border-[#dadce0] bg-[#f1f3f4] p-0.5 shadow-2xs">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-medium transition-all',
                tab === item.id
                  ? 'bg-white text-[#1967d2] font-semibold shadow-2xs'
                  : 'text-[#5f6368] hover:text-[#1f2328]',
              )}
            >
              {tab === item.id && <span className="size-1.5 rounded-full bg-[#1967d2]" />}
              {item.label}
            </button>
          ))}
        </div>

        {/* Search & Task Filter Bar */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 size-3.5 text-[#8c8c8c]" />
            <input
              type="text"
              placeholder="Search candidate or test…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-48 rounded-full border border-[#dadce0] bg-white pl-8 pr-3 text-xs text-[#1f2328] placeholder:text-[#8c8c8c] focus:border-[#1967d2] focus:outline-none md:w-60"
            />
          </div>

          <div className="inline-flex items-center rounded-full border border-[#dadce0] bg-white p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setTaskFilter('all')}
              className={cn(
                'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                taskFilter === 'all'
                  ? 'bg-[#1f2328] text-white font-semibold'
                  : 'text-[#565b61] hover:text-[#1f2328]',
              )}
            >
              All Tasks
            </button>
            <button
              type="button"
              onClick={() => setTaskFilter('task1')}
              className={cn(
                'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                taskFilter === 'task1'
                  ? 'bg-[#1f2328] text-white font-semibold'
                  : 'text-[#565b61] hover:text-[#1f2328]',
              )}
            >
              Task 1
            </button>
            <button
              type="button"
              onClick={() => setTaskFilter('task2')}
              className={cn(
                'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                taskFilter === 'task2'
                  ? 'bg-[#1f2328] text-white font-semibold'
                  : 'text-[#565b61] hover:text-[#1f2328]',
              )}
            >
              Task 2
            </button>
          </div>
        </div>
      </div>

      {/* ── Loading Skeleton ── */}
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
        </div>
      ) : null}

      {/* ── Empty State ── */}
      {!loading && filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-12 text-center">
          <Inbox className="mx-auto size-8 text-[#8c8c8c] mb-2" />
          <h3 className="text-xs font-semibold text-[#1f2328]">
            No submissions found
          </h3>
          <p className="mt-1 text-[11px] text-[#565b61] max-w-sm mx-auto">
            {searchQuery
              ? 'No student submissions matched your current search filters.'
              : 'There are no submissions in this category. New tests will appear when candidates complete writing.'}
          </p>
        </div>
      ) : null}

      {/* ── Submissions Cards List ── */}
      {!loading && filteredItems.length > 0 ? (
        <div className="space-y-3">
          {filteredItems.map((row) => {
            const badge = statusBadge(row.status);
            const isTask2 = row.taskType === 'task2';
            return (
              <div
                key={row.id}
                className="group flex flex-col justify-between rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] transition-all sm:flex-row sm:items-center gap-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="grid size-6 place-items-center rounded-full bg-[#1f2328] text-[10px] font-bold text-white shadow-2xs">
                      {row.student?.fullName
                        ?.split(/\s+/)
                        .slice(0, 1)
                        .map((p) => p[0])
                        .join('')
                        .toUpperCase() || 'S'}
                    </span>
                    <span className="font-semibold text-sm text-[#1f2328]">
                      {row.student?.fullName}
                    </span>
                    <span className="text-xs text-[#8c8c8c]">
                      ({row.student?.email})
                    </span>

                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.tone}`}
                    >
                      {badge.label}
                    </span>

                    {row.aiEvaluation && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#e9d5ff] bg-[#f3e8ff] px-2 py-0.5 text-[10px] font-semibold text-[#7e22ce]">
                        <Sparkles className="size-2.5" /> AI Evaluated
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#565b61]">
                    <span className="font-medium text-[#1f2328]">
                      {row.paper?.title}
                    </span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#1f2328]">
                      {isTask2 ? 'Task 2 (Essay)' : 'Task 1 (Report)'}
                    </span>
                    <span>·</span>
                    <span className={row.wordCount < (isTask2 ? 250 : 150) ? 'text-[#b06000] font-medium' : 'text-[#137333] font-medium'}>
                      {row.wordCount} words
                    </span>
                    <span>·</span>
                    <span className="text-[#8c8c8c]">
                      Submitted {timeAgo(row.submittedAt)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {row.score?.bandScore != null && (
                    <div className="text-right">
                      <p className="text-[10px] uppercase font-semibold text-[#5f6368]">Released</p>
                      <p className="text-sm font-bold text-[#137333]">
                        Band {formatBand(row.score.bandScore)}
                      </p>
                    </div>
                  )}

                  <Link
                    href={`/faculty/reviews/${row.id}`}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold shadow-2xs transition-colors',
                      row.status === 'reviewed'
                        ? 'border border-[#dadce0] bg-white text-[#1f2328] hover:bg-[#f8f9fa]'
                        : 'border border-[#c2e7ff] bg-[#e8f0fe] text-[#1967d2] hover:bg-[#d3e3fd]',
                    )}
                  >
                    <span>
                      {row.status === 'reviewed'
                        ? 'View Feedback'
                        : row.status === 'in_review'
                        ? 'Resume Marking'
                        : 'Score Now'}
                    </span>
                    <ArrowRight className="size-3" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
