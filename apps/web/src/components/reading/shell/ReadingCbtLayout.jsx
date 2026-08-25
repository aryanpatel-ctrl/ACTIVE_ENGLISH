'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getAnswerSheetSlots } from '@ielts/shared';
import { Menu } from 'lucide-react';
import QuestionRenderer from './QuestionRenderer';
import Instructions from '../shared/Instructions';
import PartAudioPlayer from '../../listening/player/PartAudioPlayer';
import { buildResultRows, formatElapsed } from '@/lib/exam-results';
import OptionsOverlay from './OptionsOverlay';
import SelectionPopover from './SelectionPopover';
import './styles/ielts-cbt.css';
import './styles/ielts-cbt-app.css';
import './styles/accessibility.css';

function lightMarkdownToHtml(markdown) {
  if (!markdown) return '';
  let text = String(markdown)
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .trim();

  // Heading lines → passage subheads (engnovate style)
  text = text.replace(/^#{1,6}\s+\*\*(.+?)\*\*\s*$/gm, '@@SUB@@$1');
  text = text.replace(/^#{1,6}\s+(.+)$/gm, '@@SUB@@$1');

  const escape = (s) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const inline = (s) =>
    escape(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/\n/g, '<br />');

  return text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      if (block.startsWith('@@SUB@@')) {
        const title = block.slice(7).replace(/\*\*/g, '').trim();
        return `<p class="ielts-reading-passage-subhead"><strong>${escape(title)}</strong></p>`;
      }
      return `<p>${inline(block)}</p>`;
    })
    .join('');
}

