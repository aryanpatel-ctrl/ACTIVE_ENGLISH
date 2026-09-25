'use client';

import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { QuestionPrimitive } from '@ielts/shared';
import Instructions from '../shared/Instructions';
import QuestionNumber from '../shared/QuestionNumber';
import {
  hasInlineBlanks,
  optionBody,
  optionLetter,
  splitTemplateByBlankIds,
} from '../shared/primitiveUtils';

function BankCard({ option, used, selected, disabled, onSelect }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: `bank:${option.id}`,
    data: { bankId: option.id, source: 'bank' },
    disabled: disabled || used,
  });
  const letter = optionLetter(option);
  const body = optionBody(option);

  return (
    <button
      ref={setNodeRef}
      type="button"
      className={`dnd-card${used ? ' dnd-card-used' : ''}${
        selected ? ' dnd-card-selected' : ''
      }${isDragging ? ' dnd-card-dragging' : ''}`}
      style={{ transform: CSS.Translate.toString(transform) }}
      onClick={() => !disabled && !used && onSelect(option.id)}
      disabled={disabled || used}
      {...listeners}
      {...attributes}
    >
      <span className="dnd-label">{letter}.</span>
      <span className="dnd-text">{body || letter}</span>
    </button>
  );
}

function DropZone({
  blankId,
  bankId,
  label,
  selected,
  disabled,
  onClick,
  onClear,
}) {
  const {
    attributes,
    listeners,
    setNodeRef: setDragRef,
    transform,
    isDragging,
  } = useDraggable({
    id: `blank:${blankId}`,
    data: { bankId, fromBlankId: blankId, source: 'blank' },
    disabled: disabled || !bankId,
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `drop:${blankId}`,
    data: { blankId, target: 'blank' },
    disabled,
  });
  const setRefs = (node) => {
    setDragRef(node);
    setDropRef(node);
  };

  return (
    <span className="ielts-reading-question-item" data-question-number={blankId}>
      <span
        ref={setRefs}
        className={`options-drop-zone dnd-zone${bankId ? ' dnd-drop-zone-filled' : ''}${
          selected ? ' dnd-drop-zone-selected' : ''
        }${isOver ? ' dnd-drop-zone-over' : ''}${isDragging ? ' dnd-card-dragging' : ''}`}
        style={{ transform: CSS.Translate.toString(transform) }}
        onClick={() => onClick(blankId)}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label={
          bankId
            ? `Question ${blankId}, ${label}. Drag to move, press Enter to select, or Delete to clear.`
            : `Question ${blankId}, empty. Drop or select an answer here.`
        }
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onClick(blankId);
          }
          if ((event.key === 'Backspace' || event.key === 'Delete') && bankId) {
            event.preventDefault();
            onClear(blankId);
          }
        }}
        {...listeners}
        {...attributes}
      >
        <QuestionNumber id={blankId} />
        {bankId ? (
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
  disabled,
  onSelectBank,
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: 'answer-bank',
    data: { target: 'bank' },
    disabled,
  });

  return (
    <div
      ref={setNodeRef}
      className={`options-dnd-panel dnd-panel${isOver ? ' dnd-panel-over' : ''}`}
    >
      <div className="dnd-panel-instruction">
        Drag an option into each blank. Drag a filled answer back here to clear it.
      </div>
      <div className="dnd-cards-container">
        {bank.map((option) => (
          <BankCard
            key={option.id}
            option={option}
            used={usedIds.has(option.id)}
            selected={selectedBankId === option.id && !selectedFromBlank}
            disabled={disabled}
            onSelect={onSelectBank}
          />
        ))}
      </div>
    </div>
  );
}

