'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Menu, Maximize, Minimize } from 'lucide-react';
import { getStoredAuth, logAttemptIntegrityEvent } from '@/lib/auth-client';
import { toast } from 'sonner';
import ExamFooter from '@/components/exam/shell/ExamFooter';
import OptionsOverlay from '@/components/exam/shell/OptionsOverlay';
import SubmitConfirmDialog from '@/components/exam/shell/SubmitConfirmDialog';
import TimerAnnouncer from '@/components/exam/shell/TimerAnnouncer';
import '@/components/exam/shell/styles/ielts-cbt.css';
import '@/components/exam/shell/styles/ielts-cbt-app.css';
import '@/components/exam/shell/styles/accessibility.css';
import './WritingCbtLayout.css';
import { sanitizeHtml } from '@/lib/sanitize-html';

function formatTimer(totalSeconds) {
  const s = Math.max(0, totalSeconds);
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  if (s > 300) return `${mm} minutes`;
  return `${mm} minutes ${ss} seconds`;
}

function countWords(text) {
  if (!text) return 0;
  
  let bracketDepth = 0;
  let cleaned = '';
  
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '(' || char === '{' || char === '[') {
      bracketDepth++;
    } else if (char === ')' || char === '}' || char === ']') {
      bracketDepth = Math.max(0, bracketDepth - 1);
    } else if (bracketDepth === 0) {
      cleaned += char;
    }
  }
  
  cleaned = cleaned.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function isHtmlPrompt(text) {
  return /<[a-z][\s\S]*>/i.test(String(text ?? ''));
}

const EMPTY_PROMPTS = [];
const EMPTY_ESSAYS = { task1: '', task2: '' };

