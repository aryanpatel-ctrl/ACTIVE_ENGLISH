'use client';

import { useEffect, useId, useRef } from 'react';
import { bindArchiveDnd } from '@/lib/archive-dnd';
import { sanitizeHtml } from '@/lib/sanitize-html';

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * IELTS_SO summary completion — native HTML5 drag-and-drop (not dnd-kit).
 */
export default function DragAndDropSummary({
  instruction = 'Complete the summary using the list of words, A-G, below.',
  subInstruction = 'Write the correct letter, A-G, in boxes on your answer sheet.',
  templates = [],
  options = [],
  answers = {},
  onAnswerChange,
  disabled = false,
  hideInstructions = false,
  groupId: groupIdProp,
  panelInstruction = 'Drag and drop an option to fill in each blank.',
  isInlinePanel = true,
  dropPlaceholder = 'Drop answer here',
}) {
  const containerRef = useRef(null);
  const applySavedRef = useRef(null);
  const onAnswerChangeRef = useRef(onAnswerChange);
  // eslint-disable-next-line react-hooks/refs -- tracked for the exam-shell refactor
  onAnswerChangeRef.current = onAnswerChange;
  const reactId = useId().replace(/:/g, '');
  const groupId = groupIdProp || `summary-${reactId}`;

  const renderSummaryHtml = () => {
    // Sanitise the authored templates here, before the {{id}} placeholders below
    // are replaced with drop-zone markup — that structure is generated from
    // escaped values and the exam JS binds to it, so it must not be rewritten.
    const safeTemplates = (templates || []).map((t) => sanitizeHtml(t));
    let htmlContent = safeTemplates.join('\n').replace(/&nbsp;/g, ' ').replace(/<br\s*\/?>/gi, ' ');
    if (
      htmlContent &&
      !htmlContent.includes('<p>') &&
      !htmlContent.includes('<p ') &&
      !htmlContent.includes('<div>') &&
      !htmlContent.includes('<ul>')
    ) {
      htmlContent = safeTemplates
        .map((t) => `<p style="margin-bottom: 16px; line-height: 2;">${t}</p>`)
        .join('');
    }

    return htmlContent.replace(/\{\{([^}]+)\}\}/g, (_match, rawId) => {
      const qId = String(rawId).trim();
      const displayNum = qId.replace(/[^0-9]/g, '') || qId;
      return `
        <span class="ielts-reading-question-item">
          <span class="options-drop-zone dnd-zone" data-dnd-group="${escapeAttr(groupId)}">
            <strong id="ielts-reading-question-number-${escapeAttr(displayNum)}" class="ielts-reading-question-number">${escapeHtml(displayNum)}</strong>
            <span class="dnd-drop-placeholder">${escapeHtml(dropPlaceholder)}</span>
            <span class="dnd-drop-value" style="display: none"></span>
            <input type="hidden" name="ielts_reading_answer_${escapeAttr(qId)}" id="ielts_reading_answer_${escapeAttr(groupId)}_${escapeAttr(qId)}" value="" />
          </span>
        </span>
      `;
    });
  };

  const optionsKey = JSON.stringify(options.map((o) => [o.id, o.text]));
  const templatesKey = JSON.stringify(templates);
  const savedKey = JSON.stringify(answers);

  useEffect(() => {
    const root = containerRef.current;
    if (!root) return undefined;
    const ac = new AbortController();
    const timer = window.setTimeout(() => {
      const bound = bindArchiveDnd(
        document.body,
        {
          disabled,
          group: groupId,
          saved: answers,
          onChange: (number, value) => {
            onAnswerChangeRef.current?.(number, value);
          },
        },
        ac.signal,
      );
      applySavedRef.current = bound.applySaved;
    }, 50);
    return () => {
      window.clearTimeout(timer);
      ac.abort();
      applySavedRef.current = null;
    };
    // Rebind when the summary/bank markup changes, not on every answer tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templatesKey, optionsKey, disabled, groupId]);

  useEffect(() => {
    applySavedRef.current?.(answers);
  }, [savedKey, answers]);

  const panelHtml = `
    <p class="dnd-panel-instruction">${escapeHtml(panelInstruction)}</p>
    <div class="dnd-cards-container">
      ${(options || [])
        .map((opt) => {
          const id = String(opt.id ?? '');
          const text = String(opt.text ?? opt.label ?? '');
          return `
            <div class="dnd-card" ${disabled ? '' : 'draggable="true"'} data-value="${escapeAttr(id)}" data-text="${escapeAttr(`${id}. ${text}`)}">
              <span class="dnd-label">${escapeHtml(id)}.</span>
              <span class="dnd-text">${escapeHtml(text)}</span>
            </div>
          `;
        })
        .join('')}
    </div>
  `;

  return (
    <div ref={containerRef}>
      {!hideInstructions ? (
        <>
          {instruction ? (
            <p>
              <strong>{instruction}</strong>
            </p>
          ) : null}
          {subInstruction ? <p>{subInstruction}</p> : null}
        </>
      ) : null}

      {templates && templates.length > 0 ? (
        <div className="ielts-reading-section-content-wrapper">
          <div
            className="dnd-summary-rich-text"
            dangerouslySetInnerHTML={{ __html: renderSummaryHtml() }}
          />
        </div>
      ) : null}

      <div
        className={`options-dnd-panel dnd-panel ${isInlinePanel ? 'dnd-panel--inline' : ''}`}
        data-dnd-group={groupId}
        dangerouslySetInnerHTML={{ __html: panelHtml }}
      />
    </div>
  );
}
