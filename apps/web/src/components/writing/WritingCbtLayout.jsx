'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Menu } from 'lucide-react';
import { getStoredAuth, logAttemptIntegrityEvent } from '@/lib/auth-client';
import { toast } from 'sonner';
import ExamFooter from '@/components/reading/shell/ExamFooter';
import OptionsOverlay from '@/components/reading/shell/OptionsOverlay';
import SubmitConfirmDialog from '@/components/reading/shell/SubmitConfirmDialog';
import '@/components/reading/shell/styles/ielts-cbt.css';
import '@/components/reading/shell/styles/ielts-cbt-app.css';
import '@/components/reading/shell/styles/accessibility.css';
import './WritingCbtLayout.css';

function formatTimer(totalSeconds) {
  const s = Math.max(0, totalSeconds);
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  if (s > 300) return `${mm} minutes`;
  return `${mm} minutes ${ss} seconds`;
}

function countWords(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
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
  const [essays, setEssays] = useState(initialEssays);
  const [secondsLeft, setSecondsLeft] = useState(() => {
    if (serverDeadline) {
      return Math.max(
        0,
        Math.ceil((new Date(serverDeadline).getTime() - Date.now()) / 1000),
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
  const [candidateName, setCandidateName] = useState('Candidate');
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

  useEffect(() => {
    const user = getStoredAuth()?.user;
    if (user?.fullName || user?.email) {
      setCandidateName(user.fullName || user.email);
    }
  }, []);

  useEffect(() => {
    setEssays((prev) => {
      if (prev.task1 === incomingTask1 && prev.task2 === incomingTask2) return prev;
      return { task1: incomingTask1, task2: incomingTask2 };
    });
  }, [incomingTask1, incomingTask2]);

  useEffect(() => {
    const id = setInterval(() => {
      if (serverDeadline) {
        const left = Math.max(
          0,
          Math.ceil((new Date(serverDeadline).getTime() - Date.now()) / 1000),
        );
        setSecondsLeft(left);
        return;
      }
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [serverDeadline]);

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

  const goToIndex = async (index) => {
    if (index === activeIndex || index < 0 || index >= parts.length) return;
    onEssayChange?.(taskKey, essay, words, essays);
    await onBeforeTaskChange?.();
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
      <div
        className="ielts-reading-site-header"
        id="ielts-exam-header"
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
              fontSize: '32px',
              fontWeight: 900,
              color: '#d60000',
              fontFamily: 'Arial, sans-serif',
              letterSpacing: '-1px',
              marginLeft: '7px',
            }}
          >
            IELTS
          </div>
          <div style={{ marginLeft: '24px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontWeight: 'bold', fontSize: '12px' }}>{candidateName}</div>
            <div className="archive-exam-timer" style={{ fontSize: '12px', fontWeight: 'normal' }}>
              <strong id="archive-timer-text" style={{ fontWeight: 'normal' }}>
                {formatTimer(secondsLeft)}
              </strong>
              {saveStatus ? (
                <span style={{ marginLeft: 8, color: '#555' }}>{saveStatus}</span>
              ) : null}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', marginRight: '10px' }}>
          {embedded ? null : (
            <button
              type="button"
              onClick={() => setShowOptions(true)}
              style={{
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: '#333',
                padding: '4px',
                display: 'flex',
                alignItems: 'center',
              }}
              aria-label="Options"
            >
              <Menu size={24} />
            </button>
          )}
        </div>
      </div>

      <div
        className="ielts-reading-page-content"
        ref={contentRef}
        style={{ gridTemplateColumns: `${passageWidthPct}% 18px auto` }}
      >
        <div className="ielts-reading-part-announcement-container">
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
              const html = isHtmlPrompt(task?.promptText);
              const paragraphs = String(task?.promptText || '')
                .split(/\n\n+/)
                .map((block) => block.trim())
                .filter(Boolean);
              return (
                <div
                  key={part.section.id}
                  className={`ielts-reading-transcript${idx === activeIndex ? ' current' : ''}`}
                >
                  <p>
                    <em>
                      You should spend about {part.partNumber === 1 ? '20' : '40'} minutes on
                      this task. Write at least {task?.minWordCount ?? (part.partNumber === 1 ? 150 : 250)}{' '}
                      words.
                    </em>
                  </p>
                  {paperTitle ? (
                    <p className="ielts-reading-passage-subhead">
                      <strong>{paperTitle}</strong>
                    </p>
                  ) : null}
                  {html ? (
                    <div dangerouslySetInnerHTML={{ __html: task.promptText }} />
                  ) : (
                    paragraphs.map((paragraph) => (
                      <p key={paragraph.slice(0, 48)}>{paragraph}</p>
                    ))
                  )}
                  {task?.chartImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={task.chartImageUrl}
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
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize panes"
          onPointerDown={(event) => {
            event.preventDefault();
            if (contentRef.current) contentRef.current.dataset.resizing = '1';
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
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
            <label className="ielts-writing-answer-label" htmlFor="writing-essay">
              Write at least {minWords} words.
            </label>
            <textarea
              id="writing-essay"
              className="ielts-writing-answer"
              value={essay}
              onChange={handleChange}
              onCopy={blockClipboard('copy_attempt')}
              onCut={blockClipboard('copy_attempt', { cut: true })}
              onPaste={blockClipboard('paste_attempt')}
              readOnly={readOnly || submitted}
              placeholder={`Enter your Part ${partNumber} answer…`}
              spellCheck={false}
            />
            <p className={`ielts-writing-word-count${words < minWords ? ' is-low' : ''}`}>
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
