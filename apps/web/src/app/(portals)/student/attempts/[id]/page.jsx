'use client';

import MockSubmittedNotice from '@/components/exam/MockSubmittedNotice';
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
  clearQueuedIntegrity,
  lateSyncAttempt,
  logoutRequest,
  replayQueuedIntegrity,
  startAttempt,
  submitAttempt,
} from '@/lib/auth-client';
import { openJournal, pruneJournals } from '@/lib/exam-journal';
import { serverClock } from '@/lib/server-clock';
import { useAttemptIntegrity } from '@/hooks/useAttemptIntegrity';

const RETRY_MIN_MS = 2_000;
const RETRY_MAX_MS = 15_000;
// While a submit is waiting for the connection, try again this often.
const SUBMIT_RETRY_MS = 5_000;
const OFFLINE_STATUS = 'Offline — your answers are saved on this device';

function isWritingSkill(skill) {
  return skill === 'writing' || skill === 'writing_task1' || skill === 'writing_task2';
}

/** The request never got an answer: no connection, or it timed out. */
function isNetworkError(err) {
  return Boolean(err?.network) || (typeof navigator !== 'undefined' && navigator.onLine === false);
}

/** The server says this attempt is no longer open (the timer closed it while the student was offline). */
function isClosedError(err) {
  return err?.status === 400 && /no longer open|has ended|deadline has passed/i.test(String(err?.message));
}

/** What handleSubmit returns when the submit was kept on the device for later (no connection). */
const SUBMIT_PENDING = 'pending';

/** The server answered with an error of its own (5xx), which is worth trying again a moment later. */
function isServerError(err) {
  return typeof err?.status === 'number' && err.status >= 500;
}

