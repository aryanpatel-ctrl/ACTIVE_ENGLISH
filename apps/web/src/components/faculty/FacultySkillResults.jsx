'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getFacultySkillResults } from '@/lib/auth-client';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

function band(value) {
  if (value == null) return '—';
  return Number(value).toFixed(1);
}

export default function FacultySkillResults() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getFacultySkillResults()
      .then((result) => setItems(result.items ?? []))
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Could not load results'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold tracking-[-0.04em]">Student bands</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Reading and Listening bands from auto-grading, plus Writing after review.
        </p>
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px] text-left text-sm">
            <thead className="border-b border-border bg-secondary/70 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Mock</th>
                <th className="px-4 py-3">R</th>
                <th className="px-4 py-3">L</th>
                <th className="px-4 py-3">W</th>
                <th className="px-4 py-3">Overall</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-3"><Skeleton className="h-10" /></td>
                </tr>
              ) : items.length ? (
                items.map((row) => (
                  <tr key={row.assignmentId}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{row.student.fullName}</p>
                      <p className="text-xs text-muted-foreground">{row.student.email}</p>
                    </td>
                    <td className="px-4 py-3">{row.mockTest.title}</td>
                    <td className="px-4 py-3 tabular-nums">{band(row.readingBandScore)}</td>
                    <td className="px-4 py-3 tabular-nums">{band(row.listeningBandScore)}</td>
                    <td className="px-4 py-3 tabular-nums">{band(row.writingBandScore)}</td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{band(row.overallBandScore)}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-muted-foreground">
                    No scored mock sittings yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-xs text-muted-foreground">
        Writing scores still come from the <Link className="underline" href="/faculty/reviews">review queue</Link>.
      </p>
    </div>
  );
}
