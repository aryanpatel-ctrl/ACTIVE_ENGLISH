'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  BookOpenCheck,
  ClipboardCheck,
  FileCheck2,
  FileText,
  GraduationCap,
  Headphones,
  Library,
  PenLine,
  Plus,
  ShieldCheck,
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
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

const metricConfig = [
  { key: 'active', label: 'Active Users', icon: UserRoundCheck, color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200' },
  { key: 'students', label: 'Enrolled Students', icon: GraduationCap, color: 'text-blue-600', bg: 'bg-blue-50 border-blue-200' },
  { key: 'faculty', label: 'Faculty Reviewers', icon: UsersRound, color: 'text-purple-600', bg: 'bg-purple-50 border-purple-200' },
  { key: 'published', label: 'Published Papers', icon: BookOpenCheck, scope: 'papers', color: 'text-[#C86D3B]', bg: 'bg-[#F4E8E1] border-[#C86D3B]/30' },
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
  const coverageData = [
    ['reading', 'Reading'],
    ['listening', 'Listening'],
    ['writing', 'Writing'],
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
      toast.error(err instanceof Error ? err.message : 'Could not load overview');
    });
  }, []);

  return (
    <div className="space-y-6">
      {/* ── Top Header Banner ── */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C86D3B]/30 bg-[#F4E8E1] px-2.5 py-0.5 text-[10.5px] font-bold text-[#C86D3B] mb-2">
            <span>◆</span>
            <span>Institute Operations Control</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            Admin Overview
          </h1>
          <p className="mt-1 text-xs text-[#71767d] max-w-2xl">
            Real-time monitoring of enrolled students, validated CBT content, test batches, and faculty reviews.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/users?tab=students&action=import"
            className="inline-flex items-center gap-2 rounded-xl border border-[#d8dce0] bg-white px-3.5 py-2 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
          >
            <Upload className="size-3.5 text-[#565b61]" />
            <span>Import Students</span>
          </Link>
          <Link
            href="/admin/mocks/new"
            className="inline-flex items-center gap-2 rounded-xl bg-[#1f2328] px-4 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
          >
            <Plus className="size-3.5" />
            <span>Create Mock Draft</span>
          </Link>
        </div>
      </div>

      {/* ── 4 KPI Metric Cards ── */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Admin metrics">
        {metricConfig.map(({ key, label, icon: Icon, scope, color, bg }) => {
          const value = scope === 'papers' ? data?.papers?.[key] : data?.users?.[key];
          return (
            <div
              key={key}
              className="rounded-2xl border border-[#e5e7eb] bg-white p-5 shadow-2xs hover:shadow-xs transition-shadow flex items-start justify-between"
            >
              <div>
                <p className="text-xs font-medium text-[#71767d]">{label}</p>
                {data ? (
                  <p className="mt-2 text-2xl font-bold tracking-tight text-[#1f2328]">{value ?? 0}</p>
                ) : (
                  <Skeleton className="mt-2 h-8 w-20 bg-[#e5e7eb]" />
                )}
              </div>
              <span className={`grid size-10 place-items-center rounded-xl border ${bg} ${color}`}>
                <Icon className="size-5" />
              </span>
            </div>
          );
        })}
      </section>

      {/* ── 2 Main Grid Sections: Content Readiness & Mock Readiness ── */}
      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        {/* Content Readiness Card */}
        <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-[#f0f1f2]">
              <div>
                <h2 className="text-sm font-bold text-[#1f2328]">Content Library Readiness</h2>
                <p className="mt-0.5 text-xs text-[#71767d]">
                  Published paper coverage required for a complete Cambridge IELTS mock.
                </p>
              </div>
              <Link
                href="/admin/papers"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0969da] hover:underline"
              >
                <span>Paper Library</span>
                <ArrowRight className="size-3" />
              </Link>
            </div>

            <div className="mt-4 space-y-3">
              {[
                ['reading', 'Academic Reading', BookOpen],
                ['listening', 'Listening Audio', Headphones],
                ['writing', 'Writing Tasks 1 & 2', PenLine],
              ].map(([key, label, Icon]) => {
                const count =
                  (data?.papers?.bySkill?.[key]?.published ?? 0) +
                  (key === 'writing'
                    ? (data?.papers?.bySkill?.writing_task1?.published ?? 0) +
                      (data?.papers?.bySkill?.writing_task2?.published ?? 0)
                    : 0);
                const isReady = count > 0;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between rounded-xl border border-[#f0f1f2] bg-[#f8f9fa]/60 px-4 py-3 hover:bg-[#f8f9fa] transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 place-items-center rounded-lg border border-[#e5e7eb] bg-white text-[#1f2328]">
                        <Icon className="size-4" />
                      </span>
                      <div>
                        <p className="text-xs font-bold text-[#1f2328]">{label}</p>
                        <p className="text-[11px] text-[#71767d]">
                          {count ? `${count} published paper${count === 1 ? '' : 's'} available` : 'Content pending'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                        isReady
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {isReady ? '✓ Ready' : 'Pending'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-[#e5e7eb] bg-[#FAF7F2] p-4 text-xs text-[#2C2B29]">
            <p className="font-semibold flex items-center gap-1.5 text-[#C86D3B]">
              <span>◆</span>
              <span>Mock Test Assembly Rule</span>
            </p>
            <p className="mt-1 text-[11.5px] text-[#6E6A63] leading-relaxed">
              Every full mock test requires 1 Reading Paper (3 passages), 1 Listening Paper (4 parts), and 1 Writing Paper (Task 1 & Task 2) to activate for students.
            </p>
          </div>
        </div>

        {/* Mock Operations Readiness */}
        <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-[#f0f1f2]">
              <div>
                <h2 className="text-sm font-bold text-[#1f2328]">Mock Test Operations</h2>
                <p className="mt-0.5 text-xs text-[#71767d]">
                  Active scheduling and exam batches.
                </p>
              </div>
              <FileCheck2 className="size-4 text-[#71767d]" />
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              {[
                ['draft', 'Drafts', 'bg-[#f8f9fa] border-[#e5e7eb]'],
                ['scheduled', 'Scheduled', 'bg-blue-50/50 border-blue-200'],
                ['live', 'Active Live', 'bg-emerald-50/50 border-emerald-200'],
                ['completed', 'Completed', 'bg-purple-50/50 border-purple-200'],
              ].map(([key, label, style]) => (
                <div key={key} className={`rounded-xl border p-3.5 ${style}`}>
                  <p className="text-xl font-bold text-[#1f2328]">{data?.mocks?.[key] ?? 0}</p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#71767d]">{label}</p>
                </div>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] p-3.5">
                <p className="text-xl font-bold text-[#1f2328]">{data?.analytics?.completionRate ?? 0}%</p>
                <p className="mt-0.5 text-[11px] font-medium text-[#71767d]">Batch Completion</p>
              </div>
              <div className="rounded-xl border border-[#e5e7eb] bg-[#f8f9fa] p-3.5">
                <p className="text-xl font-bold text-[#C86D3B]">{data?.analytics?.pendingWritingReviews ?? 0}</p>
                <p className="mt-0.5 text-[11px] font-medium text-[#71767d]">Pending Writing Reviews</p>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#f0f1f2] flex items-center justify-between">
            <span className="text-xs text-[#71767d]">Automated Proctored Timer</span>
            <span className="text-xs font-semibold text-emerald-700">Strict Sync Enabled</span>
          </div>
        </div>
      </div>

      {/* ── Mock Analytics Table Card ── */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs">
        <div className="flex items-center justify-between pb-4 border-b border-[#f0f1f2]">
          <div>
            <h2 className="text-sm font-bold text-[#1f2328]">Recent Mock Exam Batches</h2>
            <p className="mt-0.5 text-xs text-[#71767d]">
              Candidate completion rates and skill average bands for active and completed exams.
            </p>
          </div>
          <Link
            href="/admin/mocks"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0969da] hover:underline"
          >
            <span>All Mocks</span>
            <ArrowRight className="size-3" />
          </Link>
        </div>

        <div className="divide-y divide-[#f0f1f2]">
          {!data ? (
            <div className="space-y-3 py-4">
              {[1, 2, 3].map((item) => (
                <Skeleton key={item} className="h-14 rounded-xl bg-[#e5e7eb]" />
              ))}
            </div>
          ) : data.analytics?.recentMocks?.length ? (
            data.analytics.recentMocks.map((mock) => (
              <div
                key={mock.id}
                className="grid gap-3 py-3.5 sm:grid-cols-[1.4fr_auto_auto] sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-xs font-bold text-[#1f2328]">{mock.title}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        mock.status === 'live' || mock.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {mock.status}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[#71767d]">
                    {mock.completed}/{mock.assigned} completed · {mock.completionRate}% ·{' '}
                    {mock.pendingWritingReviews} reviews pending
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-md bg-[#f8f9fa] border border-[#e5e7eb] px-2 py-0.5 text-[11px] font-medium text-[#1f2328]">
                    R {formatBand(mock.averageReading)}
                  </span>
                  <span className="rounded-md bg-[#f8f9fa] border border-[#e5e7eb] px-2 py-0.5 text-[11px] font-medium text-[#1f2328]">
                    L {formatBand(mock.averageListening)}
                  </span>
                  <span className="rounded-md bg-[#f8f9fa] border border-[#e5e7eb] px-2 py-0.5 text-[11px] font-medium text-[#1f2328]">
                    W {formatBand(mock.averageWriting)}
                  </span>
                  <span className="rounded-md bg-[#1f2328] text-white px-2 py-0.5 text-[11px] font-bold">
                    Band {formatBand(mock.averageOverall)}
                  </span>
                </div>

                <Link
                  href={`/admin/mocks/${mock.id}/results`}
                  className="inline-flex items-center justify-center rounded-lg border border-[#d8dce0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1f2328] hover:bg-[#f8f9fa] transition-colors"
                >
                  Analytics
                </Link>
              </div>
            ))
          ) : (
            <p className="py-6 text-center text-xs text-[#71767d]">
              No scheduled or live mocks yet. Create a mock draft to view analytics.
            </p>
          )}
        </div>
      </div>

      {/* ── Recent Admin Activity Audit Card ── */}
      <div className="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-2xs">
        <div className="flex items-center justify-between pb-4 border-b border-[#f0f1f2]">
          <div>
            <h2 className="text-sm font-bold text-[#1f2328]">Recent Administrative Activity</h2>
            <p className="mt-0.5 text-xs text-[#71767d]">
              Security and content modification audit trail.
            </p>
          </div>
          <ShieldCheck className="size-4 text-[#71767d]" />
        </div>

        <div className="divide-y divide-[#f0f1f2]">
          {!data ? (
            <div className="space-y-2 py-3">
              {[1, 2, 3].map((item) => (
                <Skeleton key={item} className="h-10 rounded-lg bg-[#e5e7eb]" />
              ))}
            </div>
          ) : data.recentActivity?.length ? (
            data.recentActivity.map((event) => (
              <div key={event.id} className="grid gap-1 py-2.5 sm:grid-cols-[1fr_auto] sm:items-center text-xs">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#1f2328]">{event.action.replaceAll('.', ' ')}</p>
                  <p className="truncate text-[11px] text-[#71767d]">
                    {event.actor?.fullName ?? 'System'} · {event.target ?? 'multiple records'}
                  </p>
                </div>
                <time className="text-[11px] text-[#71767d]">{formatTime(event.createdAt)}</time>
              </div>
            ))
          ) : (
            <p className="py-4 text-xs text-[#71767d]">No administrative activity recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
