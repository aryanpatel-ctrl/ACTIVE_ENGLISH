'use client';

import { useLatestRequest } from '@/hooks/useLatestRequest';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileJson2,
  Library,
  Plus,
  Search,
} from 'lucide-react';
import { listPapers, updatePaper } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

const PAGE_SIZE = 20;
const skills = [
  ['', 'All Skills'],
  ['reading', 'Academic Reading'],
  ['listening', 'Listening Audio'],
  ['writing', 'Writing (Combined)'],
  ['writing_task1', 'Writing Task 1'],
  ['writing_task2', 'Writing Task 2'],
];

function label(value) {
  return value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function PapersAdmin() {
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, pageCount: 1, counts: {} });
  const [search, setSearch] = useState('');
  const [skill, setSkill] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');

  const beginRequest = useLatestRequest();
  const load = useCallback(async () => {
    const request = beginRequest();
    setLoading(true);
    try {
      const result = await listPapers({ search, skill, status, page, pageSize: PAGE_SIZE });
      if (!request.isCurrent()) return; // a newer search has started; this answer is for old input
      const normalized = Array.isArray(result)
        ? { items: result, total: result.length, page: 1, pageCount: 1, counts: {} }
        : result;
      setItems(normalized.items ?? []);
      setMeta(normalized);
    } catch (err) {
      if (request.isCurrent()) toast.error(err instanceof Error ? err.message : 'Could not load papers');
    } finally {
      if (request.isCurrent()) setLoading(false);
    }
  }, [beginRequest, page, search, skill, status]);

  const changePaperStatus = async (paper, nextStatus) => {
    setBusyId(paper.id);
    try {
      await updatePaper(paper.id, { status: nextStatus });
      toast.success(
        nextStatus === 'archived' ? 'Paper archived' : 'Paper published',
      );
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update paper');
    } finally {
      setBusyId('');
    }
  };

  useEffect(() => {
    const timer = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  return (
    <div className="space-y-6">
      {/* ── Top Header ── */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#C86D3B]/30 bg-[#F4E8E1] px-2.5 py-0.5 text-[10.5px] font-bold text-[#C86D3B] mb-2">
            <span>◆</span>
            <span>Content Vault</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1f2328] sm:text-3xl">
            Paper Library
          </h1>
          <p className="mt-1 text-xs text-[#71767d]">
            Validated test papers across Reading, Listening, and Writing modules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/builder"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dce0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
          >
            Reading Builder
          </Link>
          <Link
            href="/admin/listening-builder"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dce0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
          >
            Listening Builder
          </Link>
          <Link
            href="/admin/writing-builder"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dce0] bg-white px-3 py-1.5 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
          >
            Writing Builder
          </Link>
          <Link
            href="/admin/assembler"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1f2328] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs hover:bg-[#C86D3B] transition-colors"
          >
            <Plus className="size-3.5" />
            <span>Assemble Paper</span>
          </Link>
        </div>
      </div>

      {/* ── Status KPI Row ── */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['all', 'All Papers In Vault'],
          ['published', 'Published (Exam Ready)'],
          ['draft', 'Drafts in Progress'],
          ['archived', 'Archived'],
        ].map(([key, text]) => (
          <div key={key} className="rounded-2xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
            <p className="text-2xl font-bold tracking-tight text-[#1f2328]">
              {key === 'all' ? meta.total : meta.counts?.[key] ?? 0}
            </p>
            <p className="mt-0.5 text-xs text-[#71767d]">{text}</p>
          </div>
        ))}
      </div>

      {/* ── Filter Bar & Table Card ── */}
      <div className="overflow-hidden rounded-2xl border border-[#e5e7eb] bg-white shadow-2xs">
        <div className="flex flex-col gap-3 border-b border-[#f0f1f2] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#71767d]" />
            <input
              type="text"
              className="h-9 w-full rounded-xl border border-[#d8dce0] bg-white pl-9 pr-3 text-xs text-[#1f2328] placeholder:text-[#71767d] focus:border-[#C86D3B] focus:outline-none"
              placeholder="Search paper title or source key…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              className="h-9 rounded-xl border border-[#d8dce0] bg-white px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
              value={skill}
              onChange={(event) => {
                setSkill(event.target.value);
                setPage(1);
              }}
              aria-label="Filter paper skill"
            >
              {skills.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>

            <select
              className="h-9 rounded-xl border border-[#d8dce0] bg-white px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              aria-label="Filter paper status"
            >
              <option value="">All Statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead className="border-b border-[#f0f1f2] bg-[#f8f9fa] text-[10.5px] font-bold uppercase tracking-wider text-[#71767d]">
              <tr>
                <th className="px-5 py-3.5">Paper Title</th>
                <th className="px-5 py-3.5">Skill Module</th>
                <th className="px-5 py-3.5">Structure</th>
                <th className="px-5 py-3.5">Validation</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0f1f2]">
              {loading ? (
                [1, 2, 3, 4].map((row) => (
                  <tr key={row}>
                    <td colSpan={6} className="px-5 py-4">
                      <Skeleton className="h-10 rounded-xl bg-[#e5e7eb]" />
                    </td>
                  </tr>
                ))
              ) : items.length ? (
                items.map((paper) => {
                  const questions = paper._count?.paperQuestions ?? 0;
                  const validReading = paper.skill !== 'reading' || questions === 40;
                  return (
                    <tr key={paper.id} className="hover:bg-[#f8f9fa]/70 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#f8f9fa] border border-[#e5e7eb] text-[#1f2328]">
                            <FileJson2 className="size-4 text-[#565b61]" />
                          </span>
                          <div className="min-w-0">
                            <p className="max-w-xs truncate font-bold text-[#1f2328]">{paper.title}</p>
                            <p className="text-[11px] text-[#71767d]">{paper.sourceKey ?? `Version ${paper.version}`}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-[#1f2328]">
                        {label(paper.skill)}
                      </td>
                      <td className="px-5 py-3.5 text-[#71767d]">
                        {paper._count?.sections ?? 0} sections · {questions} questions
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            validReading ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          <CheckCircle2 className="size-3.5" />
                          {validReading ? 'Passed' : 'Review'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                            paper.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : paper.status === 'archived'
                              ? 'bg-neutral-100 text-neutral-700 border border-neutral-300'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {paper.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex justify-end gap-1.5">
                          {paper.status === 'published' ? (
                            <button
                              type="button"
                              disabled={busyId === paper.id}
                              onClick={() => changePaperStatus(paper, 'archived')}
                              className="rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#71767d] hover:text-[#1f2328] hover:bg-[#f8f9fa] transition-colors"
                            >
                              Archive
                            </button>
                          ) : paper.status === 'archived' ? (
                            <button
                              type="button"
                              disabled={busyId === paper.id}
                              onClick={() => changePaperStatus(paper, 'published')}
                              className="rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f2328] hover:bg-[#f8f9fa] transition-colors"
                            >
                              Publish
                            </button>
                          ) : null}
                          <Link
                            href={`/admin/papers/${paper.id}/preview`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#d8dce0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1f2328] hover:bg-[#f8f9fa] transition-colors"
                          >
                            <Eye className="size-3 text-[#565b61]" />
                            <span>Preview</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <Library className="mx-auto mb-3 size-8 text-[#71767d]" />
                    <p className="font-bold text-[#1f2328]">No papers match the selected filter</p>
                    <p className="mt-1 text-xs text-[#71767d]">Assemble or build new papers to add to the library.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ── Pagination Footer ── */}
        <div className="flex items-center justify-between border-t border-[#f0f1f2] px-5 py-3 text-xs text-[#71767d]">
          <span>{meta.total ?? 0} total papers</span>
          <div className="flex items-center gap-2">
            <span>Page {meta.page ?? page} of {Math.max(meta.pageCount ?? 1, 1)}</span>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((v) => v - 1)}
              className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#1f2328] disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={page >= (meta.pageCount ?? 1)}
              onClick={() => setPage((v) => v + 1)}
              className="flex size-7 items-center justify-center rounded-lg border border-[#d8dce0] bg-white text-[#1f2328] disabled:opacity-40"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
