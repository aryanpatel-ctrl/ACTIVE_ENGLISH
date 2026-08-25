'use client';

import { useRef, useState } from 'react';
import { QuestionPrimitive } from '@ielts/shared';
import Instructions from '../shared/Instructions';
import QuestionNumber from '../shared/QuestionNumber';
import {
  hasInlineBlanks,
  optionBody,
  optionLetter,
  splitTemplateByBlankIds,
} from '../shared/primitiveUtils';

const DND_MIME = 'application/x-ielts-dnd';

function DropZone({
  blankId,
  filled,
  selected,
  disabled,
  label,
  dragRef,
  onStartDrag,
  onEndDrag,
  onDropBank,
  onClick,
  onClear,
}) {
  return (
    <span className="ielts-reading-question-item" data-question-number={blankId}>
      <span
        className={`options-drop-zone dnd-zone${filled ? ' dnd-drop-zone-filled' : ''}${
          selected ? ' dnd-drop-zone-selected' : ''
        }`}
        draggable={!disabled && Boolean(filled)}
        onDragStart={(e) => {
          if (disabled || !filled) return;
          const payloadDrag = { bankId: filled, fromBlankId: blankId };
          e.dataTransfer.setData(DND_MIME, JSON.stringify(payloadDrag));
          e.dataTransfer.setData('text/plain', JSON.stringify(payloadDrag));
          e.dataTransfer.effectAllowed = 'move';
          onStartDrag(payloadDrag);
        }}
        onDragEnd={onEndDrag}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = dragRef.current?.fromBlankId ? 'move' : 'copy';
          e.currentTarget.classList.add('dnd-drop-zone-over');
        }}
        onDragLeave={(e) => e.currentTarget.classList.remove('dnd-drop-zone-over')}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.classList.remove('dnd-drop-zone-over');
          onDropBank(e, blankId);
        }}
        onClick={() => onClick(blankId)}
        role="button"
        tabIndex={0}
        aria-label={
          filled
            ? `Question ${blankId}, ${label}. Drag to move or click again to clear.`
            : `Question ${blankId}, empty. Drop an answer here.`
        }
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick(blankId);
          }
          if ((e.key === 'Backspace' || e.key === 'Delete') && filled) {
            e.preventDefault();
            onClear(blankId);
          }
        }}
      >
        <QuestionNumber id={blankId} />
        {filled ? (
          <span className="dnd-drop-value">{label}</span>
        ) : (
          <span className="dnd-drop-placeholder">Drop answer here</span>
        )}
      </span>
    </span>
  );
}

