'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { listStudentAssignments } from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { formatBand, getMockWindow, mockBadge } from './student-utils';

export default function StudentMocks() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const data = await listStudentAssignments();
        if (!cancelled) setItems(data.items ?? []);
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load mocks');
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

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">My mocks</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Assigned mocks with Reading and Listening. Start each skill only after the scheduled open time.
        </p>
      </section>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : null}
      {!loading && items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-white px-6 py-12 text-center">
          <p className="text-sm font-medium">No mocks assigned yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Ask your admin to launch a mock, or start with Practice Reading.
          </p>
          <Link
            href="/student/practice"
            className="mt-4 inline-flex text-sm font-semibold text-[var(--theme-red,#e91d24)]"
          >
            Go to Practice Reading →
          </Link>
        </div>
      ) : null}

      {!loading && items.length > 0 ? (
        <ul className="space-y-3">
          {items.map((row) => {
            const windowState = getMockWindow(row.mockTest, now);
            const badge = mockBadge(row, now);
            return (
              <li key={row.id}>
                <Link
                  href={`/student/mocks/${row.id}`}
                  className="block rounded-xl border border-border bg-white p-5 shadow-sm transition-colors hover:bg-secondary/40"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold">{row.mockTest.title}</h2>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Mock status: {row.mockTest.status}
                        {windowState.opensAt
                          ? ` · opens ${new Date(windowState.opensAt).toLocaleString()}`
                          : ''}
                        {windowState.closesAt
                          ? ` · until ${new Date(windowState.closesAt).toLocaleString()}`
                          : ''}
                      </p>
                      {!windowState.canStart && windowState.reason ? (
                        <p className="mt-1 text-xs font-medium text-muted-foreground">
                          {windowState.reason}
                        </p>
                      ) : null}
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold ${badge.tone}`}
                    >
                      {badge.label}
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
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