function resultOf(data) {
  return {
    rawScore: data.rawScore,
    maxScore: data.maxScore,
    bandScore: data.bandScore,
    status: data.status,
    startedAt: data.startedAt,
    submittedAt: data.submittedAt,
  };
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
  // Connection lost: the exam carries on, everything is kept on this device and sent when it returns.
  const [connectionLost, setConnectionLost] = useState(false);
  const [unsentCount, setUnsentCount] = useState(0);
  // The student (or the timer) submitted while offline; waiting for the connection to deliver it.
  const [submitPending, setSubmitPending] = useState(false);
  // The "are you sure you want to leave?" box (Back button, F5 / Ctrl+R).
  const [leaveOpen, setLeaveOpen] = useState(false);
  // The mock page this paper belongs to, kept from the first load (a submit reply does not carry it).
  const [mockAssignmentId, setMockAssignmentId] = useState(null);
  const [mockStayNote, setMockStayNote] = useState(false);
  // Set once the student has chosen to leave: nothing more is reported, nothing is asked again.
  const leftRef = useRef(false);
  const journalRef = useRef(null);
  // The server tells us its time with each heartbeat and poll. The countdown and the time stamped on each
  // answer read the server clock (elapsed time since that moment, counted by the browser's monotonic
  // timer), so a device clock that is wrong, or set back while offline, changes neither.
  const noteServerTime = useCallback((serverNow) => {
    serverClock.note(Date.parse(serverNow));
  }, []);
  const refreshUnsent = useCallback(() => {
    const j = journalRef.current;
    setUnsentCount(j ? j.unsentAnswers().length + j.unsentEssays().length : 0);
  }, []);
  /** A request reached the server: the connection is fine. */
  const noteReachable = useCallback(() => setConnectionLost(false), []);
  /** A request failed; if it never got an answer, the connection is down. */
  const noteFailure = useCallback((err) => {
    if (isNetworkError(err)) setConnectionLost(true);
  }, []);
  // Saves go out one at a time so an older request can never land after a newer one.
  const answersChainRef = useRef(Promise.resolve());
  const essayChainRef = useRef(Promise.resolve());
  const lastFlushErrorRef = useRef(null);
  const retryTimerRef = useRef(null);
  const retryDelayRef = useRef(RETRY_MIN_MS);
  const flushAllRef = useRef(() => {});
  const beatRef = useRef(() => {});
  const flushTimerRef = useRef(null);
  const onlineRef = useRef(true);
  const submittedRef = useRef(false);
  const leaveTimerRef = useRef(null);
  const submitPendingRef = useRef(false);
  const deliveringRef = useRef(false);
  const submitTimerRef = useRef(null);
  // The page-load effect must run once per attempt, so it reaches this through a ref rather than depending on it.
  const beginPendingSubmitRef = useRef(() => {});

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
    lastFlushErrorRef.current = null;
    noteReachable();
  }, [noteReachable]);

  const flushAnswers = useCallback(() => {
    const run = async () => {
      const journal = journalRef.current;
      if (!journal || !attemptId) return;
      const entries = journal.unsentAnswers();
      if (!entries.length) return;
      if (!onlineRef.current) {
        setSaveStatus(OFFLINE_STATUS);
        return;
      }

      const payload = entries.map(({ questionId, studentAnswer }) => ({ questionId, studentAnswer }));
      setSaveStatus('Saving…');
      try {
        const saved = await autosaveAttemptAnswers(attemptId, payload);
        // Marked sent only now, and only if not changed since: a newer answer stays unsent.
        journal.markAnswersSent(entries);
        refreshUnsent();
        noteSaveSucceeded();
        setSaveStatus("Saved");
        if (saved.ignoredQuestionIds?.length) setSomeAnswersUnsavable(true);
        if (saved.serverDeadline) setDeadline(saved.serverDeadline);
      } catch (err) {
        // Nothing to put back: the answers never left the journal.
        lastFlushErrorRef.current = err;
        noteFailure(err);
        setSaveStatus(isNetworkError(err) ? OFFLINE_STATUS : err instanceof Error ? err.message : 'Save failed');
        scheduleRetry();
      }
    };
    const next = answersChainRef.current.then(run, run);
    answersChainRef.current = next.catch(() => undefined);
    return next;
  }, [attemptId, noteFailure, noteSaveSucceeded, refreshUnsent, scheduleRetry]);

  const flushEssay = useCallback(() => {
    const run = async () => {
      const journal = journalRef.current;
      if (!journal || !attemptId) return;
      const tasks = journal.unsentEssays();
      if (!tasks.length) return;
      if (!onlineRef.current) {
        setSaveStatus(OFFLINE_STATUS);
        return;
      }
      setSaveStatus('Saving…');
      let failure = null;
      for (const task of tasks) {
        try {
          const saved = await autosaveAttemptEssay(
            attemptId,
            task.taskType,
            task.essayText,
            task.wordCount,
          );
          journal.markEssaysSent([task]);
          if (saved.serverDeadline) setDeadline(saved.serverDeadline);
        } catch (err) {
          // It stays in the journal; typing again since then is kept as the newer text.
          failure = err;
        }
      }
      refreshUnsent();
      if (failure) {
        lastFlushErrorRef.current = failure;
        noteFailure(failure);
        setSaveStatus(isNetworkError(failure) ? OFFLINE_STATUS : failure instanceof Error ? failure.message : 'Save failed');
        scheduleRetry();
      } else {
        noteSaveSucceeded();
        setSaveStatus("Saved");
      }
    };
    const next = essayChainRef.current.then(run, run);
    essayChainRef.current = next.catch(() => undefined);
    return next;
  }, [attemptId, noteFailure, noteSaveSucceeded, refreshUnsent, scheduleRetry]);

  useEffect(() => {
    flushAllRef.current = () => {
      void flushAnswers();
      void flushEssay();
    };
  }, [flushAnswers, flushEssay]);

  /** The attempt is finished on the server: show the result and drop the local copy. */
  const finish = useCallback((data) => {
    submittedRef.current = true;
    submitPendingRef.current = false;
    if (submitTimerRef.current) {
      clearInterval(submitTimerRef.current);
      submitTimerRef.current = null;
    }
    setSubmitPending(false);
    setConnectionLost(false);
    setAttempt(data);
    setResult(resultOf(data));
    journalRef.current?.clear();
    clearQueuedIntegrity(attemptId);
    setUnsentCount(0);
  }, [attemptId]);

  /** Everything captured, in server time (this device's time plus the offset learned while online). */
  const lateSyncPayload = useCallback(() => {
    const j = journalRef.current;
    const iso = (at) => new Date(at).toISOString(); // already server time
    return {
      answers: j.allAnswers().map((a) => ({ ...a, capturedAt: iso(a.capturedAt) })),
      essays: Object.fromEntries(
        Object.entries(j.allEssays()).map(([task, e]) => [task, { essayText: e.essayText, capturedAt: iso(e.capturedAt) }]),
      ),
    };
  }, []);

  /** The timer closed the attempt while we were offline: hand the server what was captured, then show its result. */
  const lateSyncAndFinish = useCallback(async () => {
    try {
      await lateSyncAttempt(attemptId, lateSyncPayload());
    } catch (err) {
      if (isNetworkError(err)) throw err; // not delivered; try again when the connection is back
      // The server declined (too late, or the attempt had stayed connected): show its result as it stands.
      setSaveStatus('Answers written after the deadline could not be accepted.');
    }
    finish(await getAttempt(attemptId));
  }, [attemptId, finish, lateSyncPayload]);

  /** Send what is unsent, then the submit itself. Throws if any step could not be delivered. */
  const deliverSubmit = useCallback(async () => {
    const journal = journalRef.current;
    // The browser already knows there is no connection: do not even try.
    if (!navigator.onLine) throw Object.assign(new Error('Offline'), { network: true });
    if (isWritingSkill(attempt?.paper?.skill)) await flushEssay();
    else await flushAnswers();
    if (journal?.hasUnsent()) {
      throw lastFlushErrorRef.current ?? Object.assign(new Error('Offline'), { network: true });
    }
    // Events from the offline stretch go first: once the attempt is closed the server refuses them.
    await replayQueuedIntegrity(attemptId).catch(() => {});
    const data = await submitAttempt(attemptId);
    finish(data);
  }, [attempt?.paper?.skill, attemptId, finish, flushAnswers, flushEssay]);

  const runPendingSubmit = useCallback(async () => {
    if (!submitPendingRef.current || deliveringRef.current || submittedRef.current) return;
    deliveringRef.current = true;
    try {
      await deliverSubmit();
    } catch (err) {
      try {
        if (isClosedError(err)) await lateSyncAndFinish();
        else if (!isNetworkError(err) && !isServerError(err)) {
          // A real refusal: stop waiting and let the student see why.
          submitPendingRef.current = false;
          setSubmitPending(false);
          journalRef.current?.cancelSubmit();
          setSaveStatus(err instanceof Error ? err.message : 'Submit failed');
        }
        // network, or the server briefly failing (5xx): stay pending; the next tick (or the
        // connection coming back) tries again
      } catch {
        /* still offline */
      }
    } finally {
      deliveringRef.current = false;
    }
  }, [deliverSubmit, lateSyncAndFinish]);

  const beginPendingSubmit = useCallback(() => {
    if (submitPendingRef.current) return;
    submitPendingRef.current = true;
    setSubmitPending(true);
    if (!submitTimerRef.current) {
      submitTimerRef.current = setInterval(() => void runPendingSubmit(), SUBMIT_RETRY_MS);
    }
  }, [runPendingSubmit]);

  useEffect(() => {
    beginPendingSubmitRef.current = beginPendingSubmit;
  }, [beginPendingSubmit]);

  useEffect(() => {
    function onOnline() {
      onlineRef.current = true;
      setSaveStatus('Back online — saving…');
      void flushAnswers();
      void flushEssay();
      beatRef.current();
      void replayQueuedIntegrity(attemptId);
      void runPendingSubmit();
    }
    function onOffline() {
      onlineRef.current = false;
      setConnectionLost(true);
      setSaveStatus(OFFLINE_STATUS);
    }
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    onlineRef.current = navigator.onLine;
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [attemptId, flushAnswers, flushEssay, runPendingSubmit]);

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
        serverClock.reset(); // a new page load starts from the device clock until the server answers
        pruneJournals(); // copies of sittings that ended some other way
        const journal = openJournal(attemptId);
        journalRef.current = journal;
        let shown = data;
        if (data.status !== 'in_progress') {
          // Finished: a leftover local copy has nothing more to say.
          journal.clear();
          clearQueuedIntegrity(attemptId);
          setResult(resultOf(data));
        } else {
          // A quick reload (or a crash): what was written but not yet sent comes back, and goes out.
          const unsentAnswers = journal.unsentAnswers();
          const unsentEssays = journal.unsentEssays();
          if (unsentAnswers.length || unsentEssays.length) {
            shown = {
              ...data,
              answers: { ...(data.answers ?? {}), ...Object.fromEntries(unsentAnswers.map((a) => [a.questionId, a.studentAnswer])) },
              ...(unsentEssays.length
                ? { essays: { ...(data.essays ?? { task1: '', task2: '' }), ...Object.fromEntries(unsentEssays.map((e) => [e.taskType, e.essayText])) } }
                : {}),
            };
            flushTimerRef.current = setTimeout(() => flushAllRef.current(), 800);
          }
          if (journal.submitRequested()) beginPendingSubmitRef.current();
        }
        setAttempt(shown);
        setMockAssignmentId(data.mockAssignmentId ?? null);
        setDeadline(data.serverDeadline);
        refreshUnsent();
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
  }, [attemptId, refreshUnsent, router]);

  useEffect(() => {
    if (!attemptId || result || attempt?.status !== 'in_progress') return undefined;
    const id = setInterval(async () => {
      try {
        const remaining = await getAttemptRemaining(attemptId);
        noteServerTime(remaining.serverNow);
        noteReachable();
        setDeadline(remaining.serverDeadline);
        if (remaining.status !== 'in_progress' && !submitPendingRef.current) {
          const data = await getAttempt(attemptId);
          setAttempt(data);
          setResult(resultOf(data));
        }
      } catch (err) {
        noteFailure(err);
      }
    }, 15000);
    return () => clearInterval(id);
  }, [attemptId, attempt?.status, result, noteServerTime, noteReachable, noteFailure]);

  useEffect(() => {
    if (!attemptId || result || attempt?.status !== 'in_progress') return undefined;
    const beat = () =>
      void heartbeatAttempt(attemptId)
        .then((reply) => {
          noteServerTime(reply?.serverNow);
          noteReachable();
        })
        .catch((err) => noteFailure(err));
    beatRef.current = beat;
    beat();
    const id = setInterval(beat, 20_000);

    // pagehide fires only when the page is really going away (not when the student cancels the
    // "leave site?" prompt, which beforeunload does), so it is the one that ends the sitting. A sitting
    // that ends this way keeps nothing on the device.
    function onPageHide() {
      if (submittedRef.current || leftRef.current) return;
      leftRef.current = true;
      beaconLeaveAttempt(attemptId);
      journalRef.current?.clear();
      clearQueuedIntegrity(attemptId);
    }
    window.addEventListener('pagehide', onPageHide);

    return () => {
      clearInterval(id);
      window.removeEventListener('pagehide', onPageHide);
      if (submittedRef.current || leftRef.current) return;
      if (leaveTimerRef.current) clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = setTimeout(() => {
        if (leftRef.current) return;
        leftRef.current = true;
        beaconLeaveAttempt(attemptId);
        journalRef.current?.clear();
        clearQueuedIntegrity(attemptId);
      }, 750);
    };
  }, [attemptId, attempt?.status, result, noteServerTime, noteReachable, noteFailure]);

  useEffect(() => {
    if (leaveTimerRef.current) {
      clearTimeout(leaveTimerRef.current);
      leaveTimerRef.current = null;
    }
  }, [attemptId]);

  // Leaving by mistake ends the sitting, so ask first. A refresh button or a closed tab can only get the
  // browser's own plain prompt; the Back button and F5 / Ctrl+R get our box with the full explanation.
  const sittingActive = Boolean(attemptId) && attempt?.status === 'in_progress' && !result;
  const inMockSitting = Boolean(attempt?.mockTestId);
  const mockPaperEnded =
    inMockSitting &&
    !submitPending &&
    Boolean(result || attempt?.status === 'submitted' || attempt?.status === 'auto_submitted');
  // The paper is over: on to the mock's page, which lists the papers and starts the next one.
  useEffect(() => {
    if (mockPaperEnded && mockAssignmentId) router.replace(`/student/mocks/${mockAssignmentId}`);
  }, [mockPaperEnded, mockAssignmentId, router]);
  useEffect(() => {
    if (!sittingActive) return undefined;

    // A mock paper is sat until its clock runs out: there is no leaving it, so the student is told so
    // instead of being offered a way out.
    function askToLeave() {
      if (inMockSitting) {
        setMockStayNote(true);
        return;
      }
      setLeaveOpen(true);
    }
    function onBeforeUnload(event) {
      if (submittedRef.current || leftRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    function onKeyDown(event) {
      const reload = event.key === 'F5' || ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'r');
      if (!reload) return;
      event.preventDefault();
      askToLeave();
    }
    // One extra history entry sits on top of the exam, so Back lands on the exam itself (and we can ask)
    // instead of on the previous page.
    function holdHistory() {
      try {
        window.history.pushState({ examGuard: true }, '', window.location.href);
      } catch {
        /* history unavailable */
      }
    }
    function onPopState() {
      if (submittedRef.current || leftRef.current) return;
      holdHistory();
      askToLeave();
    }

    holdHistory();
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('popstate', onPopState);
    };
  }, [sittingActive, inMockSitting]);

  const confirmLeave = () => {
    leftRef.current = true;
    setLeaveOpen(false);
    beaconLeaveAttempt(attemptId);
    journalRef.current?.clear();
    clearQueuedIntegrity(attemptId);
    setUnsentCount(0);
    router.replace('/student');
  };

  useEffect(
    () => () => {
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
      if (submitTimerRef.current) clearInterval(submitTimerRef.current);
    },
    [],
  );

  const handleAnswerChange = (questionId, value) => {
    // On this device first, whatever the network is doing; then sent shortly after.
    journalRef.current?.recordAnswer(questionId, value, serverClock.now());
    refreshUnsent();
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
    journalRef.current?.recordEssay(taskType, essayText, wordCount, serverClock.now());
    refreshUnsent();
    if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    flushTimerRef.current = setTimeout(() => {
      void flushEssay();
    }, 800);
  };

  const handleSubmit = async () => {
    if (!attemptId) return;
    journalRef.current?.requestSubmit(serverClock.now());
    try {
      await deliverSubmit();
    } catch (err) {
      if (isClosedError(err)) {
        // The timer already closed it while we were offline: give the server what was captured.
        try {
          await lateSyncAndFinish();
        } catch (inner) {
          if (!isNetworkError(inner)) throw inner;
          beginPendingSubmit();
          return SUBMIT_PENDING;
        }
        return;
      }
      if (isNetworkError(err)) {
        // No connection: the submit is kept on this device and delivered when it returns. The exam
        // locks (nothing more can be written) and the student is told to keep the page open.
        beginPendingSubmit();
        return SUBMIT_PENDING;
      }
      journalRef.current?.cancelSubmit();
      throw err;
    }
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

  // A paper of a mock: say it is submitted and nothing more. Results are released together later.
  if (mockPaperEnded) {
    if (mockAssignmentId) {
      return (
        <div data-testid="mock-continue" style={{ padding: 48, textAlign: 'center', fontFamily: 'Georgia, Times New Roman, serif' }}>
          Taking you back to your mock…
        </div>
      );
    }
    return (
      <MockSubmittedNotice
        autoSubmitted={attempt.status === 'auto_submitted'}
        skill={attempt.paper?.skill ?? ''}
      />
    );
  }

  // A paper whose published questions no longer match its content cannot keep
  // some answers. That used to be silent; say so, so it is reported and fixed
  // instead of quietly costing the student marks.
  const shownStatus = someAnswersUnsavable
    ? `${saveStatus ? `${saveStatus} · ` : ''}Some answers on this paper cannot be saved. Please tell your invigilator.`
    : saveStatus;

  const paper = attempt.paper;
  const locked = attempt.status !== 'in_progress' || Boolean(result) || submitPending;
  const writing = isWritingSkill(paper.skill);

  const unsafeToLeave = submitPending || unsentCount > 0;
  const overlays = (
    <>
      {mockStayNote ? (
        <div
          data-testid="mock-stay-note"
          role="alert"
          style={{
            position: 'fixed', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 100002,
            background: '#1f2328', color: '#fff', padding: '10px 16px', borderRadius: 8,
            fontFamily: 'system-ui, sans-serif', fontSize: 14, display: 'flex', gap: 12, alignItems: 'center',
          }}
        >
          <span>You cannot leave a mock paper. It ends when the timer runs out.</span>
          <button type="button" onClick={() => setMockStayNote(false)} style={{ cursor: 'pointer', color: '#fff', background: 'transparent', border: '1px solid #fff', borderRadius: 4, padding: '2px 8px' }}>
            OK
          </button>
        </div>
      ) : null}
      {leaveOpen && !result ? (
        <div
          data-testid="leave-confirm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="leave-confirm-title"
          style={{
            position: 'fixed', inset: 0, zIndex: 100002, display: 'grid', placeItems: 'center',
            background: 'rgba(0,0,0,0.45)', fontFamily: 'system-ui, sans-serif', padding: 24,
          }}
        >
          <div style={{ background: '#fff', borderRadius: 12, maxWidth: 480, padding: 24, boxShadow: '0 12px 40px rgba(0,0,0,0.25)' }}>
            <h2 id="leave-confirm-title" style={{ fontSize: 20, marginBottom: 10 }}>Leave this exam?</h2>
            <p style={{ color: '#444', lineHeight: 1.5 }}>
              If you leave now, your sitting ends and the answers saved on this device are deleted. To
              finish properly, use Submit instead.
            </p>
            {unsafeToLeave ? (
              <p style={{ color: '#9a3b00', lineHeight: 1.5, marginTop: 10, fontWeight: 600 }}>
                Some of your answers have not reached the server yet. If you leave, they will be lost.
              </p>
            ) : null}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
              <button
                type="button"
                autoFocus
                onClick={() => setLeaveOpen(false)}
                style={{ padding: '10px 16px', cursor: 'pointer', fontWeight: 600 }}
              >
                Stay in the exam
              </button>
              <button
                type="button"
                onClick={confirmLeave}
                style={{ padding: '10px 16px', cursor: 'pointer', color: '#a30000' }}
              >
                Leave and end my sitting
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {connectionLost && !result ? (
        <div
          data-testid="connection-banner"
          role="status"
          style={{
            position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100000, padding: '8px 16px',
            background: '#fff4e5', borderBottom: '1px solid #f0b36b', color: '#7a4a00',
            fontSize: 13, textAlign: 'center', fontFamily: 'system-ui, sans-serif',
          }}
        >
          <strong>Connection lost.</strong> Keep working: your answers are saved on this device
          {unsentCount ? ` (${unsentCount} waiting)` : ''} and will be sent automatically when you are back online.
        </div>
      ) : null}
      {submitPending && !result ? (
        <div
          data-testid="submit-pending"
          role="alertdialog"
          style={{
            position: 'fixed', inset: 0, zIndex: 100001, display: 'grid', placeItems: 'center',
            background: 'rgba(255,255,255,0.97)', fontFamily: 'system-ui, sans-serif', padding: 24, textAlign: 'center',
          }}
        >
          <div style={{ maxWidth: 520 }}>
            <h1 style={{ fontSize: 22, marginBottom: 12 }}>Your answers are saved</h1>
            <p style={{ color: '#444', lineHeight: 1.5 }}>
              There is no connection right now. Your answers are saved on this device and will be sent
              automatically as soon as you are back online. Please keep this page open.
            </p>
            <p style={{ color: '#777', marginTop: 12, fontSize: 13 }}>
              {unsentCount ? `${unsentCount} waiting to be sent…` : 'Sending…'}
            </p>
          </div>
        </div>
      ) : null}
    </>
  );

  if (writing) {
    return (
      <>
        {overlays}
        <WritingCbtLayout
          attemptId={attemptId}
          paperTitle={paper.title}
          writingPrompts={paper.writingPrompts ?? (paper.writingPrompt ? [paper.writingPrompt] : [])}
          initialEssays={attempt.essays ?? { task1: attempt.essayText || '', task2: '' }}
          serverDeadline={deadline || attempt.serverDeadline}
          getNow={serverClock.now}
          onEssayChange={locked ? null : handleEssayChange}
          onBeforeTaskChange={locked ? null : handleBeforeTaskChange}
          onSubmitAttempt={locked ? null : handleSubmit}
          manualSubmit={!inMockSitting}
          onRetake={handleRetake}
          saveStatus={shownStatus}
          result={result}
          readOnly={locked}
        />
      </>
    );
  }

  return (
    <>
      {overlays}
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
        serverDeadline={deadline || attempt.serverDeadline}
        getNow={serverClock.now}
        startedAt={attempt.startedAt}
        submittedAt={attempt.submittedAt || result?.submittedAt}
        onAnswerChange={locked ? null : handleAnswerChange}
        onSubmitAttempt={locked ? null : handleSubmit}
        manualSubmit={!inMockSitting}
        onRetake={handleRetake}
        saveStatus={shownStatus}
        result={result}
        readOnly={locked}
        showTranscript={locked && paper.skill === 'listening'}
      />
    </>
  );
}
