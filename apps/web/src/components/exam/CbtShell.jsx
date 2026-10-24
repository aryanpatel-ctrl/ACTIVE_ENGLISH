'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getAnswerSheetSlots, cmsBlocksToQuestions } from '@ielts/shared';
import { ArrowLeftRight, Menu, Maximize, Minimize } from 'lucide-react';
import { getStoredAuth } from '@/lib/auth-client';
import QuestionRenderer from '@/components/exam/shell/QuestionRenderer';
import Instructions from '@/components/exam/shared/Instructions';
import PartAudioPlayer from '../listening/player/PartAudioPlayer';
import OptionsOverlay from '@/components/exam/shell/OptionsOverlay';
import SelectionPopover from '@/components/exam/shell/SelectionPopover';
import ExamResultsOverlay from '@/components/exam/shell/ExamResultsOverlay';
import ExamFooter from '@/components/exam/shell/ExamFooter';
import SubmitConfirmDialog from '@/components/exam/shell/SubmitConfirmDialog';
import TimerAnnouncer from '@/components/exam/shell/TimerAnnouncer';
import '@/components/exam/shell/styles/ielts-cbt.css';
import '@/components/exam/shell/styles/ielts-cbt-app.css';
import '@/components/exam/shell/styles/accessibility.css';
import { sanitizeHtml } from '@/lib/sanitize-html';
import {
  passageToHtml,
  lightMarkdownToHtml,
  formatTimer,
  slotAnswered,
  headingForPayload,
  buildQuestionBlocks,
  blockHeading,
} from './shell-helpers';

const GRACE_SECONDS = 60;

