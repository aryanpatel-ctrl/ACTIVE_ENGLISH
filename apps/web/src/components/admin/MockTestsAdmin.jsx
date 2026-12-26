'use client';

import { useLatestRequest } from '@/hooks/useLatestRequest';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  FileCheck2,
  Plus,
  Search,
  UsersRound,
} from 'lucide-react';
import { listMockTests } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

const tabs = [
  ['', 'All Mocks'],
  ['draft', 'Drafts'],
  ['scheduled', 'Scheduled'],
  ['live', 'Active Live'],
  ['completed', 'Completed'],
];

function dateLabel(value) {
  if (!value) return 'Not scheduled';
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

export default function MockTestsAdmin() {
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, pageCount: 1, counts: {} });
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const beginRequest = useLatestRequest();
  const load = useCallback(async () => {
    const request = beginRequest();
    setLoading(true);
    try {
      const result = await listMockTests({ status, search, page, pageSize: 12 });
      if (!request.isCurrent()) return; // a newer search has started; this answer is for old input
      setItems(result.items ?? []);
      setMeta(result);
    } catch (err) {
      if (request.isCurrent()) toast.error(err instanceof Error ? err.message : 'Could not load mock tests');
    } finally {
      if (request.isCurrent()) setLoading(false);
    }
  }, [beginRequest, page, search, status]);

  useEffect(() => {
    const timer = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  return (
    <div className="space-y-6">
      {/* ── Top Header ── */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C86D3B]/30 bg-[#F4E8E1] px-2.5 py-0.5 text-[10.5px] font-bold text-[#C86D3B] mb-2">
            <span>◆</span>
            <span>IELTS CBT Engine</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            Mock Tests Manager
          </h1>
          <p className="mt-1 text-xs text-[#71767d]">
            Assemble full 3-skill IELTS exam sessions (Reading, Listening, Writing), schedule batches, and track live test results.
          </p>
        </div>

        <Link
          href="/admin/mocks/new"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
        >
          <Plus className="size-3.5" />
          <span>Create Mock Draft</span>
        </Link>
      </div>

      {/* ── Status Tab Pills ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[#d8dce0] bg-white p-1 shadow-2xs overflow-x-auto max-w-full">
          {tabs.map(([value, label]) => {
            const active = status === value;
            return (
              <button
                key={value || 'all'}
                type="button"
                onClick={() => {
                  setStatus(value);
                  setPage(1);
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#1f2328] text-white shadow-2xs'
                    : 'text-[#71767d] hover:text-[#1f2328]'
                }`}
              >
                <span>{label}</span>
                {meta.counts?.[value || 'all'] !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-[#f0f1f2] text-[#71767d]'
                    }`}
                  >
                    {meta.counts[value || 'all']}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#71767d]" />
          <input
            type="text"
            className="h-9 w-full rounded-xl border border-[#d8dce0] bg-white pl-9 pr-3 text-xs text-[#1f2328] placeholder:text-[#71767d] focus:border-[#C86D3B] focus:outline-none shadow-2xs"
            placeholder="Search mock title…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
          />
        </div>
      </div>

      {/* ── Mock Test List Card ── */}
      <div className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xs">
        <div className="divide-y divide-[#f0f1f2]">
          {loading ? (
            [1, 2, 3].map((row) => (
              <div key={row} className="p-5">
                <Skeleton className="h-16 rounded-xl bg-[#e5e7eb]" />
              </div>
            ))
          ) : items.length ? (
            items.map((mock) => {
              const selected = [
                mock.readingPaperId,
                mock.listeningPaperId,
                mock.writingPaperId,
              ].filter(Boolean).length;
              const showResults =
                mock.status === 'live' ||
                mock.status === 'completed' ||
                (mock._count?.assignments ?? 0) > 0;
              const assigned = mock._count?.assignments ?? 0;
              const isAllPapers = selected === 3;

              return (
                <div
                  key={mock.id}
                  className="grid gap-4 p-5 lg:grid-cols-[1fr_auto] lg:items-center hover:bg-[#f8f9fa]/50 transition-colors"
                >
                  <div className="flex min-w-0 items-start gap-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#f8f9fa] border border-[#e5e7eb] text-[#1f2328]">
                      <ClipboardCheck className="size-5 text-[#565b61]" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate font-bold text-sm text-[#1f2328]">{mock.title}</h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                            mock.status === 'live' || mock.status === 'completed'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {mock.status}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#71767d]">
                        <span className="inline-flex items-center gap-1.5">
                          <CalendarClock className="size-3.5" />
                          <span>{dateLabel(mock.scheduledLaunchAt)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <UsersRound className="size-3.5" />
                          <span>{assigned} candidates assigned</span>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 font-medium ${
                            isAllPapers ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          <CircleAlert className="size-3.5" />
                          <span>{selected}/3 Papers Selected</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {showResults && (
                      <Link
                        href={`/admin/mocks/${mock.id}/results`}
                        className="inline-flex items-center rounded-xl bg-[#1f2328] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
                      >
                        Analytics
                      </Link>
                    )}
                    <Link
                      href={`/admin/mocks/${mock.id}`}
                      className="inline-flex items-center rounded-xl border border-[#d8dce0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
                    >
                      Edit Draft
                    </Link>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="px-6 py-20 text-center">
              <FileCheck2 className="mx-auto mb-3 size-8 text-[#71767d]" />
              <p className="font-bold text-[#1f2328]">No mock tests created yet</p>
              <p className="mt-1 text-xs text-[#71767d]">
                Assemble reading, listening, and writing papers into a comprehensive mock exam.
              </p>
              <Link
                href="/admin/mocks/new"
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
              >
                <Plus className="size-3.5" />
                <span>Create First Draft</span>
              </Link>
            </div>
          )}
        </div>

        {/* ── Pagination Footer ── */}
        <div className="flex items-center justify-between border-t border-[#f0f1f2] px-5 py-3 text-xs text-[#71767d]">
          <span>{meta.total ?? 0} total mocks</span>
          <div className="flex items-center gap-2">
            <span>Page {meta.page ?? page} of {Math.max(meta.pageCount ?? 1, 1)}</span>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
              className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#1f2328] disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= (meta.pageCount ?? 1)}
              onClick={() => setPage((value) => value + 1)}
              className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#1f2328] disabled:opacity-40"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
