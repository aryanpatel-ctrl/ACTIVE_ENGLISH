'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpenCheck,
  FileCheck2,
  GraduationCap,
  Library,
  Plus,
  Upload,
  UserRoundCheck,
  UsersRound,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getAdminOverview } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

const metricConfig = [
  { key: 'active', label: 'Active users', icon: UserRoundCheck },
  { key: 'students', label: 'Students', icon: GraduationCap },
  { key: 'faculty', label: 'Faculty', icon: UsersRound },
  { key: 'published', label: 'Published papers', icon: BookOpenCheck, scope: 'papers' },
];

function formatTime(value) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

export default function AdminOverview() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const coverageData = [
    ['reading', 'R'],
    ['listening', 'L'],
    ['writing', 'W'],
  ].map(([key, name]) => ({
    name,
    published:
      (data?.papers?.bySkill?.[key]?.published ?? 0) +
      (key === 'writing'
        ? (data?.papers?.bySkill?.writing_task1?.published ?? 0) +
          (data?.papers?.bySkill?.writing_task2?.published ?? 0)
        : 0),
  }));

  function formatBand(value) {
    if (value == null || Number.isNaN(Number(value))) return '—';
    return Number(value).toFixed(1);
  }

  useEffect(() => {
    getAdminOverview().then(setData).catch((err) => {
      setError(err instanceof Error ? err.message : 'Could not load overview');
    });
  }, []);

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Institute operations
          </p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">Overview</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Monitor account readiness, validated content, and the latest administrative changes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link href="/admin/users?tab=students&action=import">
              <Upload /> Import students
            </Link>
          </Button>
          <Button asChild>
            <Link href="/admin/mocks/new">
              <Plus /> Create mock draft
            </Link>
          </Button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Admin metrics">
        {metricConfig.map(({ key, label, icon: Icon, scope }) => {
          const value = scope === 'papers' ? data?.papers?.[key] : data?.users?.[key];
          return (
            <Card key={key} className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">{label}</p>
                  {data ? (
                    <p className="mt-3 text-3xl font-semibold tracking-[-0.05em]">{value ?? 0}</p>
                  ) : (
                    <Skeleton className="mt-3 h-9 w-20" />
                  )}
                </div>
                <span className="grid size-9 place-items-center rounded-lg bg-secondary text-muted-foreground">
                  <Icon className="size-4" />
                </span>
              </div>
            </Card>
          );
        })}
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader>
            <div>
              <h2 className="font-semibold">Content readiness</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Published paper coverage required for a complete IELTS mock.
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/papers">
                Paper library <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {data ? (
              <div className="h-36" aria-label="Published papers by skill">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={coverageData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                    <XAxis dataKey="name" axisLine={false} tickLine={false} fontSize={11} />
                    <YAxis allowDecimals={false} axisLine={false} tickLine={false} fontSize={10} />
                    <Tooltip cursor={{ fill: 'var(--secondary)' }} />
                    <Bar dataKey="published" name="Published papers" fill="var(--primary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <Skeleton className="h-36" />
            )}
            {[
              ['reading', 'Reading'],
              ['listening', 'Listening'],
              ['writing', 'Writing'],
            ].map(([key, label]) => {
              const count =
                (data?.papers?.bySkill?.[key]?.published ?? 0) +
                (key === 'writing'
                  ? (data?.papers?.bySkill?.writing_task1?.published ?? 0) +
                    (data?.papers?.bySkill?.writing_task2?.published ?? 0)
                  : 0);
              return (
                <div key={key} className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-8 place-items-center rounded-md bg-secondary">
                      <Library className="size-4 text-muted-foreground" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{label}</p>
                      <p className="text-xs text-muted-foreground">
                        {count ? `${count} published paper${count === 1 ? '' : 's'}` : 'Content unavailable'}
                      </p>
                    </div>
                  </div>
                  <Badge variant={count ? 'success' : 'warning'}>
                    {count ? 'Ready' : 'Blocked'}
                  </Badge>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <h2 className="font-semibold">Mock readiness</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Draft safely now; launch unlocks when all engines are ready.
              </p>
            </div>
            <FileCheck2 className="size-5 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3">
              {[
                ['draft', 'Draft'],
                ['scheduled', 'Scheduled'],
                ['live', 'Live'],
                ['completed', 'Completed'],
              ].map(([key, label]) => (
                <div key={key} className="rounded-lg bg-secondary p-4">
                  <p className="text-2xl font-semibold">{data?.mocks?.[key] ?? 0}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-border p-4">
                <p className="text-2xl font-semibold">
                  {data?.analytics?.completionRate ?? 0}%
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Assignment completion</p>
              </div>
              <div className="rounded-lg border border-border p-4">
                <p className="text-2xl font-semibold">
                  {data?.analytics?.pendingWritingReviews ?? 0}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Pending writing reviews</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div>
            <h2 className="font-semibold">Mock analytics</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Completion and skill averages for recent scheduled, live, and completed mocks.
            </p>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link href="/admin/mocks">
              All mocks <ArrowRight />
            </Link>
          </Button>
        </CardHeader>
        <div className="divide-y divide-border">
          {!data ? (
            <div className="space-y-3 p-5">
              {[1, 2, 3].map((item) => (
                <Skeleton key={item} className="h-14" />
              ))}
            </div>
          ) : data.analytics?.recentMocks?.length ? (
            data.analytics.recentMocks.map((mock) => (
              <div
                key={mock.id}
                className="grid gap-3 px-5 py-4 lg:grid-cols-[1.4fr_auto_auto] lg:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold">{mock.title}</p>
                    <Badge variant={mock.status === 'live' || mock.status === 'completed' ? 'success' : 'warning'}>
                      {mock.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {mock.completed}/{mock.assigned} completed · {mock.completionRate}% ·{' '}
                    {mock.pendingWritingReviews} writing pending
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>R {formatBand(mock.averageReading)}</span>
                  <span>L {formatBand(mock.averageListening)}</span>
                  <span>W {formatBand(mock.averageWriting)}</span>
                  <span className="font-semibold text-foreground">
                    Overall {formatBand(mock.averageOverall)}
                  </span>
                </div>
                <Button asChild size="sm" variant="secondary">
                  <Link href={`/admin/mocks/${mock.id}/results`}>Analytics</Link>
                </Button>
              </div>
            ))
          ) : (
            <p className="p-5 text-sm text-muted-foreground">
              No scheduled or live mocks yet. Launch a mock to see analytics.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <h2 className="font-semibold">Recent administrative activity</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              The latest protected changes across users, papers, and mocks.
            </p>
          </div>
        </CardHeader>
        <div className="divide-y divide-border">
          {!data ? (
            <div className="space-y-3 p-5">
              {[1, 2, 3].map((item) => <Skeleton key={item} className="h-10" />)}
            </div>
          ) : data.recentActivity?.length ? (
            data.recentActivity.map((event) => (
              <div key={event.id} className="grid gap-1 px-5 py-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{event.action.replaceAll('.', ' ')}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {event.actor?.fullName ?? 'System'} · {event.target ?? 'multiple records'}
                  </p>
                </div>
                <time className="text-xs text-muted-foreground">{formatTime(event.createdAt)}</time>
              </div>
            ))
          ) : (
            <p className="p-5 text-sm text-muted-foreground">No administrative activity yet.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
