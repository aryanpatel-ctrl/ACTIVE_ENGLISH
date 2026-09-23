'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ScrollText, Search, ShieldCheck } from 'lucide-react';
import { listAdminAuditLogs } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

const PAGE_SIZE = 30;

function formatTime(value) {
  return new Intl.DateTimeFormat('en', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value));
}

export default function AdminAuditLogs() {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [actionDraft, setActionDraft] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listAdminAuditLogs({
        page,
        pageSize: PAGE_SIZE,
        ...(action ? { action } : {}),
      });
      setData(result);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load audit logs');
    } finally {
      setLoading(false);
    }
  }, [page, action]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch / prop sync, tracked for the exam-shell refactor
    void load();
  }, [load]);

  const meta = data?.meta;
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      {/* ── Top Header ── */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[10.5px] font-bold text-purple-700 mb-2">
            <span>◆</span>
            <span>Security & Proctor Integrity</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            Audit Logs
          </h1>
          <p className="mt-1 text-xs text-[#71767d] max-w-2xl">
            Auth events, exam integrity (tab switches, full-screen violations, copy-paste events), and protected administrative actions.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl border border-[#d8dce0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1f2328] shadow-2xs">
          <ScrollText className="size-3.5 text-[#565b61]" />
          <span>{meta ? `${meta.total} events recorded` : '—'}</span>
        </div>
      </div>

      {/* ── Search Filter Form ── */}
      <form
        className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setAction(actionDraft.trim());
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#71767d]" />
          <input
            type="text"
            className="h-9 w-full rounded-xl border border-[#d8dce0] bg-white pl-9 pr-3 text-xs text-[#1f2328] placeholder:text-[#71767d] focus:border-[#C86D3B] focus:outline-none shadow-2xs"
            placeholder="Filter by action (e.g. attempt.integrity, auth.login, mock.create)…"
            value={actionDraft}
            onChange={(event) => setActionDraft(event.target.value)}
          />
        </div>
        <button
          type="submit"
          className="inline-flex h-9 items-center justify-center rounded-xl bg-[#1f2328] px-4 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
        >
          Filter
        </button>
        {action ? (
          <button
            type="button"
            className="inline-flex h-9 items-center justify-center rounded-xl border border-[#d8dce0] bg-white px-3 text-xs font-semibold text-[#71767d] hover:text-[#1f2328] hover:bg-[#f8f9fa] transition-colors shadow-2xs"
            onClick={() => {
              setActionDraft('');
              setAction('');
              setPage(1);
            }}
          >
            Clear
          </button>
        ) : null}
      </form>

      {/* ── Audit Event Table Card ── */}
      <div className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xs">
        <div className="grid grid-cols-[10rem_1.2fr_10rem_minmax(0,1.2fr)] gap-3 border-b border-[#f0f1f2] bg-[#f8f9fa] px-5 py-3 text-[10.5px] font-bold uppercase tracking-wider text-[#71767d] max-md:hidden">
          <span>Timestamp</span>
          <span>Action Event</span>
          <span>Actor Identity</span>
          <span>Target / Metadata</span>
        </div>

        {loading && !items.length ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl bg-[#e5e7eb]" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="px-5 py-12 text-center text-xs text-[#71767d]">
            No audit events match the specified filter.
          </p>
        ) : (
          <ul className="divide-y divide-[#f0f1f2]">
            {items.map((row) => (
              <li
                key={row.id}
                className="grid grid-cols-1 gap-2 px-5 py-3 text-xs md:grid-cols-[10rem_1.2fr_10rem_minmax(0,1.2fr)] md:items-start md:gap-3 hover:bg-[#f8f9fa]/60 transition-colors"
              >
                <time
                  className="text-[11px] text-[#71767d]"
                  dateTime={row.createdAt}
                >
                  {formatTime(row.createdAt)}
                </time>
                <div className="min-w-0">
                  <span className="inline-block rounded-md border border-[#e5e7eb] bg-[#f8f9fa] px-2 py-0.5 font-mono text-[10.5px] font-bold text-[#1f2328]">
                    {row.action}
                  </span>
                </div>
                <div className="min-w-0 truncate text-xs font-semibold text-[#1f2328]">
                  {row.actor?.fullName ?? row.actor?.email ?? 'System'}
                </div>
                <div className="min-w-0 space-y-0.5 text-[11px] text-[#71767d]">
                  {row.target ? (
                    <p className="truncate font-medium text-[#1f2328]">{row.target}</p>
                  ) : null}
                  {row.details && Object.keys(row.details).length ? (
                    <p className="truncate font-mono text-[10px] text-[#71767d]">
                      {JSON.stringify(row.details)}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}

        {/* ── Pagination Footer ── */}
        <div className="flex items-center justify-between border-t border-[#f0f1f2] px-5 py-3 text-xs text-[#71767d]">
          <span>{meta?.total ?? 0} total events</span>
          <div className="flex items-center gap-2">
            <span>Page {meta?.page ?? page} of {Math.max(meta?.pageCount ?? 1, 1)}</span>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((v) => v - 1)}
              className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#1f2328] disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= (meta?.pageCount ?? 1)}
              onClick={() => setPage((v) => v + 1)}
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
