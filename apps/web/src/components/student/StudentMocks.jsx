'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Clock, FileText, Play } from 'lucide-react';
import { listStudentAssignments } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { formatBand, getMockWindow, mockBadge } from './student-utils';

export default function StudentMocks() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());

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

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="border-b border-[#e5e7eb] pb-5">
        <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
          Assigned Mock Exams
        </h1>
        <p className="text-xs text-[#565b61] mt-0.5">
          Official Cambridge full-format exam assignments with Reading, Listening, and Writing modules.
        </p>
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

      {!loading && items.length > 0 ? (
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
                      {row.mockTest.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-[#6b7280]">
                      Status: {row.mockTest.status}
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
                    ['Overall', row.overallBandScore],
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
      ) : null}
    </div>
  );
}