function formatTimer(totalSeconds) {
  const s = Math.max(0, totalSeconds);
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${mm} minutes ${ss} seconds`;
}

function slotAnswered(answer, slotId, payload) {
  if (!answer) return false;
  if ('selected_option_id' in answer) return Boolean(answer.selected_option_id);
  if ('selected_option_ids' in answer) {
    const need = payload?.required_selections ?? 1;
    return (answer.selected_option_ids?.length ?? 0) >= need;
  }
  if ('blanks' in answer) return Boolean(answer.blanks?.[slotId]);
  if ('assignments' in answer) return Boolean(answer.assignments?.[slotId]);
  return false;
}

function headingForPayload(payload, fallbackNumber) {
  const slots = getAnswerSheetSlots(payload);
  if (slots.length > 1) return `Questions ${slots[0]}–${slots[slots.length - 1]}`;
  if (slots.length === 1) return `Question ${slots[0]}`;
  return `Question ${fallbackNumber}`;
}

/**
 * Group consecutive radio/checkbox items that share instructions into one
 * engnovate-style block (Questions 8–13 + instructions once + items).
 */
function buildQuestionBlocks(questions) {
  const blocks = [];
  for (const item of questions) {
    const payload = item.question?.payload;
    const prim = payload?.primitive;
    const last = blocks[blocks.length - 1];
    const mergeable =
      prim === 'radio_select' || prim === 'checkbox_multi';
    const sameGroup =
      last?.kind === 'choice_group' &&
      mergeable &&
      last.primitive === prim &&
      (last.instructions || '') === (payload.instructions || '');

    if (sameGroup) {
      last.items.push(item);
      continue;
    }

    if (mergeable) {
      blocks.push({
        kind: 'choice_group',
        primitive: prim,
        instructions: payload.instructions || '',
        items: [item],
      });
      continue;
    }

    blocks.push({ kind: 'single', items: [item] });
  }
  return blocks;
}

function blockHeading(block) {
  const items = block.items;
  if (block.kind === 'choice_group' && items.length > 1) {
    const first = items[0].orderIndex;
    const last = items[items.length - 1].orderIndex;
    return `Questions ${first}–${last}`;
  }
  return headingForPayload(items[0].question.payload, items[0].orderIndex);
}

export default function ReadingCbtLayout({
  paperTitle,
  sections = [],
  questions = [],
  readOnly = false,
  durationMinutes = 60,
  exitHref = '/admin/papers',
  exitLabel = 'Exit preview',
  initialAnswers = null,
  serverDeadline = null,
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
  const [theme, setTheme] = useState("default");
  const [textSize, setTextSize] = useState("regular");

  const orderedSections = useMemo(
    () => [...sections].sort((a, b) => a.orderIndex - b.orderIndex),
    [sections],
  );

  const orderedQuestions = useMemo(
    () => [...questions].sort((a, b) => a.orderIndex - b.orderIndex),
    [questions],
  );

  const parts = useMemo(() => {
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
      return { section, partNumber, questions: qs };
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
  const [answers, setAnswers] = useState(() => initialAnswers || {});
  const [focusMode, setFocusMode] = useState(false);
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
  const [showReview, setShowReview] = useState(false);
  const [submitted, setSubmitted] = useState(Boolean(result));
  const [submitting, setSubmitting] = useState(false);
  const contentRef = useRef(null);
  const transcriptsRef = useRef(null);
  const questionsPaneRef = useRef(null);

  useEffect(() => {
    if (initialAnswers && typeof initialAnswers === 'object') {
      setAnswers(initialAnswers);
    }
  }, [initialAnswers]);

  useEffect(() => {
    if (result) {
      setSubmitted(true);
      setShowReview(true);
    }
  }, [result]);

  const activePart = parts[activePartIndex] || null;
  const canGoPrevPart = activePartIndex > 0;
  const canGoNextPart = activePartIndex < parts.length - 1;

  const answeredCount = paletteSlots.filter((slot) =>
    slotAnswered(answers[slot.questionId], slot.id, slot.payload),
  ).length;

  const resultRows = useMemo(() => {
    if (!result) return [];
    return buildResultRows(paletteSlots, answers);
  }, [result, paletteSlots, answers]);

  const missedCount = resultRows.filter((row) => !row.correct).length;
  const elapsedLabel = formatElapsed(
    startedAt || result?.startedAt,
    submittedAt || result?.submittedAt,
  );
  const [hidePromo, setHidePromo] = useState(false);
  const [retaking, setRetaking] = useState(false);

  const handleRetake = async () => {
    if (!onRetake || retaking) return;
    setRetaking(true);
    try {
      await onRetake();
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

  const handleSubmit = async () => {
    if (readOnly || submitted || submitting) return;
    const unanswered = paletteSlots.length - answeredCount;
    const msg =
      unanswered > 0
        ? `You have ${unanswered} unanswered question(s). Submit anyway?`
        : 'Are you sure you want to submit your answers?';
    if (!window.confirm(msg)) return;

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
    if (!serverDeadline || readOnly || submitted) return undefined;
    if (secondsLeft > 0) return undefined;
    if (typeof onSubmitAttempt !== 'function') return undefined;
    let cancelled = false;
    (async () => {
      setSubmitting(true);
      try {
        if (!cancelled) await onSubmitAttempt(answers);
        if (!cancelled) {
          setSubmitted(true);
          setShowReview(true);
        }
      } catch {
        // server auto-submit / poll will reconcile
      } finally {
        if (!cancelled) setSubmitting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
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
      <div 
        className="ielts-reading-site-header"
        style={{ padding: '7px', backgroundColor: 'white', borderBottom: '2px solid rgb(228, 228, 228)', transition: 'background-color 0.3s' }}
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <img 
            src="/logo-black.png" 
            alt="Logo" 
            style={{ height: '32px', marginLeft: '7px' }} 
          />
          <div style={{ marginLeft: '24px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontWeight: 'bold', fontSize: '12px' }}>Candidate</div>
            <div className="archive-exam-timer" style={{ fontSize: '12px', fontWeight: 'normal' }}>
              <strong style={{ fontWeight: 'normal' }}>{formatTimer(secondsLeft)}</strong>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '16px' }}>
          {paperTitle}
        </div>

        <div className="ielts-reading-header-button-wrapper" style={{ display: 'flex', justifyContent: 'flex-end', marginRight: '10px' }}>
          <button 
            onClick={() => setShowOptions(true)}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          >
            <Menu size={28} color="#464646" />
          </button>
        </div>
      </div>

      <div
        className="ielts-reading-page-content"
        ref={contentRef}
        style={{ gridTemplateColumns: `${passageWidthPct}% 10px auto` }}
      >
        <div className="ielts-reading-part-announcement-container">
          {parts.map((part, idx) => {
            const partSlots = paletteSlots.filter((s) => s.partNumber === part.partNumber);
            const range =
              partSlots.length > 0
                ? skill === 'listening'
                  ? `Listen and answer questions ${partSlots[0].number}–${
                      partSlots[partSlots.length - 1].number
                    }`
                  : `Read the text and answer questions ${partSlots[0].number}–${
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
              </div>
            );
          })}
        </div>

        <div className="ielts-reading-test-transcripts" ref={transcriptsRef}>
          <div className="test-content">
            {skill === 'listening' ? (
              <div className="ielts-reading-transcript current">
                <PartAudioPlayer
                  src={activePart?.section?.audioUrl}
                  title={activePart?.section?.title}
                  partNumber={activePart?.partNumber || 1}
                  disabled={readOnly || submitted}
                  hasNextPart={canGoNextPart}
                  onRequestNextPart={() => goToPart(activePartIndex + 1)}
                />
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
                const html = lightMarkdownToHtml(part.section.passageText);
                const partSlots = paletteSlots.filter((s) => s.partNumber === part.partNumber);
                return (
                  <div
                    key={part.section.id || part.partNumber}
                    className={`ielts-reading-transcript${
                      idx === activePartIndex ? ' current' : ''
                    }`}
                    data-part-number={part.partNumber}
                  >
                    <p>
                      <em>
                        You should spend about 20 minutes on Questions{' '}
                        {partSlots[0]?.number ?? '—'}–{partSlots.at(-1)?.number ?? '—'}, which
                        are based on Reading Passage {part.partNumber} below.
                      </em>
                    </p>
                    {part.section.title ? (
                      <p className="ielts-reading-passage-subhead">
                        <strong>{part.section.title}</strong>
                      </p>
                    ) : null}
                    {html ? (
                      <div dangerouslySetInnerHTML={{ __html: html }} />
                    ) : (
                      <p>No passage text for this part.</p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div
          className="ielts-reading-resize-handle"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize panes"
          onPointerDown={(e) => {
            e.preventDefault();
            if (contentRef.current) contentRef.current.dataset.resizing = '1';
          }}
        >
          <div>↔</div>
        </div>

        <div
          className="test-content ielts-reading-question-container"
          ref={questionsPaneRef}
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

      <div className="ielts-reading-bottom-panel">
        <div className="ielts-reading-question-palette">
          {parts.map((part, idx) => {
            const partSlots = paletteSlots.filter((s) => s.partNumber === part.partNumber);
            return (
              <div
                key={part.section.id || part.partNumber}
                className={`ielts-reading-palette-section${
                  idx === activePartIndex ? ' current' : ''
                }`}
                data-part-number={part.partNumber}
                onClick={() => {
                  if (idx !== activePartIndex) goToPart(idx);
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && idx !== activePartIndex) {
                    e.preventDefault();
                    goToPart(idx);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <strong className="ielts-reading-palette-section-part">
                  Part {part.partNumber}:
                </strong>
                {partSlots.map((slot) => {
                  const done = slotAnswered(
                    answers[slot.questionId],
                    slot.id,
                    slot.payload,
                  );
                  return (
                    <div
                      key={`${slot.questionId}-${slot.id}`}
                      className="ielts-reading-palette-item"
                      data-question-number={slot.number}
                    >
                      <a
                        href={`#q-${slot.id}`}
                        className={done ? 'completed' : undefined}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          goToSlot(slot);
                        }}
                      >
                        {slot.number}
                      </a>
                    </div>
                  );
                })}
                <em className="ielts-reading-palette-section-question-count">
                  {partSlots.length} questions
                </em>
              </div>
            );
          })}
        </div>

        <div className="ielts-reading-question-control-buttons">
          <button
            type="button"
            id="ielts-reading-previous-question-button"
            aria-label="Previous part"
            disabled={!canGoPrevPart}
            onClick={() => goToPart(activePartIndex - 1)}
          >
            ←
          </button>
          <button
            type="button"
            id="ielts-reading-next-question-button"
            aria-label="Next part"
            disabled={!canGoNextPart}
            onClick={() => goToPart(activePartIndex + 1)}
          >
            →
          </button>
        </div>

        <div className="ielts-reading-test-control-buttons">
          <button
            type="button"
            id="ielts-reading-test-review-button"
            className="ielts-reading-review-button"
            title="Review"
            onClick={() => setShowReview(true)}
          >
            Review
          </button>
          <button
            type="button"
            id="ielts-reading-test-submit-button"
            className="ielts-reading-submit-button"
            disabled={
              submitted
                ? !onRetake || retaking
                : readOnly || submitting
            }
            onClick={submitted ? handleRetake : handleSubmit}
          >
            {submitted
              ? retaking
                ? 'Starting…'
                : onRetake
                  ? 'Retake'
                  : 'Submitted'
              : submitting
                ? 'Submitting…'
                : 'Submit'}
          </button>
        </div>
      </div>

      <div
        className={`ielts-reading-preview-overlay${showReview ? ' completed' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label="Answer review"
      >
        <div className="ielts-reading-preview-overlay-content">
          <button
            type="button"
            id="ielts-reading-preview-close-button"
            aria-label="Close review"
            onClick={() => setShowReview(false)}
          >
            ×
          </button>

          {result ? (
            <div className="ielts-reading-result-info">
              <h3 className="ielts-reading-result-title" style={{ marginTop: 0 }}>
                {paperTitle || 'Results'}
              </h3>
              <p className="ielts-reading-result-band">
                Band Score:{' '}
                {result.bandScore != null
                  ? Number(result.bandScore).toFixed(
                      Number(result.bandScore) % 1 === 0 ? 0 : 1,
                    )
                  : '—'}
              </p>
              <p className="ielts-reading-raw-score">
                {result.rawScore ?? 0}/
                {result.maxScore ?? (paletteSlots.length || 40)}
              </p>
              <p className="ielts-reading-elapsed">
                <span aria-hidden>⏱</span> {elapsedLabel}
                {result.status === 'auto_submitted' ? ' · Auto-submitted' : ''}
              </p>

              {!hidePromo && missedCount > 0 ? (
                <div className="ielts-reading-premium-cta">
                  <button
                    type="button"
                    className="ielts-reading-premium-cta-close"
                    onClick={() => setHidePromo(true)}
                  >
                    Hide ×
                  </button>
                  <div className="ielts-reading-premium-cta-text">
                    <span className="ielts-reading-premium-cta-headline">
                      You missed {missedCount} question
                      {missedCount === 1 ? '' : 's'} — Review your mistakes
                    </span>
                    <span className="ielts-reading-premium-cta-features">
                      Every-question detailed answers · Mistake &amp; progress tracking
                    </span>
                  </div>
                  {onRetake ? (
                    <button
                      type="button"
                      className="ielts-reading-premium-cta-button"
                      disabled={retaking}
                      onClick={handleRetake}
                    >
                      {retaking ? 'Starting…' : 'Retake →'}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
            <>
              <h3 style={{ marginTop: 0 }}>
                {submitted ? 'Submitted' : 'Review answers'}
              </h3>
              <p>
                Answered {answeredCount} / {paletteSlots.length}
                {saveStatus ? ` · ${saveStatus}` : ''}
              </p>
            </>
          )}

          <div className="ielts-reading-preview-table-wrapper">
            <table className="ielts-cbt-review-table">
              <thead>
                <tr>
                  <th>#</th>
                  {result ? (
                    <>
                      <th>Your Answer</th>
                      <th>Correct Answer</th>
                    </>
                  ) : (
                    <>
                      <th>Part</th>
                      <th>Status</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {result
                  ? resultRows.map((row) => (
                      <tr
                        key={`${row.questionId}-${row.slotId}`}
                        className={
                          row.correct
                            ? 'correct-ielts-reading-answer'
                            : 'incorrect-ielts-reading-answer'
                        }
                      >
                        <td>
                          <button
                            type="button"
                            className="ielts-cbt-review-q"
                            onClick={() => {
                              setShowReview(false);
                              const slot = paletteSlots.find(
                                (s) =>
                                  s.questionId === row.questionId &&
                                  String(s.id) === String(row.slotId),
                              );
                              if (slot) goToSlot(slot);
                            }}
                          >
                            {row.number}
                          </button>
                        </td>
                        <td>{row.yourAnswer || ''}</td>
                        <td className="correct-answer-info">{row.correctAnswer || ''}</td>
                      </tr>
                    ))
                  : paletteSlots.map((slot) => {
                      const done = slotAnswered(
                        answers[slot.questionId],
                        slot.id,
                        slot.payload,
                      );
                      return (
                        <tr key={`${slot.questionId}-${slot.id}`}>
                          <td>
                            <button
                              type="button"
                              className="ielts-cbt-review-q"
                              onClick={() => {
                                setShowReview(false);
                                goToSlot(slot);
                              }}
                            >
                              {slot.number}
                            </button>
                          </td>
                          <td>{slot.partNumber}</td>
                          <td>{done ? 'Answered' : 'Not answered'}</td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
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
