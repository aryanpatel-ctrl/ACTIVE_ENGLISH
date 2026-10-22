'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Clock, FileText, LayoutGrid, List, Play } from 'lucide-react';
import { listStudentAssignments } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import DataTable from '@/components/ui/DataTable';
import { formatBand, getMockWindow, mockBadge } from './student-utils';

export default function StudentMocks() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'table'

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const data = await listStudentAssignments();
        if (!cancelled) setItems(data.items ?? []);
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load mocks');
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

  const columns = useMemo(
    () => [
      {
        key: 'title',
        header: 'Test Name',
        render: (row) => {
          const windowState = getMockWindow(row.mockTest, now);
          return (
            <div>
              <Link
                href={`/student/mocks/${row.id}`}
                className="font-semibold text-[#1967d2] hover:underline"
              >
                {row.mockTest?.title || 'Mock Test'}
              </Link>
              <p className="mt-0.5 text-[11px] text-[#5f6368]">
                Status: {row.mockTest?.status || 'Active'}
                {windowState.opensAt
                  ? ` · Opens ${new Date(windowState.opensAt).toLocaleDateString()}`
                  : ''}
              </p>
            </div>
          );
        },
      },
      {
        key: 'scores',
        header: 'Scores (R / L / W)',
        render: (row) => (
          <span className="text-[#383d45]">
            R: {formatBand(row.readingBandScore)} · L: {formatBand(row.listeningBandScore)} · W: {formatBand(row.writingBandScore)}
          </span>
        ),
      },
      {
        key: 'status',
        header: 'Status',
        render: (row) => {
          const badge = mockBadge(row, now);
          return (
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${badge.tone}`}
            >
              {badge.label}
            </span>
          );
        },
      },
      {
        key: 'overall',
        header: 'Est. Overall Band',
        render: (row) =>
          row.overallBandScore != null ? (
            <span className="font-bold text-[#137333]">
              Band {formatBand(row.overallBandScore)}
            </span>
          ) : (
            <span className="text-[#8c8c8c]">—</span>
          ),
      },
      {
        key: 'action',
        header: 'Action',
        align: 'right',
        render: (row) => (
          <Link
            href={`/student/mocks/${row.id}`}
            className="inline-flex items-center gap-1 rounded-full border border-[#c2e7ff] bg-[#e8f0fe] px-3 py-1 text-xs font-semibold text-[#1967d2] hover:bg-[#d3e3fd] transition-colors shadow-2xs"
          >
            Enter Exam <ArrowRight className="size-3" />
          </Link>
        ),
      },
    ],
    [now],
  );

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e7eb] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
              Assigned Mock Exams
            </h1>
            <span className="rounded-full border border-[#d2e3fc] bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#1967d2]">
              {items.length} {items.length === 1 ? 'Exam' : 'Exams'}
            </span>
          </div>
          <p className="text-xs text-[#565b61] mt-0.5">
            Full-format IELTS-style exam assignments with Reading, Listening, and Writing modules.
          </p>
        </div>

        {/* View Switcher Toggle */}
        {items.length > 0 && (
          <div className="flex items-center gap-1 rounded-lg border border-[#dadce0] bg-[#f8f9fa] p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={cn(
                'flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors',
                viewMode === 'cards'
                  ? 'bg-white text-[#1967d2] font-semibold shadow-2xs border border-[#dadce0]'
                  : 'text-[#5f6368] hover:text-[#1f2328]',
              )}
              title="Cards view"
            >
              <LayoutGrid className="size-3.5" />
              <span>Cards</span>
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
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-28 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-28 rounded-xl bg-[#f0f1f2]" />
        </div>
      ) : null}

      {!loading && items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d8dce0] bg-[#f8f9fa] px-6 py-12 text-center">
          <p className="text-xs font-semibold text-[#1f2328]">No mock tests assigned yet</p>
          <p className="mt-1 text-xs text-[#565b61]">
            Ask your faculty or administrator to assign a mock exam, or take practice tests anytime.
          </p>
          <div className="mt-4">
            <Link
              href="/student/practice"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#1f2328] bg-[#1f2328] px-4 text-xs font-medium text-white hover:bg-black shadow-2xs transition-colors"
            >
              <Play className="size-3 fill-current text-white" />
              <span>Go to Practice Papers</span>
            </Link>
          </div>
        </div>
      ) : null}

      {!loading && items.length > 0 && viewMode === 'cards' && (
        <div className="space-y-3">
          {items.map((row) => {
            const windowState = getMockWindow(row.mockTest, now);
            const badge = mockBadge(row, now);
            return (
              <div
                key={row.id}
                className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] transition-all"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/student/mocks/${row.id}`}
                      className="text-sm font-semibold text-[#2563eb] hover:underline"
                    >
                      {row.mockTest?.title || 'Mock Test'}
                    </Link>
                    <p className="mt-0.5 text-xs text-[#6b7280]">
                      Status: {row.mockTest?.status || 'Active'}
                      {windowState.opensAt
                        ? ` · Opens ${new Date(windowState.opensAt).toLocaleString()}`
                        : ''}
                      {windowState.closesAt
                        ? ` · Until ${new Date(windowState.closesAt).toLocaleString()}`
                        : ''}
                    </p>
                    {!windowState.canStart && windowState.reason ? (
                      <p className="mt-1 text-xs font-medium text-amber-700">
                        {windowState.reason}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.tone}`}
                    >
                      {badge.label}
                    </span>
                    <Link
                      href={`/student/mocks/${row.id}`}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[#2563eb] hover:bg-[#eff6ff] transition-colors"
                    >
                      Enter Exam <ArrowRight className="size-3" />
                    </Link>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    ['Reading', row.readingBandScore],
                    ['Listening', row.listeningBandScore],
                    ['Writing', row.writingBandScore],
                    ['Est. overall', row.overallBandScore],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-[#f0f1f2] bg-[#f8f9fa] px-3 py-2">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-[#71767d]">
                        {label}
                      </p>
                      <p className="mt-0.5 text-base font-semibold text-[#1f2328]">
                        {formatBand(value)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && items.length > 0 && viewMode === 'table' && (
        <DataTable
          columns={columns}
          data={items}
          pagination={{ pageSize: 10, pageSizeOptions: [5, 10, 20] }}
        />
      )}
    </div>
  );
}
