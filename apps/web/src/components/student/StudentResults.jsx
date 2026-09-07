'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, FileText, Trophy } from 'lucide-react';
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
import DataTable from '@/components/ui/DataTable';
import { formatBand, mockBadge } from './student-utils';

function skillLabel(skill) {
  if (skill === 'listening') return 'Listening';
  if (skill === 'writing') return 'Writing';
  return 'Reading';
}

export default function StudentResults() {
  const [progress, setProgress] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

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

  const historyColumns = useMemo(
    () => [
      {
        key: 'paperTitle',
        header: 'Test Name',
        render: (row) => (
          <span className="font-semibold text-[#1f2328]">
            {row.paperTitle}
          </span>
        ),
      },
      {
        key: 'skill',
        header: 'Module',
        render: (row) => (
          <span className="text-[#565b61]">
            {skillLabel(row.skill)}
          </span>
        ),
      },
      {
        key: 'submittedAt',
        header: 'Submitted',
        render: (row) => (
          <span className="text-[#5f6368]">
            {row.submittedAt
              ? new Date(row.submittedAt).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : '—'}
          </span>
        ),
      },
      {
        key: 'bandScore',
        header: 'Band Score',
        render: (row) => (
          <span className="font-bold text-[#137333]">
            {row.bandScore != null ? `Band ${formatBand(row.bandScore)}` : 'Under Review'}
          </span>
        ),
      },
      {
        key: 'action',
        header: 'Action',
        align: 'right',
        render: (row) => (
          <Link
            href={
              row.skill === 'writing'
                ? '/student/results'
                : `/student/attempts/${row.id || row.attemptId}`
            }
            className="inline-flex items-center gap-1 rounded-full border border-[#dadce0] bg-white px-3 py-1 text-xs font-semibold text-[#1967d2] hover:bg-[#f8f9fa] transition-colors shadow-2xs"
          >
            Breakdown <ArrowRight className="size-3" />
          </Link>
        ),
      },
    ],
    [],
  );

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
        <DataTable
          columns={historyColumns}
          data={history}
          emptyMessage="Practice or mock submissions will show here."
          pagination={{ pageSize: 8, pageSizeOptions: [5, 8, 15, 25] }}
        />
      </div>
    </div>
  );
}
