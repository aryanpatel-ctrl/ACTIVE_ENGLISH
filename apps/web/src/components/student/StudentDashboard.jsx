'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import StudentCalendar from './StudentCalendar';
import {
  ArrowRight,
  BookOpenCheck,
  ClipboardList,
  Headphones,
  PenLine,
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
import { getStudentOverview } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { formatBand, mockBadge } from './student-utils';

export default function StudentDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const overview = await getStudentOverview();
        if (!cancelled) setData(overview);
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

  const skillChart = useMemo(
    () =>
      (data?.charts?.skillAverages ?? []).map((row) => ({
        name: row.name,
        average: row.average ?? 0,
        hasData: row.average != null,
      })),
    [data],
  );

  const trendChart = data?.charts?.overallTrend ?? [];

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  const counts = data?.counts ?? {};
  const completion = data?.skillCompletion ?? {};

  const skillProgress = [
    { key: 'listening', label: 'Listening tests' },
    { key: 'reading', label: 'Reading tests' },
    { key: 'writing', label: 'Writing tests' },
  ].map((item) => {
    const done = completion[item.key]?.completed ?? 0;
    const total = completion[item.key]?.total ?? 0;
    return {
      ...item,
      done,
      total,
      percent: total > 0 ? Math.round((done / total) * 100) : 0,
    };
  });
  const overallDone = skillProgress.reduce((sum, item) => sum + item.done, 0);
  const overallTotal = skillProgress.reduce((sum, item) => sum + item.total, 0);
  const progressBar = [
    ...skillProgress,
    {
      key: 'overall',
      label: 'Overall tests',
      done: overallDone,
      total: overallTotal,
      percent: overallTotal > 0 ? Math.round((overallDone / overallTotal) * 100) : 0,
    },
  ];

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Dashboard</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Your progress across mocks and practice — skill averages, trends, and next steps.
        </p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Assigned mocks', value: counts.assigned ?? 0 },
          { label: 'In progress', value: counts.inProgress ?? 0 },
          { label: 'Completed', value: counts.completed ?? 0 },
          { label: 'Average overall', value: formatBand(data?.averageBand) },
        ].map((card) => (
          <article
            key={card.label}
            className="rounded-xl border border-border bg-white p-5 shadow-sm"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {card.label}
            </p>
            <p className="mt-3 text-3xl font-semibold tracking-tight">{card.value}</p>
          </article>
        ))}
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
        <div className="flex flex-col divide-y divide-border lg:flex-row lg:divide-x lg:divide-y-0">
          {progressBar.map((item) => (
            <div key={item.key} className="min-w-0 flex-1 px-6 py-5 sm:px-8 sm:py-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <p className="text-[32px] font-bold leading-none tracking-tight text-slate-800">
                  {item.done}
                  <span className="text-[20px] font-semibold text-slate-400">/{item.total}</span>
                </p>
                <span className="rounded-full bg-[#fde8ea] px-2.5 py-0.5 text-xs font-semibold text-[#e91d24]">
                  {item.percent}%
                </span>
              </div>
              <div className="mt-4 border-t border-border" />
              <p className="mt-3 text-sm text-muted-foreground">{item.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold">Skill averages</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            From mock scores, falling back to practice bands when needed.
          </p>
          <div className="mt-4 h-56">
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
          <p className="mt-1 text-sm text-muted-foreground">
            Recent overall mock bands (or practice bands if mocks are sparse).
          </p>
          <div className="mt-4 h-56">
            {trendChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendChart} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} fontSize={10} />
                  <YAxis domain={[0, 9]} axisLine={false} tickLine={false} fontSize={10} />
                  <Tooltip
                    formatter={(value) => [Number(value).toFixed(1), 'Band']}
                    cursor={{ stroke: 'var(--border)' }}
                  />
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
                Complete a mock or practice paper to see your trend.
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Your mocks</h2>
            <Button asChild variant="ghost" size="sm">
              <Link href="/student/mocks">
                View all <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>

          {(data?.upcoming ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No mocks assigned yet. Practice papers are available anytime.
            </p>
          ) : (
            <ul className="space-y-3">
              {data.upcoming.map((row) => (
                <li key={row.id}>
                  <Link
                    href={`/student/mocks/${row.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3 transition-colors hover:bg-secondary/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">{row.mockTest.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Overall {formatBand(row.overallBandScore)} · R{' '}
                        {formatBand(row.readingBandScore)} · L{' '}
                        {formatBand(row.listeningBandScore)} · W{' '}
                        {formatBand(row.writingBandScore)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${mockBadge(row).tone}`}
                    >
                      {mockBadge(row).label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-white p-5 shadow-sm">
            <StudentCalendar />
          </div>
          <Link
            href="/student/practice"
            className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
          >
            <BookOpenCheck className="size-5 text-[var(--theme-red,#e91d24)]" />
            <h3 className="mt-3 text-base font-semibold">Practice Reading</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Open published Cambridge-format papers in the CBT UI.
            </p>
          </Link>
          <Link
            href="/student/listening"
            className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
          >
            <Headphones className="size-5 text-[var(--theme-red,#e91d24)]" />
            <h3 className="mt-3 text-base font-semibold">Practice Listening</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Four-part audio papers with notes, matching, and multiple choice.
            </p>
          </Link>
          <Link
            href="/student/writing"
            className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
          >
            <PenLine className="size-5 text-[var(--theme-red,#e91d24)]" />
            <h3 className="mt-3 text-base font-semibold">Practice Writing</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              One paper, Part 1 + Part 2, with faculty scoring after submit.
            </p>
          </Link>
          <Link
            href="/student/results"
            className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
          >
            <Trophy className="size-5 text-[var(--theme-red,#e91d24)]" />
            <h3 className="mt-3 text-base font-semibold">Full progress</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Mock scores plus recent attempt history.
            </p>
          </Link>
          <Link
            href="/student/mocks"
            className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
          >
            <ClipboardList className="size-5 text-[var(--theme-red,#e91d24)]" />
            <h3 className="mt-3 text-base font-semibold">Assigned mocks</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              See schedule, papers, and progress for each mock.
            </p>
          </Link>
        </div>
      </section>
    </div>
  );
}
