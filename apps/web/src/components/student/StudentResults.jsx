'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, FileText, Trophy } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getStudentProgress, listStudentAssignments } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { formatBand, mockBadge } from './student-utils';

const HISTORY_PAGE_SIZE = 8;

function skillLabel(skill) {
  if (skill === 'listening') return 'Listening';
  if (skill === 'writing') return 'Writing';
  return 'Reading';
}

export default function StudentResults() {
  const [progress, setProgress] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [historyPage, setHistoryPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const [progressData, assignmentData] = await Promise.all([
          getStudentProgress(),
          listStudentAssignments(),
        ]);
        if (!cancelled) {
          setProgress(progressData);
          setItems(assignmentData.items ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load results');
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

  const scored = useMemo(
    () =>
      items.filter(
        (row) =>
          row.status === 'completed' ||
          row.overallBandScore != null ||
          row.readingBandScore != null ||
          row.listeningBandScore != null ||
          row.writingBandScore != null,
      ),
    [items],
  );

  const skillChart = useMemo(
    () =>
      (progress?.charts?.skillAverages ?? []).map((row) => ({
        name: row.name,
        average: row.average ?? 0,
        hasData: row.average != null,
      })),
    [progress],
  );

  const trendChart = progress?.charts?.overallTrend ?? [];
  const history = progress?.history ?? [];
  const historyPageCount = Math.max(1, Math.ceil(history.length / HISTORY_PAGE_SIZE));
  const pagedHistory = useMemo(() => {
    const page = Math.min(historyPage, historyPageCount);
    const start = (page - 1) * HISTORY_PAGE_SIZE;
    return history.slice(start, start + HISTORY_PAGE_SIZE);
  }, [history, historyPage, historyPageCount]);

  useEffect(() => {
    setHistoryPage((page) => Math.min(page, historyPageCount));
  }, [historyPageCount]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 rounded-xl bg-[#f0f1f2]" />
        <div className="grid gap-4 xl:grid-cols-2">
          <Skeleton className="h-56 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-56 rounded-xl bg-[#f0f1f2]" />
        </div>
        <Skeleton className="h-64 rounded-xl bg-[#f0f1f2]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Page Header ── */}
      <div className="border-b border-[#e5e7eb] pb-5">
        <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
          Results & Progress
        </h1>
        <p className="text-xs text-[#565b61] mt-0.5">
          Official Cambridge mock bands, evaluation history, and skill performance trends.
        </p>
      </div>

      {/* ── Two Analytics Charts ── */}
      <div className="grid gap-4 xl:grid-cols-2">
        {/* Skill Averages Bar Chart */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
          <h2 className="text-xs font-semibold text-[#1f2328]">Skill Averages</h2>
          <div className="mt-3 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={skillChart} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f1f2" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize={11} tick={{ fill: '#71767d' }} />
                <YAxis domain={[0, 9]} axisLine={false} tickLine={false} fontSize={10} tick={{ fill: '#71767d' }} />
                <Tooltip
                  formatter={(value, _name, item) =>
                    item?.payload?.hasData
                      ? [Number(value).toFixed(1), 'Average Band']
                      : ['—', 'Average Band']
                  }
                  cursor={{ fill: '#f8f9fa' }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e5e7eb',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                    color: '#1f2328',
                    fontSize: '12px',
                    fontWeight: 500,
                  }}
                />
                <Bar dataKey="average" fill="#1f2328" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Band Progression Trend */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
          <h2 className="text-xs font-semibold text-[#1f2328]">Band Progression</h2>
          <div className="mt-3 h-48">
            {trendChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendChart} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f1f2" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} fontSize={10} tick={{ fill: '#71767d' }} />
                  <YAxis domain={[0, 9]} axisLine={false} tickLine={false} fontSize={10} tick={{ fill: '#71767d' }} />
                  <Tooltip
                    formatter={(value) => [Number(value).toFixed(1), 'Band Score']}
                    cursor={{ stroke: '#d8dce0' }}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #e5e7eb',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                      color: '#1f2328',
                      fontSize: '12px',
                      fontWeight: 500,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="band"
                    stroke="#1f2328"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#1f2328', strokeWidth: 0 }}
                    activeDot={{ r: 4.5, fill: '#1f2328', stroke: '#fff', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-xs text-[#71767d]">
                No scored history yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Mock Results List ── */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#1f2328]">Official Mock Results</h2>
        {scored.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d8dce0] bg-[#f8f9fa] px-6 py-10 text-center text-xs text-[#6b7280]">
            No scored mocks yet. Complete a mock or wait for writing evaluation.
          </div>
        ) : (
          <div className="space-y-2.5">
            {scored.map((row) => (
              <div
                key={row.id}
                className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] transition-all"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/student/mocks/${row.id}`}
                      className="text-sm font-semibold text-[#2563eb] hover:underline"
                    >
                      {row.mockTest.title}
                    </Link>
                    <p className="mt-0.5 text-xs text-[#6b7280]">
                      Writing status: {row.writingReviewStatus}
                      {row.submittedAt ? ` · Submitted ${new Date(row.submittedAt).toLocaleDateString()}` : ''}
                    </p>
                  </div>
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${mockBadge(row).tone}`}
                  >
                    {mockBadge(row).label}
                  </span>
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
            ))}
          </div>
        )}
      </div>

      {/* ── Recent Attempts Table ── */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#1f2328]">Recent Practice Attempts</h2>
        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d8dce0] bg-[#f8f9fa] px-6 py-8 text-center text-xs text-[#6b7280]">
            Practice or mock submissions will show here.
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-2xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5e7eb] bg-[#f8f9fa] text-[11px] font-medium text-[#71767d]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Test Name</th>
                  <th className="px-4 py-2.5 font-medium">Module</th>
                  <th className="px-4 py-2.5 font-medium">Submitted</th>
                  <th className="px-4 py-2.5 font-medium">Band Score</th>
                  <th className="px-4 py-2.5 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f1f2]">
                {pagedHistory.map((row) => (
                  <tr key={row.id || row.attemptId} className="hover:bg-[#f8f9fa] transition-colors">
                    <td className="px-4 py-3 font-medium text-[#1f2328]">
                      {row.paperTitle}
                    </td>
                    <td className="px-4 py-3 text-[#565b61]">
                      {skillLabel(row.skill)}
                    </td>
                    <td className="px-4 py-3 text-[#6b7280]">
                      {row.submittedAt ? new Date(row.submittedAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#1f2328]">
                      {row.bandScore != null ? `Band ${formatBand(row.bandScore)}` : 'Under Review'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={row.skill === 'writing' ? '/student/results' : `/student/attempts/${row.id || row.attemptId}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563eb] hover:underline"
                      >
                        Breakdown <ArrowRight className="size-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Pagination Controls */}
            <div className="flex items-center justify-between border-t border-[#e5e7eb] px-4 py-2.5 bg-[#f8f9fa] text-xs text-[#6b7280]">
              <span>
                {history.length} attempt{history.length === 1 ? '' : 's'} total
              </span>
              <div className="flex items-center gap-2">
                <span>
                  Page {Math.min(historyPage, historyPageCount)} of {historyPageCount}
                </span>
                <button
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="size-7 rounded-md border border-[#d8dce0] bg-white flex items-center justify-center text-[#1f2328] disabled:opacity-40 hover:bg-[#f3f4f6]"
                >
                  <ChevronLeft className="size-3.5" />
                </button>
                <button
                  type="button"
                  disabled={historyPage >= historyPageCount}
                  onClick={() => setHistoryPage((p) => Math.min(historyPageCount, p + 1))}
                  className="size-7 rounded-md border border-[#d8dce0] bg-white flex items-center justify-center text-[#1f2328] disabled:opacity-40 hover:bg-[#f3f4f6]"
                >
                  <ChevronRight className="size-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
