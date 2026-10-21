'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { UserRole } from '@ielts/shared';
import CbtExamView from '@/components/exam/CbtExamView';
import WritingCbtLayout from '@/components/writing/WritingCbtLayout';
import {
  autosaveAttemptAnswers,
  autosaveAttemptEssay,
  beaconLeaveAttempt,
  fetchMe,
  getAttempt,
  getAttemptRemaining,
  heartbeatAttempt,
  logoutRequest,
  startAttempt,
  submitAttempt,
} from '@/lib/auth-client';
import { useAttemptIntegrity } from '@/hooks/useAttemptIntegrity';

const RETRY_MIN_MS = 2_000;
const RETRY_MAX_MS = 15_000;

/**
 * The deadline is the server's clock; the layouts count down against this device's
 * clock. A device that is minutes off therefore got too much or too little time.
 * The server tells us its own time with each heartbeat and poll, so shift the
 * deadline by the difference.
 */
function toLocalDeadline(deadline, skewMs) {
  if (!deadline || !skewMs) return deadline;
  const t = new Date(deadline).getTime();
  return Number.isFinite(t) ? new Date(t - skewMs).toISOString() : deadline;
}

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
  // Set when the server says it could not keep some answers (see the notice below).
  const [someAnswersUnsavable, setSomeAnswersUnsavable] = useState(false);
  const [result, setResult] = useState(null);
  const [deadline, setDeadline] = useState(null);
  // server time minus this device's time, in milliseconds
  const [clockSkewMs, setClockSkewMs] = useState(0);
  const noteServerTime = useCallback((serverNow) => {
    const serverMs = Date.parse(serverNow);
    if (!Number.isFinite(serverMs)) return;
    const skew = serverMs - Date.now();
    // Network delay jitters this by a few hundred ms; only act on a real change.
    setClockSkewMs((previous) => (Math.abs(skew - previous) > 750 ? skew : previous));
  }, []);
  const pendingRef = useRef({});
  // Unsaved essay text per task. A single slot let a failed Task 1 save be
  // replaced by Task 2, and a failed save overwrite text typed in the meantime.
  const essayPendingRef = useRef({});
  // Saves go out one at a time so an older request can never land after a newer one.
  const answersChainRef = useRef(Promise.resolve());
  const essayChainRef = useRef(Promise.resolve());
  const retryTimerRef = useRef(null);
  const retryDelayRef = useRef(RETRY_MIN_MS);
  const flushAllRef = useRef(() => {});
  const flushTimerRef = useRef(null);
  const onlineRef = useRef(true);
  const submittedRef = useRef(false);
  const leaveTimerRef = useRef(null);

  const integrityEnabled =
    Boolean(attemptId) && attempt?.status === 'in_progress' && !result;
  useAttemptIntegrity(attemptId, integrityEnabled);

  /** After a failed save, try again on our own (2s, 4s, ... up to 15s) without waiting for another edit. */
  const scheduleRetry = useCallback(() => {
    if (retryTimerRef.current || submittedRef.current) return;
    const delay = retryDelayRef.current;
    retryDelayRef.current = Math.min(delay * 2, RETRY_MAX_MS);
    retryTimerRef.current = setTimeout(() => {
      retryTimerRef.current = null;
      flushAllRef.current();
    }, delay);
  }, []);

  const noteSaveSucceeded = useCallback(() => {
    retryDelayRef.current = RETRY_MIN_MS;
  }, []);

  const flushAnswers = useCallback(() => {
    const run = async () => {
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
        noteSaveSucceeded();
        setSaveStatus("Saved");
        if (saved.ignoredQuestionIds?.length) setSomeAnswersUnsavable(true);
        if (saved.serverDeadline) setDeadline(saved.serverDeadline);
      } catch (err) {
        // Put the answers back, but never over a newer answer typed meanwhile.
        for (const [questionId, studentAnswer] of entries) {
          if (!pendingRef.current[questionId]) {
            pendingRef.current[questionId] = studentAnswer;
          }
        }
        setSaveStatus(err instanceof Error ? err.message : 'Save failed');
        scheduleRetry();
      }
    };
    const next = answersChainRef.current.then(run, run);
    answersChainRef.current = next.catch(() => undefined);
    return next;
  }, [attemptId, noteSaveSucceeded, scheduleRetry]);

  const flushEssay = useCallback(() => {
    const run = async () => {
      if (!attemptId) return;
      const tasks = Object.entries(essayPendingRef.current);
      if (!tasks.length) return;
      if (!onlineRef.current) {
        setSaveStatus('Offline — reconnect to save');
        return;
      }
      essayPendingRef.current = {};
      setSaveStatus('Saving…');
      let failure = null;
      for (const [taskType, pending] of tasks) {
        try {
          const saved = await autosaveAttemptEssay(
            attemptId,
            taskType,
            pending.essayText,
            pending.wordCount,
          );
          if (saved.serverDeadline) setDeadline(saved.serverDeadline);
        } catch (err) {
          // Keep it for the next try, unless that task was typed in again since.
          if (!essayPendingRef.current[taskType]) {
            essayPendingRef.current[taskType] = pending;
          }
          failure = err;
        }
      }
      if (failure) {
        setSaveStatus(failure instanceof Error ? failure.message : 'Save failed');
        scheduleRetry();
      } else {
        noteSaveSucceeded();
        setSaveStatus("Saved");
      }
    };
    const next = essayChainRef.current.then(run, run);
    essayChainRef.current = next.catch(() => undefined);
    return next;
  }, [attemptId, noteSaveSucceeded, scheduleRetry]);

  useEffect(() => {
    flushAllRef.current = () => {
      void flushAnswers();
      void flushEssay();
    };
  }, [flushAnswers, flushEssay]);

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
      try {
        const me = await fetchMe();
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
        noteServerTime(remaining.serverNow);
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
  }, [attemptId, attempt?.status, result, noteServerTime]);

  useEffect(() => {
    if (!attemptId || result || attempt?.status !== 'in_progress') return undefined;
    const beat = () =>
      void heartbeatAttempt(attemptId)
        .then((reply) => noteServerTime(reply?.serverNow))
        .catch(() => {});
    beat();
    const id = setInterval(beat, 20_000);

    function onPageHide() {
      if (submittedRef.current) return;
      beaconLeaveAttempt(attemptId);
    }
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('beforeunload', onPageHide);

    return () => {
      clearInterval(id);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('beforeunload', onPageHide);
      if (submittedRef.current) return;
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = setTimeout(() => {
        beaconLeaveAttempt(attemptId);
      }, 750);
    };
  }, [attemptId, attempt?.status, result, noteServerTime]);

  useEffect(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, [attemptId]);

  useEffect(
    () => () => {
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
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
    essayPendingRef.current[taskType] = { essayText, wordCount };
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
    submittedRef.current = true;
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

  if (attempt.status === 'expired') {
    return (
      <div style={{ padding: 48, fontFamily: 'Georgia, Times New Roman, serif', textAlign: 'center' }}>
        <h1 style={{ fontSize: 22, marginBottom: 12 }}>This sitting has ended</h1>
        <p style={{ color: '#555', marginBottom: 24 }}>
          Leaving the exam or opening an old attempt link closes that sitting. Start again from
          practice or your mock.
        </p>
        <button
          type="button"
          onClick={() => void handleRetake()}
          style={{ padding: '10px 18px', cursor: 'pointer' }}
        >
          Start a new sitting
        </button>
      </div>
    );
  }

  // A paper whose published questions no longer match its content cannot keep
  // some answers. That used to be silent; say so, so it is reported and fixed
  // instead of quietly costing the student marks.
  const shownStatus = someAnswersUnsavable
    ? `${saveStatus ? `${saveStatus} · ` : ''}Some answers on this paper cannot be saved. Please tell your invigilator.`
    : saveStatus;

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
        serverDeadline={toLocalDeadline(deadline || attempt.serverDeadline, clockSkewMs)}
        onEssayChange={locked ? null : handleEssayChange}
        onBeforeTaskChange={locked ? null : handleBeforeTaskChange}
        onSubmitAttempt={locked ? null : handleSubmit}
        onRetake={handleRetake}
        saveStatus={shownStatus}
        result={result}
        readOnly={locked}
      />
    );
  }

  return (
    <CbtExamView
      skill={paper.skill}
      sections={paper.sections}
      questions={paper.paperQuestions.map((row) => ({
        questionId: row.questionId,
        orderIndex: row.orderIndex,
        sectionId: row.sectionId,
        question: row.question,
      }))}
      initialAnswers={attempt.answers}
      serverDeadline={toLocalDeadline(deadline || attempt.serverDeadline, clockSkewMs)}
      startedAt={attempt.startedAt}
      submittedAt={attempt.submittedAt || result?.submittedAt}
      onAnswerChange={locked ? null : handleAnswerChange}
      onSubmitAttempt={locked ? null : handleSubmit}
      onRetake={handleRetake}
      saveStatus={shownStatus}
      result={result}
      readOnly={locked}
      showTranscript={locked && paper.skill === 'listening'}
    />
  );
}
