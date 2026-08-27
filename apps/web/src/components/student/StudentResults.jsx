'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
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
      <div className="space-y-3">
        <Skeleton className="h-28" />
        <Skeleton className="h-56" />
        <Skeleton className="h-40" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Results & progress</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Mock bands, practice history, and skill trends. Writing stays pending until faculty review.
        </p>
      </section>
<section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Overall avg', progress?.averages?.overall],
          ['Reading avg', progress?.averages?.reading],
          ['Listening avg', progress?.averages?.listening],
          ['Writing avg', progress?.averages?.writing],
        ].map(([label, value]) => (
          <article
            key={label}
            className="rounded-xl border border-border bg-white p-5 shadow-sm"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {label}
            </p>
            <p className="mt-3 text-3xl font-semibold">{formatBand(value)}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold">Skill averages</h2>
          <div className="mt-4 h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={skillChart} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize={11} />
                <YAxis domain={[0, 9]} axisLine={false} tickLine={false} fontSize={10} />
                <Tooltip
                  formatter={(value, _name, item) =>
                    item?.payload?.hasData
                      ? [Number(value).toFixed(1), 'Average']
                      : ['—', 'Average']
                  }
                  cursor={{ fill: 'var(--secondary)' }}
                />
                <Bar dataKey="average" fill="var(--primary)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold">Band trend</h2>
          <div className="mt-4 h-52">
            {trendChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendChart} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} fontSize={10} />
                  <YAxis domain={[0, 9]} axisLine={false} tickLine={false} fontSize={10} />
                  <Tooltip formatter={(value) => [Number(value).toFixed(1), 'Band']} />
                  <Line
                    type="monotone"
                    dataKey="band"
                    stroke="var(--primary)"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="grid h-full place-items-center text-sm text-muted-foreground">
                No scored history yet.
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Mock results</h2>
        {scored.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-white px-6 py-12 text-center text-sm text-muted-foreground">
            No scored mocks yet. Complete a mock or wait for faculty writing review.
          </div>
        ) : (
          <ul className="space-y-3">
            {scored.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/student/mocks/${row.id}`}
                  className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold">{row.mockTest.title}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Writing review: {row.writingReviewStatus}
                        {row.submittedAt
                          ? ` · submitted ${new Date(row.submittedAt).toLocaleString()}`
                          : ''}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${mockBadge(row).tone}`}
                    >
                      {mockBadge(row).label}
                    </span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      ['Reading', row.readingBandScore],
                      ['Listening', row.listeningBandScore],
                      ['Writing', row.writingBandScore],
                      ['Overall', row.overallBandScore],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-lg border border-border px-3 py-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          {label}
                        </p>
                        <p className="mt-1 text-lg font-semibold">{formatBand(value)}</p>
                      </div>
                    ))}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Recent attempts</h2>
        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-white px-6 py-10 text-center text-sm text-muted-foreground">
            Practice or mock submissions will show here.
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
            <ul className="divide-y divide-border">
              {pagedHistory.map((row) => (
                <li
                  key={row.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{row.paperTitle}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {skillLabel(row.skill)}
                      {row.submittedAt
                        ? ` · ${new Date(row.submittedAt).toLocaleString()}`
                        : ''}
                      {row.rawScore != null && row.maxScore != null
                        ? ` · ${row.rawScore}/${row.maxScore}`
                        : ''}
                    </p>
                  </div>
                  <p className="text-lg font-semibold tabular-nums">
                    {formatBand(row.bandScore)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="flex items-center justify-between border-t border-border px-4 py-3">
              <p className="text-sm text-muted-foreground">
                {history.length} attempt{history.length === 1 ? '' : 's'}
              </p>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  Page {Math.min(historyPage, historyPageCount)} of {historyPageCount}
                </span>
                <Button
                  variant="secondary"
                  size="icon"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((page) => Math.max(1, page - 1))}
                >
                  <ChevronLeft />
                  <span className="sr-only">Previous page</span>
                </Button>
                <Button
                  variant="secondary"
                  size="icon"
                  disabled={historyPage >= historyPageCount}
                  onClick={() =>
                    setHistoryPage((page) => Math.min(historyPageCount, page + 1))
                  }
                >
                  <ChevronRight />
                  <span className="sr-only">Next page</span>
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
