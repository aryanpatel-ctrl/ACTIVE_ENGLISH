'use client';

import { QuestionPrimitive } from '@ielts/shared';
import BlankInput from '../shared/BlankInput';
import Instructions from '../shared/Instructions';
import QuestionNumber from '../shared/QuestionNumber';
import { splitTemplateByBlankIds } from '../shared/primitiveUtils';
import { sanitizeHtml } from '@/lib/sanitize-html';

function withBlanks(text, blankIds, blanks, disabled, onChangeValue) {
  return splitTemplateByBlankIds(text, blankIds).map((part, idx) =>
    part.type === 'text' ? (
      <span key={`t-${idx}`} style={{ whiteSpace: 'pre-wrap' }} dangerouslySetInnerHTML={{ __html: sanitizeHtml(part.value) }} />
    ) : (
      <BlankInput
        key={`b-${part.id}-${idx}`}
        blankId={part.id}
        value={blanks[part.id]}
        disabled={disabled}
        onChangeValue={onChangeValue}
      />
    ),
  );
}

function isBullet(line) {
  return /^[•\-*]\s+/.test(line);
}

function stripBullet(line) {
  return line.replace(/^[•\-*]\s+/, '').trim();
}

function isNotesHeading(line) {
  const t = line.replace(/^\*\*(.+)\*\*$/, '$1').trim();
  if (!t || /\(\d+\)/.test(t)) return false;
  if (/^[•\-*]\s+/.test(t)) return false;
  if (/^\*\*.+\*\*$/.test(line.trim())) return true;
  return t.length < 72 && !/[.?!]$/.test(t);
}

/** text_blank — notes / summary / table / flowchart / sentence typed blanks */
export default function TextBlank({
  payload,
  value,
  onChange,
  disabled = false,
  questionNumber,
  hideInstructions = false,
}) {
  const blanks = value?.blanks ?? {};
  const blankIds = payload.blanks.map((b) => b.id);
  const layout = payload.layout || 'plain';

  const setBlank = (id, next) => {
    onChange({
      primitive: QuestionPrimitive.TEXT_BLANK,
      blanks: { ...blanks, [id]: next },
    });
  };

  const render = (text) => withBlanks(text, blankIds, blanks, disabled, setBlank);

  const lines = String(payload.prompt ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const hasInline = lines.some((line) =>
    splitTemplateByBlankIds(line, blankIds).some((p) => p.type === 'blank'),
  );

  const bodyBlocks = [];
  let listBuf = [];
  const flushList = () => {
    if (!listBuf.length) return;
    bodyBlocks.push({ type: 'ul', items: [...listBuf] });
    listBuf = [];
  };
  for (const line of lines) {
    if (line === '↓') {
      flushList();
      bodyBlocks.push({ type: 'arrow' });
      continue;
    }
    if (isBullet(line)) {
      listBuf.push(stripBullet(line));
      continue;
    }
    flushList();
    const plain = line.replace(/^\*\*(.+)\*\*$/, '$1');
    bodyBlocks.push({ type: isNotesHeading(line) ? 'h' : 'p', text: plain });
  }
  flushList();

  return (
    <div className={`prim prim-text-blank prim-layout-${layout}`}>
      <Instructions text={payload.instructions} hidden={hideInstructions} />

      {payload.title ? (
        <p className="ielts-reading-notes-title">
          <strong>{payload.title}</strong>
        </p>
      ) : null}

      {payload.table?.rows?.length ? (
        <div className="ielts-reading-completion-table-wrapper" style={{ overflowX: 'auto' }}>
        <table className="ielts-reading-completion-table prim-blank-table">
          {payload.table.headers?.length ? (
            <thead>
              <tr>
                {payload.table.headers.map((h, i) => (
                  <th key={`h-${i}`}>{render(h)}</th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>
            {payload.table.rows.map((row, ri) => (
              <tr key={`r-${ri}`}>
                {row.map((cell, ci) => (
                  <td key={`c-${ri}-${ci}`}>{render(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      ) : hasInline ? (
        <div className="ielts-reading-notes-block">
          {bodyBlocks.map((block, i) => {
            if (block.type === 'arrow') {
              return (
                <div key={`a-${i}`} className="prim-flowchart-arrow">
                  ↓
                </div>
              );
            }
            if (block.type === 'h') {
              return (
                <p key={`h-${i}`} className="ielts-reading-notes-heading">
                  <strong>{block.text}</strong>
                </p>
              );
            }
            if (block.type === 'ul') {
              return (
                <ul key={`ul-${i}`} className="ielts-reading-notes-list">
                  {block.items.map((item, j) => (
                    <li key={`li-${i}-${j}`}>{render(item)}</li>
                  ))}
                </ul>
              );
            }
            if (layout === 'flowchart') {
              return (
                <div key={`fc-${i}`} className="prim-flowchart-node">
                  {render(block.text)}
                </div>
              );
            }
            return (
              <p key={`p-${i}`} className="prim-inline-passage">
                {render(block.text)}
              </p>
            );
          })}
        </div>
      ) : (
        <p className="prim-stem-line">
          <QuestionNumber id={questionNumber ?? payload.blanks[0].id} />{' '}
          <span className="prim-prompt">{payload.prompt}</span>{' '}
          {payload.blanks.map((blank) => (
            <BlankInput
              key={blank.id}
              blankId={blank.id}
              value={blanks[blank.id]}
              disabled={disabled}
              onChangeValue={setBlank}
            />
          ))}
        </p>
      )}
    </div>
  );
}
