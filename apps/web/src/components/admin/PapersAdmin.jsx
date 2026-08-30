'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileJson2,
  Search,
} from 'lucide-react';
import { listPapers, updatePaper } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

const PAGE_SIZE = 20;
const skills = [
  ['', 'All skills'],
  ['reading', 'Reading'],
  ['listening', 'Listening'],
  ['writing', 'Writing'],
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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listPapers({ search, skill, status, page, pageSize: PAGE_SIZE });
      const normalized = Array.isArray(result)
        ? { items: result, total: result.length, page: 1, pageCount: 1, counts: {} }
        : result;
      setItems(normalized.items ?? []);
      setMeta(normalized);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load papers');
    } finally {
      setLoading(false);
    }
  }, [page, search, skill, status]);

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
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">Content</p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">Paper library</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            New reading papers are authored in Reading builder. Writing papers are authored as Task
            1 / Task 2 in Writing builder, then published from Writing assembler.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="secondary">
            <Link href="/admin/builder">Reading builder</Link>
          </Button>
          <Button asChild variant="secondary">
            <Link href="/admin/writing-builder">Writing builder</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/assembler">Reading assembler</Link>
          </Button>
          <Button asChild>
            <Link href="/admin/writing-assembler">Writing assembler</Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['all', 'All papers'],
          ['published', 'Published'],
          ['draft', 'Draft'],
          ['archived', 'Archived'],
        ].map(([key, text]) => (
          <Card key={key} className="p-4">
            <p className="text-2xl font-semibold">{key === 'all' ? meta.total : meta.counts?.[key] ?? 0}</p>
            <p className="mt-1 text-xs text-muted-foreground">{text}</p>
          </Card>
        ))}
      </div>
<Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-border p-4 xl:flex-row xl:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search paper title or source key…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:flex">
            <select className="h-10 rounded-md border border-input bg-white px-3 text-sm" value={skill} onChange={(event) => { setSkill(event.target.value); setPage(1); }} aria-label="Filter paper skill">
              {skills.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
            </select>
            <select className="h-10 rounded-md border border-input bg-white px-3 text-sm" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label="Filter paper status">
              <option value="">All statuses</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-border bg-secondary/70 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Paper</th>
                <th className="px-4 py-3">Skill</th>
                <th className="px-4 py-3">Structure</th>
                <th className="px-4 py-3">Validation</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                [1, 2, 3, 4].map((row) => <tr key={row}><td colSpan="6" className="px-4 py-3"><Skeleton className="h-11" /></td></tr>)
              ) : items.length ? (
                items.map((paper) => {
                  const questions = paper._count?.paperQuestions ?? 0;
                  const validReading = paper.skill !== 'reading' || questions === 40;
                  return (
                    <tr key={paper.id} className="hover:bg-secondary/35">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary"><FileJson2 className="size-4 text-muted-foreground" /></span>
                          <div className="min-w-0">
                            <p className="max-w-sm truncate font-semibold">{paper.title}</p>
                            <p className="text-xs text-muted-foreground">{paper.sourceKey ?? `Version ${paper.version}`}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">{label(paper.skill)}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {paper._count?.sections ?? 0} sections · {questions} slots
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${validReading ? 'text-emerald-700' : 'text-amber-700'}`}>
                          <CheckCircle2 className="size-3.5" />
                          {validReading ? 'Format passed' : 'Review needed'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={paper.status === 'published' ? 'success' : paper.status === 'archived' ? 'outline' : 'warning'}>{paper.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          {paper.status === 'published' ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={busyId === paper.id}
                              onClick={() => changePaperStatus(paper, 'archived')}
                            >
                              Archive
                            </Button>
                          ) : paper.status === 'archived' ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={busyId === paper.id}
                              onClick={() => changePaperStatus(paper, 'published')}
                            >
                              Publish
                            </Button>
                          ) : null}
                          <Button asChild variant="secondary" size="sm">
                            <Link href={`/admin/papers/${paper.id}/preview`}><Eye /> Preview CBT</Link>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr><td colSpan="6" className="px-6 py-16 text-center"><FileJson2 className="mx-auto mb-3 size-7 text-muted-foreground" /><p className="font-semibold">No papers match these filters</p><p className="mt-1 text-sm text-muted-foreground">Publish from Reading assembler or Writing assembler to see it here.</p></td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <p className="text-sm text-muted-foreground">{meta.total ?? 0} papers</p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Page {meta.page ?? page} of {Math.max(meta.pageCount ?? 1, 1)}</span>
            <Button variant="secondary" size="icon" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft /><span className="sr-only">Previous page</span></Button>
            <Button variant="secondary" size="icon" disabled={page >= (meta.pageCount ?? 1)} onClick={() => setPage((value) => value + 1)}><ChevronRight /><span className="sr-only">Next page</span></Button>
          </div>
        </div>
      </Card>

      <div className="flex items-start gap-3 rounded-lg border border-border bg-white p-4">
        <FileJson2 className="mt-0.5 size-5 text-muted-foreground" />
        <div>
          <p className="text-sm font-semibold">Authoring papers</p>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Reading: build passages, assemble 39–40 questions. Writing: build Task 1 and Task 2,
            assemble both into a 60-minute paper. Students sit the same CBT as mocks.
          </p>
        </div>
      </div>
    </div>
  );
}
