'use client';

import LateSyncNotice from '@/components/ui/LateSyncNotice';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { getAdminAttempt } from '@/lib/auth-client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';

function band(value) {
  if (value == null) return '—';
  return Number(value).toFixed(1);
}

export default function AdminAttemptView() {
  const params = useParams();
  const attemptId = params?.id;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!attemptId) return;
    getAdminAttempt(attemptId)
      .then(setData)
      .catch((err) => toast.error(err instanceof Error ? err.message : 'Could not load attempt'))
      .finally(() => setLoading(false));
  }, [attemptId]);

  if (loading) return <Skeleton className="h-80" />;
  if (!data) return <p className="text-sm text-muted-foreground">Attempt not found.</p>;

  const events = data.integrity?.events ?? [];

  return (
    <div className="space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-3">
          <Link href={`/admin/users/${data.student.id}`}><ArrowLeft /> {data.student.fullName}</Link>
        </Button>
        <h1 className="text-3xl font-semibold tracking-[-0.04em]">{data.paper.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {data.student.fullName} · {data.student.email} · {data.paper.skill}
        </p>
      </div>

      <LateSyncNotice at={data.lateSyncedAt} />

      <div className="grid gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Status</p>
          <p className="mt-1 font-semibold">{data.status}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Band</p>
          <p className="mt-1 font-semibold tabular-nums">{band(data.bandScore)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Raw</p>
          <p className="mt-1 font-semibold tabular-nums">
            {data.rawScore ?? '—'} / {data.maxScore ?? '—'}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Leaves</p>
          <p className="mt-1 font-semibold tabular-nums">{data.integrity?.leaveCount ?? 0}</p>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <h2 className="font-semibold">Integrity report</h2>
          <p className="text-sm text-muted-foreground">
            Tab hides and window blurs are counted as leaves. Copy/paste events are listed if logged.
          </p>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            Leaves {data.integrity?.leaveCount ?? 0} · Copy {data.integrity?.copyCount ?? 0} · Paste{' '}
            {data.integrity?.pasteCount ?? 0}
          </p>
          {events.length ? (
            <ul className="divide-y divide-border rounded-md border border-border">
              {events.map((event) => (
                <li key={event.id} className="flex justify-between px-3 py-2">
                  <span>{event.eventType.replaceAll('_', ' ')}</span>
                  <span className="text-muted-foreground">
                    {new Date(event.createdAt).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">No integrity events recorded.</p>
          )}
        </CardContent>
      </Card>

      {data.paper.skill?.startsWith('writing') || data.paper.skill === 'writing' ? (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Essays</h2>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Task 1</p>
              <pre className="whitespace-pre-wrap rounded-md bg-secondary p-3 text-sm">
                {data.essays?.task1 || '—'}
              </pre>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Task 2</p>
              <pre className="whitespace-pre-wrap rounded-md bg-secondary p-3 text-sm">
                {data.essays?.task2 || '—'}
              </pre>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">Answers</h2>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {Object.keys(data.answers || {}).length} saved answers · Band {band(data.bandScore)}
            </p>
            <Button asChild className="mt-3" variant="secondary">
              <Link href={`/admin/papers/${data.paper.id}/preview`}>Open paper preview</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      <Badge variant="outline">{data.status}</Badge>
    </div>
  );
}
