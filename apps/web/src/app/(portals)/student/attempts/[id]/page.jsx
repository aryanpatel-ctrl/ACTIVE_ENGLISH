'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { UserRole } from '@ielts/shared';
import CbtExamView from '@/components/exam/CbtExamView';
import WritingCbtLayout from '@/components/writing/WritingCbtLayout';
import {
  autosaveAttemptAnswers,
  autosaveAttemptEssay,
  fetchMe,
  getAttempt,
  getAttemptRemaining,
  getStoredAuth,
  logoutRequest,
  startAttempt,
  submitAttempt,
} from '@/lib/auth-client';
import { useAttemptIntegrity } from '@/hooks/useAttemptIntegrity';

function isWritingSkill(skill) {
  return skill === 'writing' || skill === 'writing_task1' || skill === 'writing_task2';
}

export default function StudentAttemptPage() {
  const params = useParams();
  const router = useRouter();
  const attemptId = params?.id;
  const [attempt, setAttempt] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState('');
  const [result, setResult] = useState(null);
  const [deadline, setDeadline] = useState(null);
  const pendingRef = useRef({});
  const essayPendingRef = useRef(null);
  const flushTimerRef = useRef(null);
  const onlineRef = useRef(true);

  const integrityEnabled =
    Boolean(attemptId) && attempt?.status === 'in_progress' && !result;
  useAttemptIntegrity(attemptId, integrityEnabled);

  const flushAnswers = useCallback(async () => {
    const entries = Object.entries(pendingRef.current);
    if (!entries.length || !attemptId) return;
    if (!onlineRef.current) {
      setSaveStatus('Offline — reconnect to save');
      return;
    }

    const payload = entries.map(([questionId, studentAnswer]) => ({
      questionId,
      studentAnswer,
    }));
    pendingRef.current = {};
    setSaveStatus('Saving…');
    try {
      const saved = await autosaveAttemptAnswers(attemptId, payload);
      setSaveStatus(`Saved ${new Date(saved.savedAt).toLocaleTimeString()}`);
      if (saved.serverDeadline) setDeadline(saved.serverDeadline);
    } catch (err) {
      for (const [questionId, studentAnswer] of entries) {
        if (!pendingRef.current[questionId]) {
          pendingRef.current[questionId] = studentAnswer;
        }
      }
      setSaveStatus(err instanceof Error ? err.message : 'Save failed');
    }
  }, [attemptId]);

  const flushEssay = useCallback(async () => {
    if (!essayPendingRef.current || !attemptId) return;
    if (!onlineRef.current) {
      setSaveStatus('Offline — reconnect to save');
      return;
    }
    const pending = essayPendingRef.current;
    essayPendingRef.current = null;
    setSaveStatus('Saving…');
    try {
      const saved = await autosaveAttemptEssay(
        attemptId,
        pending.taskType,
        pending.essayText,
        pending.wordCount,
      );
      setSaveStatus(`Saved ${new Date(saved.savedAt).toLocaleTimeString()}`);
      if (saved.serverDeadline) setDeadline(saved.serverDeadline);
    } catch (err) {
      essayPendingRef.current = pending;
      setSaveStatus(err instanceof Error ? err.message : 'Save failed');
    }
  }, [attemptId]);

  useEffect(() => {
    function onOnline() {
      onlineRef.current = true;
      setSaveStatus('Back online — saving…');
      void flushAnswers();
      void flushEssay();
    }
    function onOffline() {
      onlineRef.current = false;
      setSaveStatus('Offline — reconnect to continue');
    }
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    onlineRef.current = navigator.onLine;
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushAnswers, flushEssay]);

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

      if (!attemptId) return;
      setLoading(true);
      setError('');
      try {
        const data = await getAttempt(attemptId);
        if (cancelled) return;
        setAttempt(data);
        setDeadline(data.serverDeadline);
        if (data.status !== 'in_progress') {
          setResult({
            rawScore: data.rawScore,
            maxScore: data.maxScore,
            bandScore: data.bandScore,
            status: data.status,
            startedAt: data.startedAt,
            submittedAt: data.submittedAt,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load attempt');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    boot();
    return () => {
      cancelled = true;
    };
  }, [attemptId, router]);

  useEffect(() => {
    if (!attemptId || result || attempt?.status !== 'in_progress') return undefined;
    const id = setInterval(async () => {
      try {
        const remaining = await getAttemptRemaining(attemptId);
        setDeadline(remaining.serverDeadline);
        if (remaining.status !== 'in_progress') {
          const data = await getAttempt(attemptId);
          setAttempt(data);
          setResult({
            rawScore: data.rawScore,
            maxScore: data.maxScore,
            bandScore: data.bandScore,
            status: data.status,
            startedAt: data.startedAt,
            submittedAt: data.submittedAt,
          });
        }
      } catch {
        // ignore poll errors
      }
    }, 15000);
    return () => clearInterval(id);
  }, [attemptId, attempt?.status, result]);

  useEffect(
    () => () => {
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    },
    [],
  );

  const handleAnswerChange = (questionId, value) => {
    pendingRef.current[questionId] = value;
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    flushTimerRef.current = setTimeout(() => {
      void flushAnswers();
    }, 800);
  };

  const handleBeforeTaskChange = useCallback(async () => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    await flushEssay();
  }, [flushEssay]);

  const handleEssayChange = (taskType, essayText, wordCount) => {
    essayPendingRef.current = { taskType, essayText, wordCount };
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    flushTimerRef.current = setTimeout(() => {
      void flushEssay();
    }, 800);
  };

  const handleSubmit = async () => {
    if (!attemptId) return;
    if (!navigator.onLine) {
      throw new Error('You are offline. Reconnect to submit.');
    }
    if (isWritingSkill(attempt?.paper?.skill)) {
      await flushEssay();
    } else {
      await flushAnswers();
    }
    const data = await submitAttempt(attemptId);
    setAttempt(data);
    setResult({
      rawScore: data.rawScore,
      maxScore: data.maxScore,
      bandScore: data.bandScore,
      status: data.status,
      startedAt: data.startedAt,
      submittedAt: data.submittedAt,
    });
  };

  const handleRetake = async () => {
    if (!attempt?.paperId) return;
    const next = await startAttempt({
      paperId: attempt.paperId,
      mockTestId: attempt.mockTestId || undefined,
    });
    router.push(`/student/attempts/${next.id}`);
  };

  if (loading || error || !attempt) {
    return (
      <div style={{ padding: 24, fontFamily: 'Georgia, Times New Roman, serif' }}>
        {loading ? <p>Loading attempt…</p> : null}
        {error ? <p style={{ color: 'darkred' }}>{error}</p> : null}
      </div>
    );
  }

  const paper = attempt.paper;
  const locked = attempt.status !== 'in_progress' || Boolean(result);
  const writing = isWritingSkill(paper.skill);

  if (writing) {
    return (
      <WritingCbtLayout
        attemptId={attemptId}
        paperTitle={paper.title}
        writingPrompts={paper.writingPrompts ?? (paper.writingPrompt ? [paper.writingPrompt] : [])}
        initialEssays={attempt.essays ?? { task1: attempt.essayText || '', task2: '' }}
        serverDeadline={deadline || attempt.serverDeadline}
        onEssayChange={locked ? null : handleEssayChange}
        onBeforeTaskChange={locked ? null : handleBeforeTaskChange}
        onSubmitAttempt={locked ? null : handleSubmit}
        saveStatus={saveStatus}
        result={result}
        readOnly={locked}
        exitHref={attempt.mockTestId ? '/student/mocks' : '/student/writing'}
        exitLabel={attempt.mockTestId ? '← My mocks' : '← Practice Writing'}
      />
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
      initialAnswers={attempt.answers}
      serverDeadline={deadline || attempt.serverDeadline}
      startedAt={attempt.startedAt}
      submittedAt={attempt.submittedAt || result?.submittedAt}
      onAnswerChange={locked ? null : handleAnswerChange}
      onSubmitAttempt={locked ? null : handleSubmit}
      onRetake={handleRetake}
      saveStatus={saveStatus}
      result={result}
      readOnly={locked}
      showTranscript={locked && paper.skill === 'listening'}
      exitHref={
        attempt.mockTestId
          ? '/student/mocks'
          : paper.skill === 'listening'
            ? '/student/listening'
            : '/student/practice'
      }
      exitLabel={attempt.mockTestId ? '← My mocks' : '← Practice'}
    />
  );
}