export default function CbtShell({
  paperTitle,
  sections = [],
  questions = [],
  readOnly = false,
  durationMinutes = 60,
  exitHref = '/admin/papers',
  exitLabel = 'Exit preview',
  initialAnswers = null,
  serverDeadline = null,
  // "What time is it?" for the countdown. The attempt page passes the server clock, which setting the device
  // clock back cannot move (plan 2.3); without it the device clock is used.
  getNow = Date.now,
  onAnswerChange = null,
  onSubmitAttempt = null,
  onRetake = null,
  saveStatus = null,
  result = null,
  skill = 'reading',
  showTranscript = false,
  startedAt = null,
  submittedAt = null,
}) {
  const [showOptions, setShowOptions] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [showReview, setShowReview] = useState(true);
  const [prevResult, setPrevResult] = useState(result);
  if (result !== prevResult) {
    setPrevResult(result);
    if (result) {
      setShowReview(true);
    }
  }

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullScreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };
  const [theme, setTheme] = useState("default");
  const [textSize, setTextSize] = useState("regular");

  // Reading always shows the passage beside the questions — the passage is the
  // exam. Listening has nothing to read during the sitting, so its left column
  // exists only to show the transcript on review.
  const hasLeftColumn = skill === 'listening' ? showTranscript : true;

  const orderedSections = useMemo(
    () => [...sections].sort((a, b) => a.orderIndex - b.orderIndex),
    [sections],
  );

  const orderedQuestions = useMemo(
    () => [...questions].sort((a, b) => a.orderIndex - b.orderIndex),
    [questions],
  );

  const parts = useMemo(() => {
    let globalStartNumber = 1;
    return orderedSections.map((section, idx) => {
      const partNumber = section.orderIndex || idx + 1;
      const partQuestions = orderedQuestions.filter((q) => q.sectionId === section.id);
      const qs =
        partQuestions.length > 0
          ? partQuestions
          : orderedQuestions.filter((_, i) => {
              const third =
                Math.ceil(orderedQuestions.length / orderedSections.length) || 1;
              return Math.floor(i / third) === idx;
            });

      // CMS-authored parts carry their questions as blocks, and the conversion
      // is what turns {{q1}} placeholders in the passage into drop zones and a
      // matching-headings block into a drag-and-drop bank. Without it the
      // placeholders render as literal text and headings fall back to a static
      // grid, so this must run for every skill, not just reading.
      let liveQs = [...qs];
      const liveBlocks = section.cmsPassage?.blocks || section.cmsListeningPart?.blocks;

      if (Array.isArray(liveBlocks) && liveBlocks.length > 0) {
        try {
          const passageHtml =
            section.cmsPassage?.htmlContent || section.cmsListeningPart?.transcript || '';
          const dynamicQuestions = cmsBlocksToQuestions(liveBlocks, partNumber, {
            startNumber: globalStartNumber,
            renumber: true,
            passageHtml,
          });

          // Map entirely from the dynamic questions so newly authored ones appear.
          liveQs = dynamicQuestions.map((dq) => {
            const existingQ = qs.find((q) => q.orderIndex === dq.number);
            const exPayload = existingQ?.question?.payload || {};
            return {
              questionId: existingQ ? existingQ.questionId : `fake-live-${dq.number}`,
              orderIndex: dq.number,
              sectionId: section.id,
              question: {
                ...(existingQ?.question || {}),
                questionType: dq.questionType || existingQ?.question?.questionType,
                payload: {
                  ...dq.payload,
                  ...(!dq.payload.image_urls && exPayload.image_urls
                    ? { image_urls: exPayload.image_urls }
                    : {}),
                  ...(!dq.payload.image_url && exPayload.image_url
                    ? { image_url: exPayload.image_url }
                    : {}),
                  ...(exPayload.instructions &&
                     (!dq.payload.instructions ||
                      dq.payload.instructions.startsWith('Complete the notes/sentences below.'))
                    ? { instructions: exPayload.instructions }
                    : {}),
                },
              },
            };
          });

          // eslint-disable-next-line react-hooks/immutability -- running total across parts while numbering questions
          globalStartNumber += dynamicQuestions.reduce((sum, q) => sum + q.numbers.length, 0);
        } catch {
          globalStartNumber += qs.length;
        }
      } else {
        globalStartNumber += qs.length;
      }

      return { section, partNumber, questions: liveQs };
    });
  }, [orderedSections, orderedQuestions]);

  /** Flat answer-sheet slots for the bottom palette. */
  const paletteSlots = useMemo(() => {
    const slots = [];
    parts.forEach((part, partIndex) => {
      for (const item of part.questions) {
        const payload = item.question.payload;
        const fromPayload = getAnswerSheetSlots(payload);
        const ids = fromPayload.length ? fromPayload : [String(item.orderIndex)];
        for (const id of ids) {
          slots.push({
            id: String(id),
            number: Number(id) || item.orderIndex,
            questionId: item.questionId,
            payload,
            partNumber: part.partNumber,
            partIndex,
          });
        }
      }
    });
    return slots.sort((a, b) => a.number - b.number);
  }, [parts]);

  const [activePartIndex, setActivePartIndex] = useState(0);
  const [playingAudioIndex, setPlayingAudioIndex] = useState(0);
  const audioRef = useRef(null);
  const [audioDurations, setAudioDurations] = useState({});
  const [currentAudioTime, setCurrentAudioTime] = useState(0);
  // '' = fine, 'blocked' = the browser would not start it by itself, 'error' = it failed to load.
  const [audioProblem, setAudioProblem] = useState('');
  const [gracePeriodStart, setGracePeriodStart] = useState(null);
  const [graceRemaining, setGraceRemaining] = useState(GRACE_SECONDS);
  


  


  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- tracked for the exam-shell refactor
    setPassageWidthPct(50);
  }, [activePartIndex]);
  const [answers, setAnswers] = useState(() => initialAnswers || {});
  const [focusMode, setFocusMode] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(() => {
    if (serverDeadline) {
      return Math.max(
        0,
        Math.ceil((new Date(serverDeadline).getTime() - getNow()) / 1000),
      );
    }
    return durationMinutes * 60;
  });
  const [passageWidthPct, setPassageWidthPct] = useState(50);
  const [locallySubmitted, setSubmitted] = useState(false);
  // A result arriving after mount means the sitting is over; derive it rather
  // than syncing it back through an effect.
  const submitted = locallySubmitted || Boolean(result);
  // Is the student actively taking the test (not reviewing)
  const isTesting = !readOnly && !submitted;
  const [submitting, setSubmitting] = useState(false);

  // The audio element is hidden and starts by itself. If the browser refuses to
  // start it (autoplay policies), or the file will not load, the student got
  // silence with no way to tell why or to fix it. Surface both, with a button.
  const playingAudioUrl =
    parts[playingAudioIndex]?.section?.cmsListeningPart?.audioUrl ||
    parts[playingAudioIndex]?.section?.audioUrl;
  useEffect(() => {
    if (skill !== 'listening' || !isTesting || !playingAudioUrl) return;
    const el = audioRef.current;
    if (!el || typeof el.play !== 'function') return;
    let result;
    try {
      result = el.play();
    } catch {
      return;
    }
    result?.catch?.((err) => {
      if (err?.name === 'NotAllowedError') setAudioProblem('blocked');
    });
  }, [skill, isTesting, playingAudioUrl]);

  const retryAudio = () => {
    const el = audioRef.current;
    if (!el) return;
    if (audioProblem === 'error') el.load?.();
    let result;
    try {
      result = el.play();
    } catch {
      setAudioProblem('error');
      return;
    }
    result?.then?.(() => setAudioProblem('')).catch?.(() => setAudioProblem('error'));
  };
  // Both automatic submits (the reading deadline and the listening grace period)
  // share this: the effects depend on callbacks and answers that change on every
  // render, so without it each re-render could start another submit.
  const autoSubmitStartedRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // The interval owns the clock reading. Render then just displays state, which
  // keeps it pure, and the value stays wall-clock accurate rather than drifting
  // the way a plain decrement would.
  useEffect(() => {
    if (!gracePeriodStart || submitted) return undefined;
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - gracePeriodStart) / 1000);
      setGraceRemaining(Math.max(0, GRACE_SECONDS - elapsed));
    }, 1000);
    return () => clearInterval(id);
  }, [gracePeriodStart, submitted]);
  
  useEffect(() => {
    if (isTesting && gracePeriodStart) {
      const elapsedGrace = Math.floor((Date.now() - gracePeriodStart) / 1000);
      const remainingGrace = Math.max(0, GRACE_SECONDS - elapsedGrace);
      if (remainingGrace <= 0 && !submitted && !autoSubmitStartedRef.current) {
        autoSubmitStartedRef.current = true;
        if (typeof onSubmitAttempt === 'function') {
          // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch / prop sync, tracked for the exam-shell refactor
          setSubmitting(true);
          // Lock the exam only if the submit really worked. Locking it after a
          // failure (offline, server error) left the student unable to act on an
          // attempt that was still open on the server.
          Promise.resolve()
            .then(() => onSubmitAttempt({ answers }))
            .then(() => {
              if (mountedRef.current) setSubmitted(true);
            })
            .catch(() => undefined)
            .finally(() => {
              if (mountedRef.current) setSubmitting(false);
            });
        } else {
          setSubmitted(true);
        }
      }
    }
  }, [isTesting, gracePeriodStart, graceRemaining, submitted, onSubmitAttempt, answers]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Deliberately an effect, not a lazy initialiser. getStoredAuth() reads
  // localStorage, which does not exist during SSR, so reading it while
  // rendering makes the server emit "Candidate" and the client emit the real
  // name — a hydration mismatch. Rendering the placeholder on both sides and
  // filling it in after mount is the correct shape here.
  const [candidateName, setCandidateName] = useState('Candidate');
  useEffect(() => {
    const user = getStoredAuth()?.user;
    if (user?.fullName || user?.email) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only value; see above
      setCandidateName(user.fullName || user.email);
    }
  }, []);
  const contentRef = useRef(null);
  const transcriptsRef = useRef(null);
  const questionsPaneRef = useRef(null);

  // Saved answers arrive once the attempt fetch resolves. Adjusting during
  // render re-renders before paint, so the student never sees a frame of the
  // blank paper the way the effect version could.
  const [seenInitialAnswers, setSeenInitialAnswers] = useState(initialAnswers);
  if (initialAnswers !== seenInitialAnswers) {
    setSeenInitialAnswers(initialAnswers);
    if (initialAnswers && typeof initialAnswers === 'object') {
      setAnswers(initialAnswers);
    }
  }

  const activePart = parts[activePartIndex] || null;
  const canGoPrevPart = activePartIndex > 0;
  const canGoNextPart = activePartIndex < parts.length - 1;

  const answeredCount = paletteSlots.filter((slot) =>
    slotAnswered(answers[slot.questionId], slot.id, slot.payload),
  ).length;

  const [retaking, setRetaking] = useState(false);

  const handleRetake = async () => {
    if (!onRetake || retaking) return;
    setRetaking(true);
    try {
      await onRetake();
      setShowReview(false);
    } catch {
      setRetaking(false);
    }
  };

  const goToPart = (idx) => {
    if (idx < 0 || idx >= parts.length) return;
    setActivePartIndex(idx);
    if (transcriptsRef.current) transcriptsRef.current.scrollTop = 0;
    if (questionsPaneRef.current) questionsPaneRef.current.scrollTop = 0;
  };

  const scrollToSlot = (slotId) => {
    const el = document.getElementById(`ielts-reading-question-number-${slotId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const goToSlot = (slot) => {
    if (slot.partIndex !== activePartIndex) goToPart(slot.partIndex);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => scrollToSlot(slot.id));
    });
  };

  const setAnswer = (questionId, value) => {
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: value };
      return next;
    });
    if (typeof onAnswerChange === 'function') {
      onAnswerChange(questionId, value);
    }
  };

  const handleSubmit = () => {
    if (readOnly || submitted || submitting) return;
    setConfirmOpen(true);
  };

  const confirmSubmit = async () => {
    if (readOnly || submitted || submitting) return;
    setConfirmOpen(false);

    if (typeof onSubmitAttempt === 'function') {
      setSubmitting(true);
      try {
        await onSubmitAttempt(answers);
        setSubmitted(true);
        setShowReview(true);
      } catch (err) {
        window.alert(err instanceof Error ? err.message : 'Submit failed');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitted(true);
    setShowReview(true);
  };

  useEffect(() => {
    const id = setInterval(() => {
      if (serverDeadline) {
        const left = Math.max(
          0,
          Math.ceil((new Date(serverDeadline).getTime() - getNow()) / 1000),
        );
        setSecondsLeft(left);
        return;
      }
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [serverDeadline, getNow]);

  useEffect(() => {
    if (skill === 'listening' && isTesting) return; // Let the audio handle auto-submission
    if (!serverDeadline || readOnly || submitted) return;
    if (secondsLeft > 0) return;
    if (typeof onSubmitAttempt !== 'function') return;
    if (autoSubmitStartedRef.current) return;
    autoSubmitStartedRef.current = true;
    setSubmitting(true);
    Promise.resolve()
      .then(() => onSubmitAttempt(answers))
      .then(() => {
        if (mountedRef.current) setSubmitted(true);
      })
      .catch(() => {
        // server auto-submit / poll will reconcile
      })
      .finally(() => {
        if (mountedRef.current) setSubmitting(false);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberate: rebinding here would reset exam state
  }, [secondsLeft, serverDeadline, readOnly, submitted, onSubmitAttempt, answers]);

  useEffect(() => {
    function onMove(e) {
      if (!contentRef.current?.dataset.resizing) return;
      const rect = contentRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      setPassageWidthPct(Math.min(70, Math.max(30, (x / rect.width) * 100)));
    }
    function onUp() {
      if (contentRef.current) delete contentRef.current.dataset.resizing;
    }
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  return (
    <div
      className={`ielts-reading-test-container ielts-cbt-app${
        focusMode ? ' ielts-cbt-focus' : ''
      }`}
      data-theme={theme !== "default" ? theme : undefined}
      data-text-size={textSize !== "regular" ? textSize : undefined}
    >
      <header 
        className="ielts-reading-site-header"
        id="cms-exam-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: '100%',
          padding: '5px',
          backgroundColor: secondsLeft <= 60 && secondsLeft > 0 && !submitted ? '#ffcccc' : 'white',
          borderBottom: '2px solid #e4e4e4',
          transition: 'background-color 0.3s ease',
          zIndex: 100,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <div
            style={{
              fontSize: '26px',
              fontWeight: 700,
              color: '#C86D3B',
              fontFamily: 'var(--font-quicksand), var(--ielts-cbt-font, sans-serif)',
              letterSpacing: '0.2px',
              marginLeft: '7px',
            }}
          >
            ieltsedge
          </div>
          <div style={{ marginLeft: '24px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontWeight: 'bold', fontSize: '12px' }}>{candidateName}</div>
            <div className="archive-exam-timer" role="timer" aria-label="Time remaining" style={{ fontSize: '12px', fontWeight: 'normal' }}>
              <strong id="archive-timer-text" style={{ fontWeight: 'normal' }}>
                {(() => {
                  // Listening runs to the audio, not to a fixed clock: the
                  // remaining time is every part's recording plus the grace
                  // minute, which is why it reads 1:00 until the audio loads.
                  // Reading and writing run to the server deadline.
                  if (isTesting && skill === 'listening') {
                    if (gracePeriodStart) {
                      return formatTimer(graceRemaining);
                    } else {
                      const totalAudioTime = parts.reduce((sum, _, idx) => sum + (audioDurations[idx] || 0), 0) + 60; // Include 60s grace
                      const previousAudioTime = parts.slice(0, playingAudioIndex).reduce((sum, _, idx) => sum + (audioDurations[idx] || 0), 0);
                      const remaining = Math.max(0, Math.floor(totalAudioTime - (previousAudioTime + currentAudioTime)));
                      return formatTimer(remaining);
                    }
                  }
                  return formatTimer(secondsLeft);
                })()}
              </strong>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', marginRight: '10px', gap: '16px' }}>
          {saveStatus ? (
            <span style={{ fontSize: '13px', color: '#555', fontWeight: '500' }}>{saveStatus}</span>
          ) : null}
          <button
            type="button"
            style={{ cursor: 'pointer', color: '#333', display: 'flex', alignItems: 'center', background: 'none', border: 'none', padding: '4px' }}
            onClick={toggleFullScreen}
            title="Toggle Full Screen"
            aria-label={isFullScreen ? 'Leave full screen' : 'Enter full screen'}
          >
            {isFullScreen ? <Minimize size={20} aria-hidden="true" /> : <Maximize size={20} aria-hidden="true" />}
          </button>
          <button
            type="button"
            style={{ cursor: 'pointer', color: '#333', display: 'flex', alignItems: 'center', background: 'none', border: 'none', padding: '4px' }}
            onClick={() => setShowOptions(true)}
            aria-label="Options: contrast and text size"
            aria-haspopup="dialog"
          >
            <Menu size={24} aria-hidden="true" />
          </button>
        </div>
      </header>
      <TimerAnnouncer secondsLeft={secondsLeft} active={isTesting && skill !== 'listening' && !submitted} />

      {skill === 'listening' && isTesting && audioProblem ? (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            padding: '10px 16px',
            background: '#fff4cc',
            borderBottom: '1px solid #e6c200',
            fontSize: 15,
          }}
        >
          <span>
            {audioProblem === 'blocked'
              ? 'The audio has not started. Press Play to begin.'
              : 'The audio could not be loaded.'}
          </span>
          <button
            type="button"
            onClick={retryAudio}
            style={{ padding: '4px 14px', cursor: 'pointer', fontWeight: 600 }}
          >
            {audioProblem === 'blocked' ? 'Play audio' : 'Try again'}
          </button>
        </div>
      ) : null}

      <div
        className="ielts-reading-page-content"
        ref={contentRef}
        style={{ gridTemplateColumns: hasLeftColumn ? `${passageWidthPct}% 18px auto` : '100%' }}
      >
        {/* Hidden continuous audio player and metadata pre-loaders for active test mode */}
      {isTesting && (
        <div style={{ display: 'none' }}>
          {parts.map((part, idx) => (
            <audio
              key={part.section.id || idx}
              preload={idx === playingAudioIndex + 1 ? 'auto' : 'metadata'}
              src={part.section?.cmsListeningPart?.audioUrl || part.section?.audioUrl}
              onLoadedMetadata={(e) => {
                setAudioDurations(prev => ({ ...prev, [idx]: e.target.duration }));
              }}
            />
          ))}
          
          {parts[playingAudioIndex] && (
            <audio
              key={parts[playingAudioIndex].section?.cmsListeningPart?.audioUrl || parts[playingAudioIndex].section?.audioUrl}
              ref={audioRef}
              src={parts[playingAudioIndex].section?.cmsListeningPart?.audioUrl || parts[playingAudioIndex].section?.audioUrl}
              autoPlay
              onPlaying={() => setAudioProblem('')}
              onError={() => setAudioProblem('error')}
              onTimeUpdate={(e) => setCurrentAudioTime(e.target.currentTime)}
              onEnded={() => {
                if (playingAudioIndex < parts.length - 1) {
                  setPlayingAudioIndex(playingAudioIndex + 1);
                  setActivePartIndex(playingAudioIndex + 1); // Auto-advance the screen to the next part
                } else {
                  // Last part finished! Start the 1-minute grace period.
                  setGracePeriodStart(Date.now());
                }
              }}
            />
          )}
        </div>
      )}

        <div className="ielts-reading-part-announcement-container" style={{ margin: '20px 20px 5px' }}>
          {parts.map((part, idx) => {
            const partSlots = paletteSlots.filter((s) => s.partNumber === part.partNumber);
            const range =
              partSlots.length > 0
                ? skill === 'listening'
                  ? `Listen and answer questions ${partSlots[0].number}-${
                      partSlots[partSlots.length - 1].number
                    }`
                  : `Read the text and answer questions ${partSlots[0].number}-${
                      partSlots[partSlots.length - 1].number
                    }`
                : skill === 'listening'
                  ? 'Listen and answer the questions'
                  : 'Read the text and answer the questions';
            return (
              <div
                key={part.section.id || part.partNumber}
                className={`ielts-reading-part-announcement${
                  idx === activePartIndex ? ' current' : ''
                }`}
              >
                <strong>Part {part.partNumber}</strong>
                <div className="ielts-reading-part-question-count">{range}</div>
                {idx === activePartIndex && !hasLeftColumn && !isTesting && (
                  <div style={{ marginTop: '16px' }}>
                    <PartAudioPlayer
                      src={part?.section?.cmsListeningPart?.audioUrl || part?.section?.audioUrl}
                      title={part?.section?.cmsListeningPart?.title || part?.section?.title}
                      partNumber={part?.partNumber || 1}
                      disabled={readOnly || submitted}
                      hasNextPart={canGoNextPart}
                      onRequestNextPart={() => goToPart(activePartIndex + 1)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {hasLeftColumn && (
          <div className="ielts-reading-test-transcripts" ref={transcriptsRef}>
          <div className="test-content">
            {skill === 'listening' ? (
              <div className="ielts-reading-transcript current">
                {!isTesting && (
                  <PartAudioPlayer
                  src={activePart?.section?.cmsListeningPart?.audioUrl || activePart?.section?.audioUrl}
                  title={activePart?.section?.title}
                  partNumber={activePart?.partNumber || 1}
                  disabled={readOnly || submitted}
                  hasNextPart={canGoNextPart}
                  onRequestNextPart={() => goToPart(activePartIndex + 1)}
                />
                )}
                {showTranscript && activePart?.section?.transcriptText ? (
                  <div className="ielts-listening-transcript">
                    <p className="ielts-reading-passage-subhead">
                      <strong>Transcript (review)</strong>
                    </p>
                    {String(activePart.section.transcriptText)
                      .split(/\n+/)
                      .map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                  </div>
                ) : null}
              </div>
            ) : (
              parts.map((part, idx) => {
                // One renderer for every passage. This used to splice its own
                // paragraphs inline, which flattened single newlines and so
                // could never render the data tables some passages carry.
                const source =
                  part.section.cmsPassage?.htmlContent ||
                  part.section.cms_passage?.html_content ||
                  part.section.cms_html_content ||
                  part.section.passageText ||
                  part.section.passageHtml ||
                  '';
                let html = passageToHtml(source);
                // Matching-headings turns {{qN}} in the passage into drop
                // zones. Only the reading shell ever had this; it was lost
                // when this component was based on the listening copy.
                const headingsQuestion = part.questions?.find(q => q.question.questionType === 'matching_headings')?.question;
                if (headingsQuestion && html) {
                  const groupId = `cms-${(headingsQuestion.payload.blanks || []).map((b) => b.id).join('-') || 'summary'}`;
                  
                  // If passage HTML does not have placeholders yet, inject them above paragraphs
                  if (!/\{\{q?\d+\}\}/i.test(html) && Array.isArray(headingsQuestion.payload.blanks) && headingsQuestion.payload.blanks.length > 0) {
                    const hb = part.section.cmsPassage?.blocks?.find?.((b) => b.type === 'HeadingsList');
                    const paras = hb?.config?.paragraphs;
                    if (Array.isArray(paras) && paras.length > 0) {
                      for (const p of paras) {
                        const letter = String(p.label || '').replace(/Paragraph\s*/i, '').trim();
                        if (!letter || letter.length > 2) continue;
                        const qId = `q${p.number}`;
                        const regexes = [
                          new RegExp(`(<p>|\\n|<p><strong>|^)(${letter})([\\.:\\s<])`, 'i'),
                          new RegExp(`(<p>|\\n|^)Paragraph\\s+(${letter})([\\.:\\s])`, 'i'),
                          new RegExp(`(<p>|\\n|^)(${letter})\\s{2,}`, 'i'),
                        ];
                        for (const reg of regexes) {
                          if (reg.test(html)) {
                            html = html.replace(reg, (_m, prefix, ltr, suffix) => {
                              return `<p>{{${qId}}}</p><p><strong>${ltr}</strong>${suffix}`;
                            });
                            break;
                          }
                        }
                      }
                    } else {
                      headingsQuestion.payload.blanks.forEach((blank, idx) => {
                        const letter = String.fromCharCode(65 + idx);
                        const qId = `q${blank.id}`;
                        const reg = new RegExp(`(<p>|\\n|<p><strong>|^)(${letter})([\\.:\\s<])`, 'i');
                        if (reg.test(html)) {
                          html = html.replace(reg, (_m, prefix, ltr, suffix) => {
                            return `<p>{{${qId}}}</p><p><strong>${ltr}</strong>${suffix}`;
                          });
                        }
                      });
                    }
                  }

                  let blankIndex = 0;
                  html = html.replace(/\{\{([^}]+)\}\}/g, () => {
                    const blank = headingsQuestion.payload.blanks?.[blankIndex++];
                    if (!blank) return '____';
                    const displayNum = blank.id;
                    const qId = blank.id;
                    
                    const escapeHtml = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    const escapeAttr = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
                    
                    return `
                      <span class="ielts-reading-question-item headings-drop-zone-wrapper" style="display:block; margin-bottom: 0px; margin-top: 16px; width: 100%;">
                        <span class="options-drop-zone dnd-zone" data-dnd-group="${escapeAttr(groupId)}" style="width: 100%; display: flex; margin: 0; padding: 8px; box-sizing: border-box;">
                          <strong id="ielts-reading-question-number-${escapeAttr(displayNum)}" class="ielts-reading-question-number">${escapeHtml(displayNum)}</strong>
                          <span class="dnd-drop-placeholder" style="flex: 1;">Drop heading here</span>
                          <span class="dnd-drop-value" style="display: none; flex: 1;"></span>
                          <input type="hidden" name="ielts_reading_answer_${escapeAttr(qId)}" id="ielts_reading_answer_${escapeAttr(groupId)}_${escapeAttr(qId)}" value="" />
                        </span>
                      </span>
                    `;
                  });

                  // If the headings drop zone is wrapped in a paragraph by Quill, strip the bottom margin
                  // so that it sits flush with the actual paragraph text beneath it.
                  html = html.replace(
                    /<p>\s*(<span class="ielts-reading-question-item headings-drop-zone-wrapper"[\s\S]*?<\/span>)\s*<\/p>/gi,
                    '<p style="margin-bottom: 0px;">$1</p>'
                  );
                }

                const partSlots = paletteSlots.filter((s) => s.partNumber === part.partNumber);
                return (
                  <div
                    key={part.section.id || part.partNumber}
                    className={`ielts-reading-transcript${
                      idx === activePartIndex ? ' current' : ''
                    }`}
                    data-part-number={part.partNumber}
                  >
                    {/* "as you listen" belongs to listening only; reading
                        candidates read the passage, there is no recording. */}
                    <p className="italic text-gray-800 text-sm mb-6">
                      {skill === 'listening'
                        ? `Answer Questions ${partSlots[0]?.number ?? '—'}-${partSlots.at(-1)?.number ?? '—'} as you listen.`
                        : `You should spend about 20 minutes on Questions ${partSlots[0]?.number ?? '—'}-${partSlots.at(-1)?.number ?? '—'}.`}
                    </p>
                    {(part.section.cmsListeningPart?.title || part.section.title) ? (
                      <h2 className="text-2xl font-bold mb-6 text-left">
                        {part.section.cmsListeningPart?.title || part.section.title}
                      </h2>
                    ) : null}
                    {html ? (
                      <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />
                    ) : (
                      <p>No passage text for this part.</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
        )}

        {hasLeftColumn && (
          <div
            className="ielts-reading-resize-handle"
            style={{ cursor: 'default', gridRow: 2 }}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize panes"
          onPointerDown={(e) => {
            e.preventDefault();
            if (contentRef.current) contentRef.current.dataset.resizing = '1';
          }}
        >
          <div>
            <ArrowLeftRight size={14} color="#333" strokeWidth={2.5} />
          </div>
        </div>
        )}

        <div
          className="test-content ielts-reading-question-container"
          ref={questionsPaneRef}
          style={{ gridColumn: hasLeftColumn ? undefined : '1 / -1' }}
        >
          <form
            className="ielts-reading-test-form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit();
            }}
          >
            <div className="ielts-reading-question-sections">
              {parts.map((part, idx) => (
                <div
                  key={part.section.id || part.partNumber}
                  className={`ielts-reading-question-section${
                    idx === activePartIndex ? ' current' : ''
                  }`}
                  data-part-number={part.partNumber}
                >
                  {idx === activePartIndex
                    ? buildQuestionBlocks(part.questions).map((block) => {
                        const heading = blockHeading(block);

                        if (block.kind === 'choice_group') {
                          return (
                            <div
                              key={`choice-${block.items[0].questionId}`}
                              className="ielts-reading-questions"
                            >
                              <h2 className="ielts-reading-question-section-heading">
                                {heading}
                              </h2>
                              {block.instructions ? (
                                <div className="ielts-reading-question-section-content">
                                  <Instructions text={block.instructions} />
                                </div>
                              ) : null}
                              <div className="ielts-reading-questions-list">
                                {block.items.map((item) => (
                                  <QuestionRenderer
                                    key={item.questionId}
                                    questionNumber={item.orderIndex}
                                    payload={item.question.payload}
                                    value={answers[item.questionId]}
                                    disabled={readOnly || submitted}
                                    hideInstructions
                                    onChange={(value) => setAnswer(item.questionId, value)}
                                  />
                                ))}
                              </div>
                            </div>
                          );
                        }

                        const item = block.items[0];
                        const prim = item.question?.payload?.primitive;
                        const sectionInstructions = item.question?.payload?.instructions || '';

                        // Matching table: instructions outside; table unboxed (engnovate).
                        if (prim === 'classification_grid') {
                          return (
                            <div
                              key={item.questionId}
                              className="ielts-reading-questions"
                              data-question-id={item.questionId}
                            >
                              <h2 className="ielts-reading-question-section-heading">
                                {heading}
                              </h2>
                              {sectionInstructions ? (
                                <div className="ielts-reading-question-section-content">
                                  <Instructions text={sectionInstructions} />
                                </div>
                              ) : null}
                              <QuestionRenderer
                                questionNumber={item.orderIndex}
                                payload={item.question.payload}
                                value={answers[item.questionId]}
                                disabled={readOnly || submitted}
                                hideInstructions
                                onChange={(value) => setAnswer(item.questionId, value)}
                              />
                            </div>
                          );
                        }

                        // Notes / summary / table / flowchart / DnD / diagram — bordered wrapper.
                        if (
                          prim === 'text_blank' ||
                          prim === 'drag_drop_bank' ||
                          prim === 'diagram_label'
                        ) {
                          return (
                            <div
                              key={item.questionId}
                              className="ielts-reading-questions"
                              data-question-id={item.questionId}
                            >
                              <h2 className="ielts-reading-question-section-heading">
                                {heading}
                              </h2>
                              <div className="ielts-reading-question-section-content">
                                <div className="ielts-reading-section-content-wrapper">
                                  <Instructions text={sectionInstructions} />
                                  <QuestionRenderer
                                    questionNumber={item.orderIndex}
                                    payload={item.question.payload}
                                    value={answers[item.questionId]}
                                    disabled={readOnly || submitted}
                                    hideInstructions
                                    onChange={(value) => setAnswer(item.questionId, value)}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={item.questionId}
                            className="ielts-reading-questions"
                            data-question-id={item.questionId}
                          >
                            <h2 className="ielts-reading-question-section-heading">
                              {heading}
                            </h2>
                            <div className="ielts-reading-question-section-content">
                              <QuestionRenderer
                                questionNumber={item.orderIndex}
                                payload={item.question.payload}
                                value={answers[item.questionId]}
                                disabled={readOnly || submitted}
                                hideInstructions={false}
                                onChange={(value) => setAnswer(item.questionId, value)}
                              />
                            </div>
                          </div>
                        );
                      })
                    : null}
                </div>
              ))}
            </div>
          </form>
        </div>
      </div>

      <ExamFooter
        parts={parts}
        paletteSlots={paletteSlots}
        activePartIndex={activePartIndex}
        answers={answers}
        slotAnswered={slotAnswered}
        onPartChange={goToPart}
        onGoToSlot={goToSlot}
        onSubmit={handleSubmit}
        submitted={submitted}
        submitting={submitting}
        readOnly={readOnly}
        onRetake={onRetake ? handleRetake : null}
        retaking={retaking}
        onViewResults={result ? () => setShowReview(true) : null}
      />

      <SubmitConfirmDialog
        open={confirmOpen}
        title={`Submit ${skill === 'listening' ? 'listening' : 'reading'} test?`}
        answered={answeredCount}
        total={paletteSlots.length}
        unanswered={Math.max(0, paletteSlots.length - answeredCount)}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void confirmSubmit()}
      />
      {result && showReview ? (
        <ExamResultsOverlay
          skill={skill}
          result={result}
          paletteSlots={paletteSlots}
          answers={answers}
          startedAt={startedAt}
          submittedAt={submittedAt}
          onClose={() => setShowReview(false)}
        />
      ) : null}
      {showOptions && (
        <OptionsOverlay 
          onClose={() => setShowOptions(false)}
          theme={theme}
          setTheme={setTheme}
          textSize={textSize}
          setTextSize={setTextSize}
        />
      )}
      <SelectionPopover />
    </div>
  );
}
