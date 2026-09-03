'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  ClipboardList,
  FileText,
  Headphones,
  PenLine,
  Play,
  Plus,
  Sparkles,
  TrendingUp,
  Trophy,
} from 'lucide-react';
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
import { getStudentProgress } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import { formatBand, mockBadge } from './student-utils';

export default function StudentDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'mocks' | 'practice'

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const progress = await getStudentProgress();
        if (!cancelled) setData(progress);
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load dashboard');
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

  const counts = data?.counts ?? {};
  const mockRows = data?.upcoming ?? [];
  const historyRows = data?.history ?? [];

  const skillChart = useMemo(
    () =>
      (data?.charts?.skillAverages ?? []).map((row) => ({
        name: row.name,
        average: row.average ?? 0,
        hasData: row.average != null,
      })),
    [data],
  );

  const trendChart = useMemo(() => data?.charts?.overallTrend ?? [], [data]);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 rounded-xl bg-[#f0f1f2]" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-20 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-20 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-20 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-20 rounded-xl bg-[#f0f1f2]" />
        </div>
        <Skeleton className="h-64 rounded-xl bg-[#f0f1f2]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── Page Header (Minimal Google AI Studio Style) ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e7eb] pb-5">
        <div>
          <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
            Dashboard
          </h1>
          <p className="text-xs text-[#565b61] mt-0.5">
            Overview of your IELTS mock exams, test scores, and performance analytics.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/student/results"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#d8dce0] bg-white px-3.5 text-xs font-medium text-[#1f2328] shadow-2xs hover:bg-[#f3f4f6] transition-colors"
          >
            <FileText className="size-3.5 text-[#565b61]" />
            <span>Results</span>
          </Link>

          <Link
            href="/student/practice"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#1f2328] bg-[#1f2328] px-3.5 text-xs font-medium text-white shadow-2xs hover:bg-black transition-colors"
          >
            <Play className="size-3 fill-current text-white" />
            <span className="text-white">Start Practice</span>
          </Link>
        </div>
      </div>

      {/* ── 4 Minimal Stats Cards (Flat & Clean) ── */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#71767d]">
            Assigned Mocks
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#1f2328]">
            {counts.assigned ?? 0}
          </p>
        </div>

        <div className="rounded-xl border border-[#e5e7eb] bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#71767d]">
            In Progress
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#d97706]">
            {counts.inProgress ?? 0}
          </p>
        </div>

        <div className="rounded-xl border border-[#e5e7eb] bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#71767d]">
            Completed Mocks
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#059669]">
            {counts.completed ?? 0}
          </p>
        </div>

        <div className="rounded-xl border border-[#e5e7eb] bg-white p-3.5 shadow-2xs">
          <p className="text-[11px] font-medium uppercase tracking-[0.05em] text-[#71767d]">
            Overall Average Band
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#1f2328]">
            {formatBand(data?.averageBand)}
          </p>
        </div>
      </div>

      {/* ── Segmented Control Filter Tabs ── */}
      <div className="flex items-center gap-2 pt-1">
        <span className="text-xs font-medium text-[#6b7280]">View</span>
        <div className="inline-flex items-center rounded-full border border-[#e5e7eb] bg-[#f3f4f6] p-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all',
              activeTab === 'all'
                ? 'bg-white text-[#1f2328] font-semibold shadow-xs'
                : 'text-[#6b7280] hover:text-[#1f2328]',
            )}
          >
            {activeTab === 'all' && <span className="size-1.5 rounded-full bg-black" />}
            All Mocks ({mockRows.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('practice')}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all',
              activeTab === 'practice'
                ? 'bg-white text-[#1f2328] font-semibold shadow-xs'
                : 'text-[#6b7280] hover:text-[#1f2328]',
            )}
          >
            {activeTab === 'practice' && <span className="size-1.5 rounded-full bg-black" />}
            Recent Attempts ({historyRows.length})
          </button>
        </div>
      </div>

      {/* ── Assigned Mock Tests Table (Exact Google AI Studio Style Table) ── */}
      {activeTab === 'all' && (
        <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e5e7eb] bg-[#f8f9fa] text-[11px] font-medium text-[#71767d]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Test Name</th>
                <th className="px-4 py-2.5 font-medium">Skill Breakdown</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Overall Band</th>
                <th className="px-4 py-2.5 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f2]">
              {mockRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#6b7280]">
                    No mock tests assigned yet. Practice tests are available anytime.
                  </td>
                </tr>
              ) : (
                mockRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#f8f9fa] transition-colors">
                    {/* Test Title */}
                    <td className="px-4 py-3">
                      <Link
                        href={`/student/mocks/${row.id}`}
                        className="font-medium text-[#2563eb] hover:underline"
                      >
                        {row.mockTest.title}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-[#8c8c8c]">
                        ID: {row.id.slice(0, 10)}...
                      </p>
                    </td>

                    {/* Breakdown */}
                    <td className="px-4 py-3 text-[#383d45]">
                      R: {formatBand(row.readingBandScore)} · L: {formatBand(row.listeningBandScore)} · W: {formatBand(row.writingBandScore)}
                    </td>

                    {/* Status */}
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${mockBadge(row).tone}`}
                      >
                        {mockBadge(row).label}
                      </span>
                    </td>

                    {/* Score */}
                    <td className="px-4 py-3">
                      {row.overallBandScore != null ? (
                        <span className="font-semibold text-[#1f2328]">
                          Band {formatBand(row.overallBandScore)}
                        </span>
                      ) : (
                        <span className="text-[#8c8c8c]">—</span>
                      )}
                    </td>

                    {/* Action */}
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/student/mocks/${row.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563eb] hover:underline"
                      >
                        Open <ArrowRight className="size-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Recent Practice Attempts Table ── */}
      {activeTab === 'practice' && (
        <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e5e7eb] bg-[#f8f9fa] text-[11px] font-medium text-[#71767d]">
              <tr>
                <th className="px-4 py-2.5 font-medium">Paper Name</th>
                <th className="px-4 py-2.5 font-medium">Module</th>
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-4 py-2.5 font-medium">Band Score</th>
                <th className="px-4 py-2.5 font-medium text-right">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f2]">
              {historyRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#6b7280]">
                    No practice submissions yet.
                  </td>
                </tr>
              ) : (
                historyRows.map((row) => (
                  <tr key={row.attemptId} className="hover:bg-[#f8f9fa] transition-colors">
                    <td className="px-4 py-3 font-medium text-[#1f2328]">
                      {row.paperTitle}
                    </td>
                    <td className="px-4 py-3 text-[#565b61] capitalize">
                      {row.skill}
                    </td>
                    <td className="px-4 py-3 text-[#6b7280]">
                      {row.submittedAt ? new Date(row.submittedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#1f2328]">
                      {row.bandScore != null ? `Band ${formatBand(row.bandScore)}` : 'Under Review'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={row.skill === 'writing' ? '/student/results' : `/student/attempts/${row.attemptId}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#2563eb] hover:underline"
                      >
                        View <ArrowRight className="size-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Two Clean Analytics Charts ── */}
      <div className="grid gap-4 xl:grid-cols-2">
        {/* Skill Averages Bar Chart */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#1f2328]">Skill Averages</h2>
            <BarChart3 className="size-3.5 text-[#71767d]" />
          </div>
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
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#1f2328]">Band Progression</h2>
            <TrendingUp className="size-3.5 text-[#71767d]" />
          </div>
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
                Complete tests to view progression.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Bottom Callout (Exact Google AI Studio Dashed Box) ── */}
      <div className="rounded-xl border border-dashed border-[#d8dce0] bg-[#f8f9fa] p-6 text-center">
        <h3 className="text-xs font-semibold text-[#1f2328]">
          Ready to practice individual modules?
        </h3>
        <p className="mt-1 text-[11px] text-[#565b61] max-w-sm mx-auto">
          Take Cambridge reading passages, listening audio tests, or get AI evaluations for writing essays.
        </p>
        <div className="mt-3 flex items-center justify-center gap-2">
          <Link
            href="/student/practice"
            className="inline-flex h-8 items-center justify-center rounded-full border border-[#d8dce0] bg-white px-4 text-xs font-medium text-[#1f2328] shadow-2xs hover:bg-[#f3f4f6] transition-colors"
          >
            Practice Papers
          </Link>
          <Link
            href="/student/writing"
            className="inline-flex h-8 items-center justify-center rounded-full border border-[#1f2328] bg-[#1f2328] px-4 text-xs font-medium text-white shadow-2xs hover:bg-black transition-colors"
          >
            Writing AI
          </Link>
        </div>
      </div>
    </div>
  );
}