export default function WritingCbtLayout({
  attemptId,
  paperTitle,
  writingPrompts = EMPTY_PROMPTS,
  initialEssays = EMPTY_ESSAYS,
  serverDeadline,
  // "What time is it?" for the countdown; the attempt page passes the server clock (plan 2.3).
  getNow = Date.now,
  durationMinutes = 60,
  onEssayChange,
  onBeforeTaskChange,
  onSubmitAttempt,
  onRetake,
  saveStatus,
  result,
  readOnly = false,
  embedded = false,
}) {
  const tasks = useMemo(
    () =>
      [...writingPrompts].sort((a, b) =>
        a.taskType === 'task2' ? 1 : b.taskType === 'task2' ? -1 : 0,
      ),
    [writingPrompts],
  );
  const parts = useMemo(
    () =>
      tasks.map((task, index) => ({
        partNumber: task.taskType === 'task2' ? 2 : 1,
        section: { id: task.id || task.taskType || `task-${index}` },
        task,
      })),
    [tasks],
  );

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- tracked for the exam-shell refactor
    setPassageWidthPct(50);
  }, [activeIndex]);
  const [essays, setEssays] = useState(initialEssays);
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
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showOptions, setShowOptions] = useState(false);

  const [theme, setTheme] = useState('default');
  const [textSize, setTextSize] = useState('regular');
  const [isFullScreen, setIsFullScreen] = useState(false);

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
  const [candidateName] = useState(() => {
    const user = getStoredAuth()?.user;
    return user?.fullName || user?.email || 'Candidate';
  });
  const [retaking, setRetaking] = useState(false);
  const contentRef = useRef(null);

  const submitted = Boolean(result);
  const current = parts[activeIndex] ?? parts[0];
  const currentTask = current?.task;
  const taskKey = currentTask?.taskType === 'task2' ? 'task2' : 'task1';
  const partNumber = current?.partNumber ?? 1;
  const minWords = currentTask?.minWordCount ?? (partNumber === 1 ? 150 : 250);
  const essay = essays[taskKey] ?? '';
  const words = useMemo(() => countWords(essay), [essay]);

  const incomingTask1 = initialEssays?.task1 ?? '';
  const incomingTask2 = initialEssays?.task2 ?? '';

  // Saved essays arrive once the attempt fetch resolves. Adjust during render
  // rather than in an effect: it re-renders before paint, so a restored essay
  // never flashes as an empty box. The equality check is what stops a student's
  // in-progress typing being overwritten when other props change.
  const [seenEssays, setSeenEssays] = useState({
    task1: incomingTask1,
    task2: incomingTask2,
  });
  if (seenEssays.task1 !== incomingTask1 || seenEssays.task2 !== incomingTask2) {
    setSeenEssays({ task1: incomingTask1, task2: incomingTask2 });
    setEssays({ task1: incomingTask1, task2: incomingTask2 });
  }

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
    function onMove(event) {
      if (!contentRef.current?.dataset.resizing) return;
      const rect = contentRef.current.getBoundingClientRect();
      const x = event.clientX - rect.left;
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

  const goToIndex = (index) => {
    if (index === activeIndex || index < 0 || index >= parts.length) return;
    onEssayChange?.(taskKey, essay, words, essays);
    onBeforeTaskChange?.();
    setActiveIndex(index);
  };

  const handleChange = (event) => {
    const next = event.target.value;
    const nextEssays = { ...essays, [taskKey]: next };
    setEssays(nextEssays);
    onEssayChange?.(taskKey, next, countWords(next), nextEssays);
  };

  const handleSubmit = () => {
    if (!onSubmitAttempt || readOnly || submitted) return;
    setConfirmOpen(true);
  };

  const confirmSubmit = async () => {
    if (!onSubmitAttempt || readOnly || submitted) return;
    setConfirmOpen(false);
    setSubmitting(true);
    try {
      await onSubmitAttempt();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  };

  // When the clock runs out the essay locks and is submitted for the student,
  // the same way the reading and listening screens already do. Without this the
  // box stayed editable until the next status poll, and anything typed in that
  // gap was refused by the server and lost. It fires once: if it fails (for
  // example offline) the server closes the attempt itself shortly after, the
  // poll shows the result, and the Submit button still works meanwhile.
  const timeUp = Boolean(serverDeadline) && secondsLeft <= 0;
  const deadlineSubmitStartedRef = useRef(false);
  useEffect(() => {
    if (!timeUp || readOnly || submitted || typeof onSubmitAttempt !== 'function') return;
    if (deadlineSubmitStartedRef.current) return;
    deadlineSubmitStartedRef.current = true;
    setConfirmOpen(false);
    setSubmitting(true);
    Promise.resolve()
      .then(() => onSubmitAttempt())
      .catch(() => undefined)
      .finally(() => setSubmitting(false));
  }, [timeUp, readOnly, submitted, onSubmitAttempt]);

  const handleRetake = async () => {
    if (!onRetake || retaking) return;
    setRetaking(true);
    try {
      await onRetake();
    } finally {
      setRetaking(false);
    }
  };

  const blockClipboard = (eventType, extra = {}) => (event) => {
    if (readOnly) return;
    event.preventDefault();
    if (attemptId) {
      void logAttemptIntegrityEvent(attemptId, eventType, {
        taskType: taskKey,
        ...extra,
      });
    }
  };

  return (
    <div
      className={`ielts-reading-test-container ielts-cbt-app archive-exam archive-exam-writing${
        embedded ? ' is-embedded' : ''
      }`}
      data-theme={theme !== 'default' ? theme : undefined}
      data-text-size={textSize !== 'regular' ? textSize : undefined}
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
          backgroundColor:
            secondsLeft <= 60 && secondsLeft > 0 && !submitted ? '#ffcccc' : 'white',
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
                {formatTimer(secondsLeft)}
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
          {embedded ? null : (
            <button
              type="button"
              style={{ cursor: 'pointer', color: '#333', display: 'flex', alignItems: 'center', background: 'none', border: 'none', padding: '4px' }}
              onClick={() => setShowOptions(true)}
              aria-label="Options: contrast and text size"
              aria-haspopup="dialog"
            >
              <Menu size={24} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>
      <TimerAnnouncer secondsLeft={secondsLeft} active={!submitted} />

      <div
        className="ielts-reading-page-content"
        ref={contentRef}
        style={{ gridTemplateColumns: `${passageWidthPct}% 18px auto` }}
      >
        <div className="ielts-reading-part-announcement-container" style={{ margin: '20px 20px 5px' }}>
          {parts.map((part, idx) => (
            <div
              key={part.section.id}
              className={`ielts-reading-part-announcement${
                idx === activeIndex ? ' current' : ''
              }`}
            >
              <strong>Part {part.partNumber}</strong>
              <div className="ielts-reading-part-question-count">
                You should spend about {part.partNumber === 1 ? '20' : '40'} minutes on this
                task.
              </div>
            </div>
          ))}
        </div>

        <div className="ielts-reading-test-transcripts">
          <div className="test-content">
            {parts.map((part, idx) => {
              const task = part.task;
                            let htmlContent = task?.cmsWritingTask?.promptHtml || part.section?.cmsPassage?.htmlContent || part.section?.cms_passage?.html_content || part.section?.cms_html_content || task?.promptText || '';
              
              if (typeof htmlContent === 'string') {
                htmlContent = htmlContent.replace(/<br\s*\/?>/gi, ' ').replace(/&nbsp;/g, ' ');
                if (!htmlContent.includes('<p>') && !htmlContent.includes('<p ') && !htmlContent.includes('<div>') && htmlContent.includes('\n')) {
                  htmlContent = htmlContent
                    .split(/\n\n+/)
                    .filter(p => p.trim().length > 0)
                    .map(p => `<p>${p.trim().replace(/\n/g, ' ')}</p>`)
                    .join('\n');
                }
              }
              const html = isHtmlPrompt(htmlContent) ? htmlContent : null;
              const paragraphs = String(task?.promptText || '')
                .split(/\n\n+/)
                .map((block) => block.trim())
                .filter(Boolean);
              return (
                <div
                  key={part.section.id}
                  className={`ielts-reading-transcript${idx === activeIndex ? ' current' : ''}`}
                >
                  <p className="italic text-gray-800 text-sm mb-6">
                    You should spend about {part.partNumber === 1 ? '20' : '40'} minutes on
                    this task. Write at least {(task?.cmsWritingTask?.minWordCount ?? task?.minWordCount) ?? (part.partNumber === 1 ? 150 : 250)} words.
                  </p>
                  {paperTitle ? (
                    <h2 className="text-2xl font-bold mb-6 text-left">
                      {paperTitle}
                    </h2>
                  ) : null}
                  <div className="ielts-passage-content" dangerouslySetInnerHTML={{ __html: sanitizeHtml(htmlContent) }} />
                  {(task?.cmsWritingTask?.chartImageUrl || task?.chartImageUrl) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={(task.cmsWritingTask?.chartImageUrl || task.chartImageUrl)}
                      alt="Writing Task 1 visual"
                      className="ielts-writing-chart"
                    />
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        <div
          className="ielts-reading-resize-handle"
          style={{ cursor: 'default', gridRow: 2 }}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize panes"
          onPointerDown={(event) => {
            event.preventDefault();
            if (contentRef.current) contentRef.current.dataset.resizing = '1';
          }}
        >
          <div>
            <ArrowLeftRight size={14} color="#333" strokeWidth={2.5} />
          </div>
        </div>

        <div className="test-content ielts-reading-question-container">
          <div className="ielts-writing-answer-box">
            {result ? (
              <div className="ielts-writing-result">
                <h2>Submitted</h2>
                <p>
                  Your responses are saved
                  {result.status === 'auto_submitted' ? ' (auto-submitted)' : ''}. Band scores
                  appear after faculty review.
                </p>
                <p>
                  Part 1: {countWords(essays.task1)} words · Part 2:{' '}
                  {countWords(essays.task2)} words
                </p>
              </div>
            ) : null}

            <textarea
              id="writing-essay"
              className="ielts-writing-answer"
              style={{ fontSize: '18px' }}
              value={essay}
              onChange={handleChange}
              onCopy={blockClipboard('copy_attempt')}
              onCut={blockClipboard('copy_attempt', { cut: true })}
              onPaste={blockClipboard('paste_attempt')}
              readOnly={readOnly || submitted || timeUp}
              aria-label={`Your answer for Part ${partNumber}`}
              placeholder={`Enter your Part ${partNumber} answer…`}
              spellCheck={false}
            />
            <p 
              className={`ielts-writing-word-count${words < minWords ? ' is-low' : ''}`}
              style={{ 
                textAlign: 'right', 
                fontSize: '12px', 
                fontStyle: 'normal', 
                display: 'block', 
                marginTop: '4px', 
                color: 'rgb(102, 102, 102)' 
              }}
            >
              Word count: {words}
            </p>
          </div>
        </div>
      </div>

      <ExamFooter
        parts={parts}
        paletteSlots={[]}
        activePartIndex={activeIndex}
        answers={essays}
        slotAnswered={() => false}
        onPartChange={(index) => void goToIndex(index)}
        onGoToSlot={() => {}}
        onSubmit={handleSubmit}
        submitted={submitted}
        submitting={submitting}
        readOnly={readOnly}
        onRetake={onRetake ? handleRetake : null}
        retaking={retaking}
      />

      <SubmitConfirmDialog
        open={confirmOpen}
        title="Submit writing test?"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void confirmSubmit()}
      />
      {showOptions ? (
        <OptionsOverlay
          onClose={() => setShowOptions(false)}
          theme={theme}
          setTheme={setTheme}
          textSize={textSize}
          setTextSize={setTextSize}
        />
      ) : null}
    </div>
  );
}