/** drag_drop_bank — accessible pointer/touch/keyboard DnD via dnd-kit. */
export default function DragDropBank({
  payload,
  value,
  onChange,
  disabled = false,
  hideInstructions = false,
}) {
  const blanks = value?.blanks ?? {};
  const blankIds = payload.blanks.map((blank) => blank.id);
  const parts = splitTemplateByBlankIds(payload.prompt, blankIds);
  const inline = hasInlineBlanks(parts);
  const [selectedBankId, setSelectedBankId] = useState(null);
  const [selectedFromBlank, setSelectedFromBlank] = useState(null);
  const [activeDrag, setActiveDrag] = useState(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );

  // Cambridge marks some summaries "NB You may use any word more than once".
  // Greying a word out after its first placement makes those unanswerable, so
  // reuse keeps every card live.
  const usedIds = new Set(
    payload.allow_reuse
      ? []
      : Object.values(blanks).filter((answer) => typeof answer === 'string' && answer),
  );

  const bankLabel = (id) => {
    const option = payload.bank.find((item) => item.id === id);
    if (!option) return id ?? '';
    const body = optionBody(option);
    return body ? `${optionLetter(option)}. ${body}` : optionLetter(option);
  };

  const commit = (next) =>
    onChange({ primitive: QuestionPrimitive.DRAG_DROP_BANK, blanks: next });

  const clearSelection = () => {
    setSelectedBankId(null);
    setSelectedFromBlank(null);
    setActiveDrag(null);
  };

  const placeOnBlank = (targetBlankId, bankId, fromBlankId) => {
    if (disabled || !targetBlankId || !bankId || targetBlankId === fromBlankId) {
      clearSelection();
      return;
    }
    const next = { ...blanks };
    if (fromBlankId) next[fromBlankId] = null;
    for (const [id, current] of Object.entries(next)) {
      if (id !== targetBlankId && current === bankId) next[id] = null;
    }
    next[targetBlankId] = bankId;
    commit(next);
    clearSelection();
  };

  const returnToBank = (fromBlankId) => {
    if (disabled || !fromBlankId) return;
    commit({ ...blanks, [fromBlankId]: null });
    clearSelection();
  };

  const onBlankClick = (blankId) => {
    if (disabled) return;
    if (selectedBankId) {
      placeOnBlank(blankId, selectedBankId, selectedFromBlank);
      return;
    }
    const current = blanks[blankId];
    if (current) {
      setSelectedBankId(current);
      setSelectedFromBlank(blankId);
    }
  };

  const handleDragEnd = ({ active, over }) => {
    const drag = active.data.current;
    const target = over?.data.current;
    if (!drag?.bankId || !target) {
      clearSelection();
      return;
    }
    if (target.target === 'bank' && drag.fromBlankId) {
      returnToBank(drag.fromBlankId);
      return;
    }
    if (target.target === 'blank') {
      placeOnBlank(target.blankId, drag.bankId, drag.fromBlankId);
      return;
    }
    clearSelection();
  };

  const promptLines = String(payload.prompt ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const bankPanel = (
    <BankPanel
      bank={payload.bank}
      usedIds={usedIds}
      selectedBankId={selectedBankId}
      selectedFromBlank={selectedFromBlank}
      disabled={disabled}
      onSelectBank={(id) => {
        setSelectedFromBlank(null);
        setSelectedBankId((current) => (current === id ? null : id));
      }}
    />
  );

  const drop = (blankId) => (
    <DropZone
      key={`blank-${blankId}`}
      blankId={blankId}
      bankId={blanks[blankId]}
      label={bankLabel(blanks[blankId])}
      selected={selectedFromBlank === blankId}
      disabled={disabled}
      onClick={onBlankClick}
      onClear={returnToBank}
    />
  );

  return (
    <DndContext
      sensors={sensors}
      onDragStart={({ active }) => setActiveDrag(active.data.current)}
      onDragCancel={clearSelection}
      onDragEnd={handleDragEnd}
    >
      <div className="prim prim-drag-drop">
        <Instructions text={payload.instructions} hidden={hideInstructions} />

        {payload.title ? (
          <p className="ielts-reading-passage-subhead"><strong>{payload.title}</strong></p>
        ) : null}

        {inline ? (
          <>
            {promptLines.map((line, lineIndex) => (
              <p key={`line-${lineIndex}`} className="prim-inline-passage">
                {splitTemplateByBlankIds(line, blankIds).map((part, partIndex) =>
                  part.type === 'text' ? (
                    <span key={`text-${lineIndex}-${partIndex}`}>{part.value}</span>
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
                <div key={blank.id} className="ielts-reading-question-item" style={{ marginBottom: '1.5rem' }}>
                  {drop(blank.id)}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <DragOverlay>
        {activeDrag?.bankId ? (
          <div className="dnd-card dnd-card-dragging">
            <span className="dnd-text">{bankLabel(activeDrag.bankId)}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
