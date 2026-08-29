'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { logAttemptIntegrityEvent } from '@/lib/auth-client';
import { toast } from 'sonner';
import SubmitConfirmDialog from '@/components/reading/shell/SubmitConfirmDialog';
import './WritingCbtLayout.css';

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds || 0));
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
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
  saveStatus,
  result,
  readOnly = false,
  embedded = false,
  exitHref = '/student/writing',
  exitLabel = '← Practice Writing',
}) {
  const tasks = useMemo(
    () =>
      [...writingPrompts].sort((a, b) =>
        a.taskType === 'task2' ? 1 : b.taskType === 'task2' ? -1 : 0,
      ),
    [writingPrompts],
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [essays, setEssays] = useState(initialEssays);
  const [remaining, setRemaining] = useState(() => durationMinutes * 60);
  const [submitting, setSubmitting] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const currentTask = tasks[activeIndex] ?? tasks[0];
  const taskKey = currentTask?.taskType === 'task2' ? 'task2' : 'task1';
  const partNumber = taskKey === 'task2' ? 2 : 1;
  const minWords = currentTask?.minWordCount ?? (partNumber === 1 ? 150 : 250);
  const essay = essays[taskKey] ?? '';
  const words = useMemo(() => countWords(essay), [essay]);

  const incomingTask1 = initialEssays?.task1 ?? '';
  const incomingTask2 = initialEssays?.task2 ?? '';

  useEffect(() => {
    setEssays((prev) => {
      if (prev.task1 === incomingTask1 && prev.task2 === incomingTask2) return prev;
      return { task1: incomingTask1, task2: incomingTask2 };
    });
  }, [incomingTask1, incomingTask2]);

  useEffect(() => {
    if (!serverDeadline) {
      setRemaining(durationMinutes * 60);
      return undefined;
    }
    const tick = () => {
      const left = Math.max(
        0,
        Math.ceil((new Date(serverDeadline).getTime() - Date.now()) / 1000),
      );
      setRemaining(left);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [serverDeadline, durationMinutes]);

  const goToIndex = async (index) => {
    if (index === activeIndex || index < 0 || index >= tasks.length) return;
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
    if (!onSubmitAttempt || readOnly) return;
    setConfirmOpen(true);
  };

  const confirmSubmit = async () => {
    if (!onSubmitAttempt || readOnly) return;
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

  const promptParagraphs = (currentTask?.promptText || '')
    .split(/\n\n+/)
    .map((block) => block.trim())
    .filter(Boolean);

  const canGoPrev = activeIndex > 0;
  const canGoNext = activeIndex < tasks.length - 1;

  return (
    <div className={`ielts-writing-shell${focusMode ? ' is-focus' : ''}${embedded ? ' is-embedded' : ''}`}>
      <header className="ielts-writing-topbar">
        <div className="ielts-writing-topbar-left">
          {embedded ? (
            <span className="ielts-writing-exit">Preview</span>
          ) : (
            <Link href={exitHref} className="ielts-writing-exit">
              {exitLabel}
            </Link>
          )}
          {embedded ? null : (
            <button
              type="button"
              className="ielts-writing-focus"
              onClick={() => setFocusMode((value) => !value)}
            >
              {focusMode ? 'Exit focus' : 'Focus'}
            </button>
          )}
        </div>
        <div className="ielts-writing-topbar-title">{paperTitle}</div>
        <div className="ielts-writing-topbar-right">
          <span className="ielts-writing-timer">{formatClock(remaining)}</span>
          {saveStatus ? <span className="ielts-writing-save">{saveStatus}</span> : null}
        </div>
      </header>

      <div className="ielts-writing-body">
        <aside className="ielts-writing-prompt-pane">
          <div className="ielts-writing-part-pill">Part {partNumber}</div>
          <p className="ielts-writing-part-hint">
            You should spend about {partNumber === 1 ? '20' : '40'} minutes on this task.
            Write at least {minWords} words.
          </p>
          <div className="ielts-writing-prompt">
            {isHtmlPrompt(currentTask?.promptText) ? (
              <div dangerouslySetInnerHTML={{ __html: currentTask.promptText }} />
            ) : (
              promptParagraphs.map((paragraph) => (
                <p key={paragraph.slice(0, 48)}>{paragraph}</p>
              ))
            )}
          </div>
          {currentTask?.chartImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={currentTask.chartImageUrl}
              alt="Writing Task 1 chart"
              className="ielts-writing-chart"
            />
          ) : null}
        </aside>

        <section className="ielts-writing-answer-pane">
          {result ? (
            <div className="ielts-writing-result">
              <h2>Submitted</h2>
              <p>
                Your responses are saved
                {result.status === 'auto_submitted' ? ' (auto-submitted)' : ''}.
                Band scores appear after faculty review.
              </p>
              <p className="ielts-writing-word-count">
                Part 1: {countWords(essays.task1)} words · Part 2:{' '}
                {countWords(essays.task2)} words
              </p>
            </div>
          ) : null}

          <label className="ielts-writing-answer-label" htmlFor="writing-essay">
            Part {partNumber} answer
          </label>
          <textarea
            id="writing-essay"
            className="ielts-writing-textarea"
            value={essay}
            onChange={handleChange}
            onCopy={(event) => {
              if (readOnly) return;
              event.preventDefault();
              if (attemptId) {
                void logAttemptIntegrityEvent(attemptId, 'copy_attempt', {
                  taskType: taskKey,
                });
              }
            }}
            onCut={(event) => {
              if (readOnly) return;
              event.preventDefault();
              if (attemptId) {
                void logAttemptIntegrityEvent(attemptId, 'copy_attempt', {
                  taskType: taskKey,
                  cut: true,
                });
              }
            }}
            onPaste={(event) => {
              if (readOnly) return;
              event.preventDefault();
              if (attemptId) {
                void logAttemptIntegrityEvent(attemptId, 'paste_attempt', {
                  taskType: taskKey,
                });
              }
            }}
            readOnly={readOnly}
            placeholder={`Enter your part ${partNumber} answer…`}
            spellCheck={false}
          />
          <div className="ielts-writing-meta">
            <span className={words < minWords ? 'is-low' : ''}>
              Word count: {words} / {minWords} minimum
            </span>
          </div>
        </section>
      </div>

      <footer className="ielts-writing-bottom">
        <div className="ielts-writing-palette">
          {tasks.map((task, index) => {
            const label = task.taskType === 'task2' ? 'Part 2' : 'Part 1';
            return (
              <button
                key={task.taskType}
                type="button"
                className={`ielts-writing-part-tab${index === activeIndex ? ' is-current' : ''}`}
                onClick={() => void goToIndex(index)}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="ielts-writing-nav">
          <button
            type="button"
            className="ielts-writing-nav-btn"
            disabled={!canGoPrev}
            onClick={() => void goToIndex(activeIndex - 1)}
            aria-label="Previous part"
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            className="ielts-writing-nav-btn"
            disabled={!canGoNext}
            onClick={() => void goToIndex(activeIndex + 1)}
            aria-label="Next part"
          >
            <ChevronRight />
          </button>
        </div>

        <button
          type="button"
          className="ielts-writing-submit"
          disabled={readOnly || submitting || !onSubmitAttempt}
          onClick={handleSubmit}
        >
          {submitting ? 'Submitting…' : 'Submit'}
        </button>
      </footer>
      <SubmitConfirmDialog
        open={confirmOpen}
        title="Submit writing test?"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void confirmSubmit()}
      />
    </div>
  );
}