function BankPanel({
  bank,
  usedIds,
  selectedBankId,
  selectedFromBlank,
  dragging,
  disabled,
  dragRef,
  onStartDrag,
  onEndDrag,
  onReturn,
  onSelectBank,
}) {
  const allowReturn = (e) => {
    if (!dragRef.current?.fromBlankId) return false;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    return true;
  };
  const doReturn = (e) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.closest('.dnd-panel')?.classList.remove('dnd-panel-over');
    onReturn(e);
  };

  return (
    <div
      className="options-dnd-panel dnd-panel"
      onDragOver={(e) => {
        if (allowReturn(e)) e.currentTarget.classList.add('dnd-panel-over');
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          e.currentTarget.classList.remove('dnd-panel-over');
        }
      }}
      onDrop={doReturn}
    >
      <div className="dnd-panel-instruction">
        Drag and drop an option to fill in each blank. Drag a filled answer back here to clear it.
      </div>
      <div className="dnd-cards-container" onDragOver={allowReturn} onDrop={doReturn}>
        {bank.map((opt) => {
          const letter = optionLetter(opt);
          const body = optionBody(opt);
          const used = usedIds.has(opt.id);
          const selected = selectedBankId === opt.id && !selectedFromBlank;
          return (
            <div
              key={opt.id}
              className={`dnd-card${used ? ' dnd-card-used' : ''}${
                selected ? ' dnd-card-selected' : ''
              }${
                dragging?.bankId === opt.id && !dragging?.fromBlankId ? ' dnd-card-dragging' : ''
              }`}
              draggable={!disabled && !used}
              onDragStart={(e) => {
                if (disabled || used) return;
                const payloadDrag = { bankId: opt.id };
                e.dataTransfer.setData(DND_MIME, JSON.stringify(payloadDrag));
                e.dataTransfer.setData('text/plain', JSON.stringify(payloadDrag));
                e.dataTransfer.effectAllowed = 'copy';
                onStartDrag(payloadDrag);
              }}
              onDragEnd={onEndDrag}
              onDragOver={allowReturn}
              onDrop={doReturn}
              onClick={() => {
                if (disabled || used) return;
                onSelectBank(opt.id);
              }}
            >
              <span className="dnd-label">{letter}.</span>
              <span className="dnd-text">{body || letter}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** drag_drop_bank — summary-from-list / sentence endings */
export default function DragDropBank({
  payload,
  value,
  onChange,
  disabled = false,
  hideInstructions = false,
}) {
  const blanks = value?.blanks ?? {};
  const blankIds = payload.blanks.map((b) => b.id);
  const parts = splitTemplateByBlankIds(payload.prompt, blankIds);
  const inline = hasInlineBlanks(parts);
  const [selectedBankId, setSelectedBankId] = useState(null);
  const [selectedFromBlank, setSelectedFromBlank] = useState(null);
  const [dragging, setDragging] = useState(null);
  const dragRef = useRef(null);

  const usedIds = new Set(
    Object.values(blanks).filter((v) => typeof v === 'string' && v.length > 0),
  );

  const startDrag = (payloadDrag) => {
    dragRef.current = payloadDrag;
    setDragging(payloadDrag);
    if (payloadDrag.fromBlankId) {
      setSelectedBankId(payloadDrag.bankId);
      setSelectedFromBlank(payloadDrag.fromBlankId);
    } else {
      setSelectedBankId(payloadDrag.bankId);
      setSelectedFromBlank(null);
    }
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragging(null);
  };

  const commitBlanks = (next) => {
    onChange({
      primitive: QuestionPrimitive.DRAG_DROP_BANK,
      blanks: next,
    });
  };

  const bankLabel = (id) => {
    const opt = payload.bank.find((b) => b.id === id);
    if (!opt) return id;
    const body = optionBody(opt);
    return body ? `${optionLetter(opt)}. ${body}` : optionLetter(opt);
  };

  const parseDrag = (e) => {
    const raw = e.dataTransfer.getData(DND_MIME) || e.dataTransfer.getData('text/plain');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.bankId === 'string') return parsed;
      } catch {
        if (raw && !raw.startsWith('{')) return { bankId: raw };
      }
    }
    return dragRef.current || dragging;
  };

  const placeOnBlank = (targetBlankId, bankId, fromBlankId) => {
    if (disabled || !bankId || !targetBlankId) return;
    if (fromBlankId && fromBlankId === targetBlankId) return;

    const next = { ...blanks };
    const targetHad = next[targetBlankId] || null;
    if (fromBlankId) {
      next[fromBlankId] = targetHad;
      next[targetBlankId] = bankId;
    } else {
      next[targetBlankId] = bankId;
    }
    commitBlanks(next);
    setSelectedBankId(null);
    setSelectedFromBlank(null);
    endDrag();
  };

  const returnToBank = (fromBlankId) => {
    if (disabled || !fromBlankId) return;
    commitBlanks({ ...blanks, [fromBlankId]: null });
    setSelectedBankId(null);
    setSelectedFromBlank(null);
    endDrag();
  };

  const onBlankClick = (blankId) => {
    if (disabled) return;
    if (selectedBankId && !selectedFromBlank) {
      placeOnBlank(blankId, selectedBankId, null);
      return;
    }
    if (selectedFromBlank && blanks[selectedFromBlank]) {
      placeOnBlank(blankId, blanks[selectedFromBlank], selectedFromBlank);
      return;
    }
    if (blanks[blankId]) {
      if (selectedFromBlank === blankId) {
        returnToBank(blankId);
        return;
      }
      setSelectedFromBlank(blankId);
      setSelectedBankId(blanks[blankId]);
    }
  };

  const onDropToBlank = (e, blankId) => {
    const drag = parseDrag(e);
    if (!drag?.bankId) return;
    placeOnBlank(blankId, drag.bankId, drag.fromBlankId || null);
  };

  const onReturnFromPanel = (e) => {
    const drag = parseDrag(e);
    if (drag?.fromBlankId) returnToBank(drag.fromBlankId);
  };

  const promptLines = String(payload.prompt ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const bankPanel = (
    <BankPanel
      bank={payload.bank}
      usedIds={usedIds}
      selectedBankId={selectedBankId}
      selectedFromBlank={selectedFromBlank}
      dragging={dragging}
      disabled={disabled}
      dragRef={dragRef}
      onStartDrag={startDrag}
      onEndDrag={endDrag}
      onReturn={onReturnFromPanel}
      onSelectBank={(id) => {
        setSelectedFromBlank(null);
        setSelectedBankId((prev) => (prev === id ? null : id));
      }}
    />
  );

  const drop = (blankId) => (
    <DropZone
      key={`b-${blankId}`}
      blankId={blankId}
      filled={blanks[blankId]}
      selected={selectedFromBlank === blankId}
      disabled={disabled}
      label={bankLabel(blanks[blankId])}
      dragRef={dragRef}
      onStartDrag={startDrag}
      onEndDrag={endDrag}
      onDropBank={onDropToBlank}
      onClick={onBlankClick}
      onClear={returnToBank}
    />
  );

  return (
    <div className="prim prim-drag-drop">
      <Instructions text={payload.instructions} hidden={hideInstructions} />

      {payload.title ? (
        <p className="ielts-reading-passage-subhead">
          <strong>{payload.title}</strong>
        </p>
      ) : null}

      {inline ? (
        <>
          {promptLines.map((line, i) => (
            <p key={`pl-${i}`} className="prim-inline-passage">
              {splitTemplateByBlankIds(line, blankIds).map((part, idx) =>
                part.type === 'text' ? (
                  <span key={`t-${i}-${idx}`}>{part.value}</span>
                ) : (
                  drop(part.id)
                ),
              )}
            </p>
          ))}
          {bankPanel}
        </>
      ) : (
        <>
          {bankPanel}
          <div className="ielts-reading-questions-list">
            {payload.prompt ? <p className="prim-prompt">{payload.prompt}</p> : null}
            {payload.blanks.map((blank) => (
              <div
                key={blank.id}
                className="ielts-reading-question-item"
                style={{ marginBottom: '1.5rem' }}
              >
                {drop(blank.id)}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
