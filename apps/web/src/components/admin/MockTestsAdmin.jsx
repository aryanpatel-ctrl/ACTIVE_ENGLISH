'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  FileCheck2,
  Plus,
  Search,
  UsersRound,
} from 'lucide-react';
import { listMockTests } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

const tabs = [
  ['', 'All'],
  ['draft', 'Drafts'],
  ['scheduled', 'Scheduled'],
  ['live', 'Live'],
  ['completed', 'Completed'],
];

function dateLabel(value) {
  if (!value) return 'Not scheduled';
  return new Intl.DateTimeFormat('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

function statusVariant(status) {
  if (status === 'completed') return 'success';
  if (status === 'live') return 'success';
  if (status === 'scheduled' || status === 'draft') return 'warning';
  return 'outline';
}

export default function MockTestsAdmin() {
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, pageCount: 1, counts: {} });
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listMockTests({ status, search, page, pageSize: 12 });
      setItems(result.items ?? []);
      setMeta(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load mock tests');
    } finally {
      setLoading(false);
    }
  }, [page, search, status]);

  useEffect(() => {
    const timer = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">Assessment operations</p>
          <h1 className="text-3xl font-semibold tracking-[-0.04em]">Mock tests</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
            Assemble Reading + Listening mocks from published papers, choose the audience, and launch when ready. Writing slots stay optional until Phase 4.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/mocks/new"><Plus /> Create mock draft</Link>
        </Button>
      </div>

      <Tabs value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
        <TabsList className="max-w-full overflow-x-auto">
          {tabs.map(([value, label]) => (
            <TabsTrigger key={value || 'all'} value={value}>
              {label}
              {meta.counts?.[value || 'all'] !== undefined ? (
                <span className="ml-1.5 text-[11px] text-muted-foreground">{meta.counts[value || 'all']}</span>
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card className="overflow-hidden">
        <div className="border-b border-border p-4">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="pl-9" placeholder="Search mock title…" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
          </div>
        </div>

        {error ? <p role="alert" className="m-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}

        <div className="divide-y divide-border">
          {loading ? (
            [1, 2, 3].map((row) => <div key={row} className="p-5"><Skeleton className="h-16" /></div>)
          ) : items.length ? (
            items.map((mock) => {
              const selected = [
                mock.readingPaperId,
                mock.listeningPaperId,
                mock.writingPaperId,
                mock.writing1PaperId,
                mock.writing2PaperId,
              ].filter(Boolean).length;
              const showResults = mock.status === 'live' || mock.status === 'completed' || (mock._count?.assignments ?? 0) > 0;
              const assigned = mock._count?.assignments ?? 0;
              return (
                <div key={mock.id} className="grid gap-4 p-5 lg:grid-cols-[1fr_auto] lg:items-center">
                  <div className="flex min-w-0 items-start gap-4">
                    <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-secondary"><FileCheck2 className="size-5 text-muted-foreground" /></span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate font-semibold">{mock.title}</h2>
                        <Badge variant={statusVariant(mock.status)}>{mock.status}</Badge>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5"><CalendarClock className="size-3.5" /> {dateLabel(mock.scheduledLaunchAt)}</span>
                        <span className="inline-flex items-center gap-1.5"><UsersRound className="size-3.5" /> {assigned} assigned</span>
                        {mock.status === 'draft' || mock.status === 'scheduled' ? (
                          <span className="inline-flex items-center gap-1.5"><CircleAlert className="size-3.5" /> {selected}/4 papers selected</span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5"><CircleAlert className="size-3.5" /> Open analytics for completion & bands</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {showResults ? (
                      <Button asChild size="sm">
                        <Link href={`/admin/mocks/${mock.id}/results`}>Analytics</Link>
                      </Button>
                    ) : null}
                    <Button asChild variant="secondary" size="sm">
                      <Link href={`/admin/mocks/${mock.id}`}>Edit draft</Link>
                    </Button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="px-6 py-20 text-center">
              <FileCheck2 className="mx-auto mb-3 size-8 text-muted-foreground" />
              <p className="font-semibold">No mock tests yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Create a draft and start with the published Reading library.</p>
              <Button asChild className="mt-5"><Link href="/admin/mocks/new"><Plus /> Create first draft</Link></Button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <p className="text-sm text-muted-foreground">{meta.total ?? 0} mocks</p>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Page {meta.page ?? page} of {Math.max(meta.pageCount ?? 1, 1)}</span>
            <Button variant="secondary" size="icon" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft /><span className="sr-only">Previous page</span></Button>
            <Button variant="secondary" size="icon" disabled={page >= (meta.pageCount ?? 1)} onClick={() => setPage((value) => value + 1)}><ChevronRight /><span className="sr-only">Next page</span></Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
