'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { UserRole } from '@ielts/shared';
import CbtExamView from '@/components/exam/CbtExamView';
import {
  fetchMe,
  getStoredAuth,
  getStudentPracticePaper,
  logoutRequest,
} from '@/lib/auth-client';

export default function StudentPracticePaperPage() {
  const params = useParams();
  const router = useRouter();
  const paperId = params?.id;
  const [paper, setPaper] = useState(null);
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
        const data = await getStudentPracticePaper(paperId);
        if (!cancelled) setPaper(data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load paper');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    boot();
    return () => {
      cancelled = true;
    };
  }, [paperId, router]);

  if (loading || error || !paper) {
    return (
      <div style={{ padding: 24, fontFamily: 'Georgia, Times New Roman, serif' }}>
        {loading ? <p>Loading practice paper…</p> : null}
        {error ? <p style={{ color: 'darkred' }}>{error}</p> : null}
        {!loading && !error && !paper ? <p>Paper not found.</p> : null}
      </div>
    );
  }

  return (
    <CbtExamView
      skill={paper.skill}
      paperTitle={paper.title}
      sections={paper.sections}
      questions={paper.paperQuestions.map((row) => ({
        questionId: row.questionId,
        orderIndex: row.orderIndex,
        sectionId: row.sectionId,
        question: row.question,
      }))}
      exitHref={paper.skill === 'listening' ? '/student/listening' : '/student/practice'}
      exitLabel="← Practice"
    />
  );
}
