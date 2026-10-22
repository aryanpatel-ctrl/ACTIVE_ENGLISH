'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  FileText,
  Headphones,
  Inbox,
  PenLine,
  Search,
  Trophy,
} from 'lucide-react';
import { getFacultySkillResults } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';

function formatBand(value) {
  if (value == null || Number.isNaN(Number(value))) return '—';
  return Number(value).toFixed(1);
}

export default function FacultySkillResults() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    getFacultySkillResults()
      .then((result) => {
        if (!cancelled) setItems(result.items ?? []);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Could not load results');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter((row) => {
      const name = row.student?.fullName?.toLowerCase() || '';
      const email = row.student?.email?.toLowerCase() || '';
      const title = row.mockTest?.title?.toLowerCase() || '';
      return name.includes(q) || email.includes(q) || title.includes(q);
    });
  }, [items, searchQuery]);

  // Aggregate stats
  const stats = useMemo(() => {
    if (!items.length) {
      return { total: 0, avgReading: '—', avgListening: '—', avgWriting: '—', avgOverall: '—' };
    }
    const rScores = items.map((i) => i.readingBandScore).filter((v) => v != null);
    const lScores = items.map((i) => i.listeningBandScore).filter((v) => v != null);
    const wScores = items.map((i) => i.writingBandScore).filter((v) => v != null);
    const oScores = items.map((i) => i.overallBandScore).filter((v) => v != null);

    const mean = (arr) => (arr.length ? (arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1) : '—');

    return {
      total: items.length,
      avgReading: mean(rScores),
      avgListening: mean(lScores),
      avgWriting: mean(wScores),
      avgOverall: mean(oScores),
    };
  }, [items]);

  return (
    <div className="space-y-6">
      {/* ── High-Level Enterprise Page Header ── */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e7eb] pb-5">
        <div>
          <h1 className="text-xl font-semibold text-[#1f2328] tracking-tight">
            Student Band Progression & Results
          </h1>
          <p className="text-xs text-[#565b61] mt-0.5">
            Auto-graded Cambridge Reading and Listening modules combined with examiner-assessed Writing bands.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/faculty/reviews"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#dadce0] bg-white px-3.5 text-xs font-medium text-[#3c4043] shadow-2xs hover:bg-[#f8f9fa] hover:text-[#1f2328] transition-colors"
          >
            <PenLine className="size-3.5 text-[#5f6368]" />
            <span>Review Queue</span>
          </Link>
        </div>
      </div>

      {/* ── 4 Executive KPI Cards ── */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Card 1: Total Sittings */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs hover:border-[#b7babd] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#5f6368]">
              Completed Sittings
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#f1f3f4] text-[#3c4043]">
              <FileText className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#1f2328]">
            {stats.total}
          </p>
          <p className="mt-1 text-[11px] text-[#5f6368]">
            Total mock exams recorded
          </p>
        </div>

        {/* Card 2: Mean Reading */}
        <div className="rounded-xl border border-[#ceead6] bg-[#f6fcf8] p-4 shadow-2xs hover:border-[#a8dab5] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#137333]">
              Avg Reading Band
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#e6f4ea] text-[#137333]">
              <BookOpenCheck className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#137333]">
            {stats.avgReading}
          </p>
          <p className="mt-1 text-[11px] text-[#137333]/80">
            Auto-graded CBT accuracy
          </p>
        </div>

        {/* Card 3: Mean Listening */}
        <div className="rounded-xl border border-[#d2e3fc] bg-[#f8fbff] p-4 shadow-2xs hover:border-[#adc9f9] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#1967d2]">
              Avg Listening Band
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#e8f0fe] text-[#1967d2]">
              <Headphones className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#1967d2]">
            {stats.avgListening}
          </p>
          <p className="mt-1 text-[11px] text-[#1967d2]/80">
            Auto-graded audio tests
          </p>
        </div>

        {/* Card 4: Mean Composite */}
        <div className="rounded-xl border border-[#e9d5ff] bg-[#faf5ff] p-4 shadow-2xs hover:border-[#d8b4fe] transition-all">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7e22ce]">
              Est. Overall
            </p>
            <span className="grid size-6 place-items-center rounded-md bg-[#f3e8ff] text-[#7e22ce]">
              <Trophy className="size-3.5" />
            </span>
          </div>
          <p className="mt-1 text-2xl font-bold text-[#7e22ce]">
            {stats.avgOverall}
          </p>
          <p className="mt-1 text-[11px] text-[#7e22ce]/80">
            Listening, Reading, Writing (no Speaking)
          </p>
        </div>
      </div>

      {/* ── Search & Filter Controls ── */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-[#8c8c8c]" />
          <input
            type="text"
            placeholder="Search student, email, or mock test…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-64 rounded-full border border-[#dadce0] bg-white pl-8 pr-3 text-xs text-[#1f2328] placeholder:text-[#8c8c8c] focus:border-[#1967d2] focus:outline-none md:w-80"
          />
        </div>

        <span className="text-xs text-[#565b61]">
          Showing {filteredItems.length} of {items.length} records
        </span>
      </div>

      {/* ── Main Results Table ── */}
      <div className="overflow-hidden rounded-xl border border-[#e5e7eb] bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#e5e7eb] bg-[#f8f9fa] text-[11px] font-semibold text-[#5f6368]">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Candidate</th>
                <th className="px-4 py-2.5 font-semibold">Mock Exam</th>
                <th className="px-4 py-2.5 font-semibold text-center">Reading</th>
                <th className="px-4 py-2.5 font-semibold text-center">Listening</th>
                <th className="px-4 py-2.5 font-semibold text-center">Writing</th>
                <th className="px-4 py-2.5 font-semibold text-center">Est. Overall</th>
                <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f3f4]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8">
                    <Skeleton className="h-8 w-full bg-[#f0f1f2]" />
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-xs text-[#565b61]">
                    <Inbox className="mx-auto size-6 text-[#8c8c8c] mb-1.5" />
                    {searchQuery
                      ? 'No student results matched your search query.'
                      : 'No scored mock sittings recorded yet.'}
                  </td>
                </tr>
              ) : (
                filteredItems.map((row) => (
                  <tr key={row.assignmentId} className="hover:bg-[#f8f9fa] transition-colors">
                    {/* Candidate */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="grid size-6 place-items-center rounded-full bg-[#1f2328] text-[10px] font-bold text-white shadow-2xs">
                          {row.student?.fullName
                            ?.split(/\s+/)
                            .slice(0, 1)
                            .map((p) => p[0])
                            .join('')
                            .toUpperCase() || 'S'}
                        </span>
                        <div>
                          <p className="font-semibold text-[#1f2328]">{row.student?.fullName}</p>
                          <p className="text-[10.5px] text-[#8c8c8c]">{row.student?.email}</p>
                        </div>
                      </div>
                    </td>

                    {/* Mock Test */}
                    <td className="px-4 py-3 text-[#383d45] font-medium">
                      {row.mockTest?.title}
                    </td>

                    {/* Reading */}
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex rounded-full border border-[#ceead6] bg-[#f6fcf8] px-2 py-0.5 text-[11px] font-semibold text-[#137333] tabular-nums">
                        {formatBand(row.readingBandScore)}
                      </span>
                    </td>

                    {/* Listening */}
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex rounded-full border border-[#d2e3fc] bg-[#f8fbff] px-2 py-0.5 text-[11px] font-semibold text-[#1967d2] tabular-nums">
                        {formatBand(row.listeningBandScore)}
                      </span>
                    </td>

                    {/* Writing */}
                    <td className="px-4 py-3 text-center">
                      {row.writingBandScore != null ? (
                        <span className="inline-flex rounded-full border border-[#e9d5ff] bg-[#faf5ff] px-2 py-0.5 text-[11px] font-semibold text-[#7e22ce] tabular-nums">
                          {formatBand(row.writingBandScore)}
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-[#feefc3] bg-[#fffdf7] px-2 py-0.5 text-[10px] font-semibold text-[#b06000]">
                          Pending Review
                        </span>
                      )}
                    </td>

                    {/* Overall Band */}
                    <td className="px-4 py-3 text-center">
                      {row.overallBandScore != null ? (
                        <span className="inline-flex rounded-full border border-[#ceead6] bg-[#e6f4ea] px-2.5 py-0.5 text-xs font-bold text-[#137333] tabular-nums">
                          Band {formatBand(row.overallBandScore)}
                        </span>
                      ) : (
                        <span className="text-[#8c8c8c]">—</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3 text-right">
                      <Link
                        href="/faculty/reviews"
                        className="inline-flex items-center gap-1 rounded-full border border-[#dadce0] bg-white px-2.5 py-1 text-xs font-semibold text-[#1967d2] hover:bg-[#f8f9fa] transition-colors shadow-2xs"
                      >
                        Queue <ArrowRight className="size-3" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
