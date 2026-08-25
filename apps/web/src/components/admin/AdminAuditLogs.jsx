'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ScrollText, Search } from 'lucide-react';
import { listAdminAuditLogs } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

const PAGE_SIZE = 30;

function formatTime(value) {
  return new Intl.DateTimeFormat('en', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  }).format(new Date(value));
}

export default function AdminAuditLogs() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [actionDraft, setActionDraft] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await listAdminAuditLogs({
        page,
        pageSize: PAGE_SIZE,
        ...(action ? { action } : {}),
      });
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load audit logs');
    } finally {
      setLoading(false);
    }
  }, [page, action]);

  useEffect(() => {
    void load();
  }, [load]);

  const meta = data?.meta;
  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-primary">
            Security
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">
            Audit logs
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Auth events, attempt integrity (tab switches / copy-paste), and admin
            actions. Soft monitoring only — no automatic penalties.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <ScrollText className="size-4" />
          {meta ? `${meta.total} events` : '—'}
        </div>
      </div>

      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-center"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setAction(actionDraft.trim());
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Filter by action (e.g. attempt.integrity, auth.login)"
            value={actionDraft}
            onChange={(event) => setActionDraft(event.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
        {action ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setActionDraft('');
              setAction('');
              setPage(1);
            }}
          >
            Clear
          </Button>
        ) : null}
      </form>

      {error ? (
        <p className="rounded-md border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        <div className="grid grid-cols-[9rem_1fr_10rem_minmax(0,1.2fr)] gap-3 border-b border-border/70 bg-muted/40 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground max-md:hidden">
          <span>When</span>
          <span>Action</span>
          <span>Actor</span>
          <span>Target / detail</span>
        </div>

        {loading && !items.length ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground">
            No audit events match this filter.
          </p>
        ) : (
          <ul className="divide-y divide-border/60">
            {items.map((row) => (
              <li
                key={row.id}
                className="grid grid-cols-1 gap-2 px-4 py-3 text-sm md:grid-cols-[9rem_1fr_10rem_minmax(0,1.2fr)] md:items-start md:gap-3"
              >
                <time
                  className="text-xs text-muted-foreground"
                  dateTime={row.createdAt}
                >
                  {formatTime(row.createdAt)}
                </time>
                <div className="min-w-0">
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    {row.action}
                  </Badge>
                </div>
                <div className="min-w-0 truncate text-muted-foreground">
                  {row.actor?.fullName ?? row.actor?.email ?? 'System'}
                </div>
                <div className="min-w-0 space-y-1">
                  {row.target ? (
                    <p className="truncate font-mono text-xs text-foreground/80">
                      {row.target}
                    </p>
                  ) : null}
                  {row.metadata ? (
                    <p className="truncate font-mono text-[11px] text-muted-foreground">
                      {typeof row.metadata === 'string'
                        ? row.metadata
                        : JSON.stringify(row.metadata)}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {meta && meta.pageCount > 1 ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Page {meta.page} of {meta.pageCount}
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft className="size-4" />
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= meta.pageCount || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
              <ChevronRight className="size-4" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
