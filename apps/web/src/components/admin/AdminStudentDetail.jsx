'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getAdminStudent } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

function band(value) {
  if (value == null) return '—';
  return Number(value).toFixed(1);
}

export default function AdminStudentDetail() {
  const params = useParams();
  const studentId = params?.id;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) return;
    getAdminStudent(studentId)
      .then(setData)
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Could not load student'))
      .finally(() => setLoading(false));
  }, [studentId]);

  if (loading) {
    return <Skeleton className="h-64" />;
  }
  if (!data) {
    return <p className="text-sm text-muted-foreground">Student not found.</p>;
  }

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-3">
          <Link href="/admin/users"><ArrowLeft /> Students</Link>
        </Button>
        <h1 className="text-3xl font-semibold tracking-[-0.04em]">{data.student.fullName}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{data.student.email}</p>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold">Attempts</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b border-border bg-secondary/70 text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Paper</th>
                <th className="px-4 py-3">Skill</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Band</th>
                <th className="px-4 py-3">Integrity</th>
                <th className="px-4 py-3 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.attempts.length ? (
                data.attempts.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 font-medium">{row.paper.title}</td>
                    <td className="px-4 py-3">{row.paper.skill}</td>
                    <td className="px-4 py-3"><Badge>{row.status}</Badge></td>
                    <td className="px-4 py-3 tabular-nums">{band(row.bandScore)}</td>
                    <td className="px-4 py-3">{row.integrityEventCount} events</td>
                    <td className="px-4 py-3 text-right">
                      <Button asChild size="sm" variant="secondary">
                        <Link href={`/admin/attempts/${row.id}`}>View sitting</Link>
                      </Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    No attempts yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
