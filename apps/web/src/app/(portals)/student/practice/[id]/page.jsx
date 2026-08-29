'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { UserRole } from '@ielts/shared';
import { fetchMe, getStoredAuth, logoutRequest, startAttempt } from '@/lib/auth-client';

/**
 * Opening a practice paper starts (or resumes) a timed attempt so answers autosave.
 */
export default function StudentPracticePaperPage() {
  const params = useParams();
  const router = useRouter();
  const paperId = params?.id;
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      const stored = getStoredAuth();
      if (!stored.accessToken) {
        router.replace('/login');
        return;
      }

      try {
        const me = await fetchMe(stored.accessToken);
        if (cancelled) return;
        if (me.role !== UserRole.STUDENT) {
          router.replace('/login');
          return;
        }
      } catch {
        await logoutRequest();
        if (!cancelled) router.replace('/login');
        return;
      }

      if (!paperId) return;
      setLoading(true);
      setError('');
      try {
        const attempt = await startAttempt({ paperId });
        if (cancelled) return;
        router.replace(`/student/attempts/${attempt.id}`);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to start attempt');
          setLoading(false);
        }
      }
    }

    boot();
    return () => {
      cancelled = true;
    };
  }, [paperId, router]);

  return (
    <div style={{ padding: 24, fontFamily: 'Georgia, Times New Roman, serif' }}>
      {loading && !error ? <p>Starting timed attempt with autosave…</p> : null}
      {error ? <p style={{ color: 'darkred' }}>{error}</p> : null}
    </div>
  );
}
