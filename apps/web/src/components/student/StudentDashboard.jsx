'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  FileText,
  Headphones,
  Layers,
  PenLine,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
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
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'practice'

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
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <Skeleton className="h-28 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-28 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-28 rounded-xl bg-[#f0f1f2]" />
        </div>
        <Skeleton className="h-64 rounded-xl bg-[#f0f1f2]" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ── High-Level Enterprise Page Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e7eb] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
              Dashboard Overview
            </h1>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#d2e3fc] bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#1967d2]">
              <span className="size-1.5 rounded-full bg-[#1967d2] animate-pulse" />
              Target: Band 7.5+
            </span>
          </div>
          <p className="text-xs text-[#565b61] mt-0.5">
            Full analytics, scheduled Cambridge mock exams, and skill progress.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/student/results"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3.5 text-xs font-medium text-[#3c4043] shadow-2xs hover:bg-[#f8f9fa] hover:text-[#1f2328] transition-colors"
          >
            <FileText className="size-3.5 text-[#5f6368]" />
            <span>Score Sheet</span>
          </Link>

          <Link
            href="/student/practice"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#c2e7ff] bg-[#e8f0fe] px-4 text-xs font-semibold text-[#1967d2] shadow-2xs hover:bg-[#d3e3fd] transition-colors"
          >
            <Play className="size-3 fill-current text-[#1967d2]" />
            <span>Start Practice</span>
          </Link>
        </div>
      </div>

      {/* ── 4 Executive KPI Metric Cards (Refined Light Theme) ── */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Assigned Mocks */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5f6368]">
              Assigned Mocks
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#f1f3f4] text-[#3c4043]">
              <Layers className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#1f2328]">
            {counts.assigned ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#5f6368]">
            Full Cambridge exams assigned
          </p>
        </div>

        {/* Card 2: In Progress */}
        <div className="rounded-xl border border-[#feefc3] bg-[#fffdf7] p-4 shadow-2xs hover:border-[#fdd663] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#b06000]">
              In Progress
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#fef7e0] text-[#b06000]">
              <Clock className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#b06000]">
            {counts.inProgress ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#b06000]/80">
            Active exam windows
          </p>
        </div>

        {/* Card 3: Completed */}
        <div className="rounded-xl border border-[#ceead6] bg-[#f6fcf8] p-4 shadow-2xs hover:border-[#a8dab5] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#137333]">
              Completed Mocks
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#e6f4ea] text-[#137333]">
              <CheckCircle2 className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#137333]">
            {counts.completed ?? 0}
          </p>
          <p className="mt-1 text-[11px] text-[#137333]/80">
            Scored & faculty reviewed
          </p>
        </div>

        {/* Card 4: Overall Average Band */}
        <div className="rounded-xl border border-[#d2e3fc] bg-[#f8fbff] p-4 shadow-2xs hover:border-[#adc9f9] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#1967d2]">
              Composite Band
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#e8f0fe] text-[#1967d2]">
              <Trophy className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#1967d2]">
            {formatBand(data?.averageBand)}
          </p>
          <p className="mt-1 text-[11px] text-[#1967d2]/80">
            Official IELTS rating
          </p>
        </div>
      </div>

      {/* ── 3 Core Cambridge Practice Engines (Horizontal Launch Cards) ── */}
      <div className="grid gap-3 md:grid-cols-3">
        {/* Reading CBT Card */}
        <Link
          href="/student/practice"
          className="group flex flex-col justify-between rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] hover:shadow-xs transition-all"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328]">
                <BookOpenCheck className="size-3.5 text-[#137333]" />
                Reading CBT Engine
              </span>
              <span className="rounded-full border border-[#ceead6] bg-[#e6f4ea] px-2 py-0.5 text-[10px] font-semibold text-[#137333]">
                3 Passages
              </span>
            </div>
            <p className="mt-2 text-xs text-[#565b61] leading-relaxed">
              Split-screen Cambridge interface with True/False/Not Given, Heading Matching, and instant scoring.
            </p>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#f1f3f4] pt-2.5 text-xs font-semibold text-[#1967d2]">
            <span>Practice Reading</span>
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
          </div>
        </Link>

        {/* Listening CBT Card */}
        <Link
          href="/student/listening"
          className="group flex flex-col justify-between rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] hover:shadow-xs transition-all"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328]">
                <Headphones className="size-3.5 text-[#1967d2]" />
                Listening CBT Engine
              </span>
              <span className="rounded-full border border-[#d2e3fc] bg-[#e8f0fe] px-2 py-0.5 text-[10px] font-semibold text-[#1967d2]">
                4 Audio Parts
              </span>
            </div>
            <p className="mt-2 text-xs text-[#565b61] leading-relaxed">
              Multi-accent audio player with timed form filling, map labeling, and question palette.
            </p>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#f1f3f4] pt-2.5 text-xs font-semibold text-[#1967d2]">
            <span>Practice Listening</span>
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
          </div>
        </Link>

        {/* Writing AI Card */}
        <Link
          href="/student/writing"
          className="group flex flex-col justify-between rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] hover:shadow-xs transition-all"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1f2328]">
                <Sparkles className="size-3.5 text-[#7e22ce]" />
                Writing AI Evaluator
              </span>
              <span className="rounded-full border border-[#e9d5ff] bg-[#f3e8ff] px-2 py-0.5 text-[10px] font-semibold text-[#7e22ce]">
                Task 1 + Task 2
              </span>
            </div>
            <p className="mt-2 text-xs text-[#565b61] leading-relaxed">
              Real-time word counts with 4-criterion AI rubric (Grammar, Lexical, Coherence, Task Response).
            </p>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-[#f1f3f4] pt-2.5 text-xs font-semibold text-[#7e22ce]">
            <span>Practice Writing</span>
            <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-1" />
          </div>
        </Link>
      </div>

      {/* ── Dual Visual Analytics (Skill Averages + Trend Curve) ── */}
      <div className="grid gap-4 xl:grid-cols-2">
        {/* Skill Averages Bar Chart */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-[#1f2328]">Skill Band Averages</h2>
              <p className="text-[11px] text-[#5f6368]">Compared against standard Band 7.5 target.</p>
            </div>
            <BarChart3 className="size-3.5 text-[#5f6368]" />
          </div>
          <div className="mt-3 h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={skillChart} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f1f2" />
                <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize={11} tick={{ fill: '#5f6368' }} />
                <YAxis domain={[0, 9]} axisLine={false} tickLine={false} fontSize={10} tick={{ fill: '#5f6368' }} />
                <Tooltip
                  formatter={(value, _name, item) =>
                    item?.payload?.hasData
                      ? [Number(value).toFixed(1), 'Average Band']
                      : ['—', 'Average Band']
                  }
                  cursor={{ fill: '#f8f9fa' }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #dadce0',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                    color: '#1f2328',
                    fontSize: '12px',
                    fontWeight: 600,
                  }}
                />
                <ReferenceLine y={7.5} stroke="#1967d2" strokeDasharray="3 3" />
                <Bar dataKey="average" fill="#1967d2" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Band Progression Trend */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-[#1f2328]">Band Progression Timeline</h2>
              <p className="text-[11px] text-[#5f6368]">Historical performance over completed attempts.</p>
            </div>
            <TrendingUp className="size-3.5 text-[#5f6368]" />
          </div>
          <div className="mt-3 h-48">
            {trendChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendChart} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f1f2" />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} fontSize={10} tick={{ fill: '#5f6368' }} />
                  <YAxis domain={[0, 9]} axisLine={false} tickLine={false} fontSize={10} tick={{ fill: '#5f6368' }} />
                  <Tooltip
                    formatter={(value) => [Number(value).toFixed(1), 'Band Score']}
                    cursor={{ stroke: '#dadce0' }}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #dadce0',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                      color: '#1f2328',
                      fontSize: '12px',
                      fontWeight: 600,
                    }}
                  />
                  <ReferenceLine y={7.5} stroke="#1967d2" strokeDasharray="3 3" />
                  <Line
                    type="monotone"
                    dataKey="band"
                    stroke="#1967d2"
                    strokeWidth={2.2}
                    dot={{ r: 3, fill: '#1967d2', strokeWidth: 0 }}
                    activeDot={{ r: 4.5, fill: '#1967d2', stroke: '#fff', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-xs text-[#5f6368]">
                Complete practice or mock tests to view progression.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Segmented Control Filter Tabs ── */}
      <div className="flex items-center gap-2 pt-1">
        <span className="text-xs font-semibold text-[#5f6368]">View Mode</span>
        <div className="inline-flex items-center rounded-full border border-[#dadce0] bg-[#f1f3f4] p-0.5 shadow-2xs">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all',
              activeTab === 'all'
                ? 'bg-white text-[#1967d2] font-semibold shadow-2xs'
                : 'text-[#5f6368] hover:text-[#1f2328]',
            )}
          >
            {activeTab === 'all' && <span className="size-1.5 rounded-full bg-[#1967d2]" />}
            Assigned Mocks ({mockRows.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('practice')}
            className={cn(
              'flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all',
              activeTab === 'practice'
                ? 'bg-white text-[#1967d2] font-semibold shadow-2xs'
                : 'text-[#5f6368] hover:text-[#1f2328]',
            )}
          >
            {activeTab === 'practice' && <span className="size-1.5 rounded-full bg-[#1967d2]" />}
            Recent Activity ({historyRows.length})
          </button>
        </div>
      </div>

      {/* ── Table 1: Assigned Mock Tests Table ── */}
      {activeTab === 'all' && (
        <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e5e7eb] bg-[#f8f9fa] text-[11px] font-semibold text-[#5f6368]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Test Name</th>
                <th className="px-4 py-2.5 font-semibold">Skill Breakdown</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold">Overall Band</th>
                <th className="px-4 py-2.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f3f4]">
              {mockRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#5f6368]">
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
                        className="font-semibold text-[#1967d2] hover:underline"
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
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${mockBadge(row).tone}`}
                      >
                        {mockBadge(row).label}
                      </span>
                    </td>

                    {/* Score */}
                    <td className="px-4 py-3">
                      {row.overallBandScore != null ? (
                        <span className="font-bold text-[#137333]">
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
                        className="inline-flex items-center gap-1 rounded-full border border-[#c2e7ff] bg-[#e8f0fe] px-3 py-1 text-xs font-semibold text-[#1967d2] hover:bg-[#d3e3fd] transition-colors shadow-2xs"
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

      {/* ── Table 2: Recent Practice Activity Table ── */}
      {activeTab === 'practice' && (
        <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-2xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e5e7eb] bg-[#f8f9fa] text-[11px] font-semibold text-[#5f6368]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Paper Name</th>
                <th className="px-4 py-2.5 font-semibold">Module</th>
                <th className="px-4 py-2.5 font-semibold">Date</th>
                <th className="px-4 py-2.5 font-semibold">Band Score</th>
                <th className="px-4 py-2.5 font-semibold text-right">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f3f4]">
              {historyRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#5f6368]">
                    No practice submissions yet.
                  </td>
                </tr>
              ) : (
                historyRows.map((row) => (
                  <tr key={row.id || row.attemptId} className="hover:bg-[#f8f9fa] transition-colors">
                    <td className="px-4 py-3 font-semibold text-[#1f2328]">
                      {row.paperTitle}
                    </td>
                    <td className="px-4 py-3 text-[#565b61] capitalize">
                      {row.skill}
                    </td>
                    <td className="px-4 py-3 text-[#5f6368]">
                      {row.submittedAt ? new Date(row.submittedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                    </td>
                    <td className="px-4 py-3 font-bold text-[#137333]">
                      {row.bandScore != null ? `Band ${formatBand(row.bandScore)}` : 'Under Review'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={row.skill === 'writing' ? '/student/results' : `/student/attempts/${row.id || row.attemptId}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#dadce0] bg-white px-3 py-1 text-xs font-semibold text-[#1967d2] hover:bg-[#f8f9fa] transition-colors shadow-2xs"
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

      {/* ── Bottom Callout Box (Google AI Studio Refined Style) ── */}
      <div className="rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-6 text-center">
        <h3 className="text-xs font-semibold text-[#1f2328]">
          Ready to practice individual modules?
        </h3>
        <p className="mt-1 text-[11px] text-[#565b61] max-w-sm mx-auto">
          Take Cambridge reading passages, listening audio tests, or get AI evaluations for writing essays.
        </p>
        <div className="mt-3 flex items-center justify-center gap-2">
          <Link
            href="/student/practice"
            className="inline-flex h-8 items-center justify-center rounded-full border border-[#dadce0] bg-white px-4 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f3f4f6] transition-colors"
          >
            Practice Papers
          </Link>
          <Link
            href="/student/writing"
            className="inline-flex h-8 items-center justify-center rounded-full border border-[#e9d5ff] bg-[#f3e8ff] px-4 text-xs font-semibold text-[#7e22ce] shadow-2xs hover:bg-[#ebd5ff] transition-colors"
          >
            Writing AI
          </Link>
        </div>
      </div>
    </div>
  );
}
