'use client';

import dynamic from 'next/dynamic';
import { Plus, Trash2, X } from 'lucide-react';
import 'react-quill-new/dist/quill.snow.css';
import { QUILL_MODULES } from '@/lib/quill-modules';

const ReactQuill = dynamic(() => import('react-quill-new'), { ssr: false });


function FieldLabel({ children, required = false }) {
  return (
    <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-[#71767d]">
      {children}
      {required && <span className="ml-1 text-rose-500">*</span>}
    </label>
  );
}

/**
 * The block editors shared by the Reading and Listening builders (docs/IMPROVEMENT_PLAN.md 6.1).
 * They were two copies that had drifted; the few real differences are switched on `skill`:
 * wording of the hints, the paragraph-only matching mode and the heading drop zones (Reading only),
 * and "Section" instead of "Paragraph" (Listening).
 */
export default function QuestionForms(props) {
  const { skill = 'reading', block, type: propType, config: propConfig, onChange, passageHtml } = props;
  const isListening = skill === 'listening';
  const type = propType || block?.type;
  const config = propConfig || block?.config || {};

  const setConfig = (next) => onChange({ ...config, ...next });

  // ── 1. TRUE / FALSE / NOT GIVEN or YES / NO / NOT GIVEN ──
  if (type === 'TrueFalseNotGiven' || type === 'YesNoNotGiven') {
    const isYesNo = type === 'YesNoNotGiven';
    const options = isYesNo ? ['YES', 'NO', 'NOT GIVEN'] : ['TRUE', 'FALSE', 'NOT GIVEN'];
    const questions = config.questions || [];

    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <FieldLabel>Section Instructions</FieldLabel>
          <input
            type="text"
            className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            value={config.instruction || ''}
            onChange={(e) => setConfig({ instruction: e.target.value })}
            placeholder={
              isListening
                ? isYesNo
                  ? 'Do the following statements agree with the speakers?'
                  : 'Do the following statements agree with the audio information?'
                : isYesNo
                  ? 'Do the following statements agree with the claims of the writer?'
                  : 'Do the following statements agree with the information in the text?'
            }
          />
        </div>

        <div className="space-y-3">
          <FieldLabel>Statements & Answers ({questions.length} Items)</FieldLabel>
          {questions.map((q, qIndex) => (
            <div
              key={q.id || qIndex}
              className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="grid size-5 place-items-center rounded-full bg-[#1f2328] text-[10px] font-bold text-white">
                    {q.number || qIndex + 1}
                  </span>
                  <span className="text-xs font-bold text-[#1f2328]">
                    Statement {qIndex + 1}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfig({ questions: questions.filter((_, i) => i !== qIndex) })
                  }
                  className="flex size-6 items-center justify-center rounded-lg text-[#71767d] hover:bg-rose-50 hover:text-rose-600 transition-colors"
                  title="Remove Statement"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>

              <input
                type="text"
                className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                placeholder="Enter statement text here…"
                value={q.statement || ''}
                onChange={(e) => {
                  const next = [...questions];
                  next[qIndex] = { ...q, statement: e.target.value };
                  setConfig({ questions: next });
                }}
              />

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[11px] font-semibold text-[#71767d] mr-1">
                  Correct Answer:
                </span>
                {options.map((opt) => {
                  const isSelected = (q.correctAnswer || options[0]) === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        const next = [...questions];
                        next[qIndex] = { ...q, correctAnswer: opt };
                        setConfig({ questions: next });
                      }}
                      className={`rounded-lg px-3 py-1 text-xs font-bold transition-all ${
                        isSelected
                          ? 'bg-[#1f2328] text-white shadow-2xs'
                          : 'border border-[#d8dce0] bg-[#fafafa] text-[#71767d] hover:border-[#1f2328]/30 hover:text-[#1f2328]'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {questions.length < 15 && (
            <button
              type="button"
              onClick={() =>
                setConfig({
                  questions: [
                    ...questions,
                    {
                      id: `q${Date.now()}`,
                      number: questions.length + 1,
                      statement: '',
                      correctAnswer: options[0],
                    },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dce0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
            >
              <Plus className="size-3.5 text-[#565b61]" />
              <span>Add Statement</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── 2. MULTIPLE CHOICE (SINGLE SELECT) ──
  if (type === 'MultipleChoice') {
    const questions = config.questions || [];

    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <FieldLabel>Section Instructions</FieldLabel>
          <input
            type="text"
            className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            value={config.instruction || ''}
            onChange={(e) => setConfig({ instruction: e.target.value })}
            placeholder="Choose the correct letter, A, B, C or D."
          />
        </div>

        <div className="space-y-4">
          <FieldLabel>Multiple Choice Questions ({questions.length} Qs)</FieldLabel>
          {questions.map((q, qIndex) => (
            <div
              key={q.id || qIndex}
              className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="grid size-5 place-items-center rounded-full bg-[#1f2328] text-[10px] font-bold text-white">
                    {q.number || qIndex + 1}
                  </span>
                  <span className="text-xs font-bold text-[#1f2328]">
                    Question {qIndex + 1}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setConfig({ questions: questions.filter((_, i) => i !== qIndex) })
                  }
                  className="flex size-6 items-center justify-center rounded-lg text-[#71767d] hover:bg-rose-50 hover:text-rose-600 transition-colors"
                  title="Remove Question"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>

              <input
                type="text"
                className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                placeholder="Enter question prompt text…"
                value={q.text || ''}
                onChange={(e) => {
                  const next = [...questions];
                  next[qIndex] = { ...q, text: e.target.value };
                  setConfig({ questions: next });
                }}
              />

              <div className="space-y-2 pt-1">
                <span className="text-[11px] font-semibold text-[#71767d]">
                  Options (Select radio for correct answer):
                </span>
                {(q.options || []).map((opt, optIndex) => {
                  const isCorrect = (q.correctAnswer || 'A') === opt.id;
                  return (
                    <div key={opt.id || optIndex} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...questions];
                          next[qIndex] = { ...q, correctAnswer: opt.id };
                          setConfig({ questions: next });
                        }}
                        className={`grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold transition-all ${
                          isCorrect
                            ? 'bg-[#1f2328] text-white shadow-2xs'
                            : 'border border-[#d8dce0] bg-[#fafafa] text-[#71767d] hover:border-[#1f2328]/30'
                        }`}
                        title={isCorrect ? 'Correct Answer' : 'Set as Correct'}
                      >
                        {opt.id}
                      </button>

                      <input
                        type="text"
                        className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                        placeholder={`Option ${opt.id} text`}
                        value={opt.text || ''}
                        onChange={(e) => {
                          const next = [...questions];
                          const options = [...(q.options || [])];
                          options[optIndex] = { ...opt, text: e.target.value };
                          next[qIndex] = { ...q, options };
                          setConfig({ questions: next });
                        }}
                      />

                      <button
                        type="button"
                        onClick={() => {
                          const next = [...questions];
                          next[qIndex] = {
                            ...q,
                            options: (q.options || []).filter((_, i) => i !== optIndex),
                          };
                          setConfig({ questions: next });
                        }}
                        className="flex size-7 items-center justify-center rounded-lg text-[#71767d] hover:text-rose-600"
                        title="Remove Option"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    const next = [...questions];
                    const options = [...(q.options || [])];
                    const nextChar = String.fromCharCode(65 + options.length);
                    options.push({ id: nextChar, text: `Option ${nextChar}` });
                    next[qIndex] = { ...q, options };
                    setConfig({ questions: next });
                  }}
                  className="mt-1 text-[11px] font-semibold text-[#0969da] hover:underline"
                >
                  + Add option
                </button>
              </div>
            </div>
          ))}

          <button
            type="button"
            onClick={() =>
              setConfig({
                questions: [
                  ...questions,
                  {
                    id: `q${Date.now()}`,
                    number: questions.length + 1,
                    text: '',
                    options: [
                      { id: 'A', text: 'Option A' },
                      { id: 'B', text: 'Option B' },
                      { id: 'C', text: 'Option C' },
                      { id: 'D', text: 'Option D' },
                    ],
                    correctAnswer: 'A',
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dce0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
          >
            <Plus className="size-3.5 text-[#565b61]" />
            <span>Add MCQ Question</span>
          </button>
        </div>
      </div>
    );
  }

  // ── 3. CHECKBOX MULTIPLE CHOICE (CHOOSE TWO / THREE) ──
  if (type === 'CheckboxMultipleChoice') {
    const questions = config.questions || [];

    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <FieldLabel>Section Instructions</FieldLabel>
          <input
            type="text"
            className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            value={config.instruction || ''}
            onChange={(e) => setConfig({ instruction: e.target.value })}
            placeholder="Choose TWO letters, A-E."
          />
        </div>

        <div className="space-y-4">
          <FieldLabel>Checkbox Questions</FieldLabel>
          {questions.map((q, qIndex) => {
            const correctAnswers = q.correctAnswers || [];
            return (
              <div
                key={q.id || qIndex}
                className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1f2328]">
                    Question Set {qIndex + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig({ questions: questions.filter((_, i) => i !== qIndex) })
                    }
                    className="flex size-6 items-center justify-center rounded-lg text-[#71767d] hover:bg-rose-50 hover:text-rose-600 transition-colors"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <FieldLabel>Selection Limit (e.g. 2 or 3)</FieldLabel>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                      value={q.limit ?? 2}
                      onChange={(e) => {
                        const next = [...questions];
                        next[qIndex] = { ...q, limit: Number(e.target.value) || 1 };
                        setConfig({ questions: next });
                      }}
                    />
                  </div>

                  <div className="space-y-1">
                    <FieldLabel>Statement Text</FieldLabel>
                    <input
                      type="text"
                      className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                      placeholder={
                        isListening
                          ? 'Which TWO of the following items did the speaker mention?'
                          : 'Which TWO of the following statements are true?'
                      }
                      value={q.statement || ''}
                      onChange={(e) => {
                        const next = [...questions];
                        next[qIndex] = { ...q, statement: e.target.value };
                        setConfig({ questions: next });
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <span className="text-[11px] font-semibold text-[#71767d]">
                    Options & Correct Letters (Click letter pill to toggle correct answer):
                  </span>
                  {correctAnswers.length > (Number(q.limit) || (q.numbers || []).length || 1) ? (
                    <p
                      role="alert"
                      data-testid="multi-select-overfull"
                      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800"
                    >
                      {correctAnswers.length} letters are marked correct, but students choose {Number(q.limit) || (q.numbers || []).length || 1}.
                      Nobody could score this question, and it cannot be published. Untick a letter, or raise the limit.
                    </p>
                  ) : null}
                  {(q.options || []).map((opt, optIndex) => {
                    const isCorrect = correctAnswers.includes(opt.id);
                    return (
                      <div key={opt.id || optIndex} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const next = [...questions];
                            const curr = [...correctAnswers];
                            const updatedCorrect = isCorrect
                              ? curr.filter((c) => c !== opt.id)
                              : [...curr, opt.id];
                            next[qIndex] = { ...q, correctAnswers: updatedCorrect };
                            setConfig({ questions: next });
                          }}
                          className={`grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold transition-all ${
                            isCorrect
                              ? 'bg-emerald-600 text-white shadow-2xs'
                              : 'border border-[#d8dce0] bg-[#fafafa] text-[#71767d] hover:border-[#1f2328]/30'
                          }`}
                          title={isCorrect ? 'Marked Correct' : 'Toggle Correct'}
                        >
                          {opt.id}
                        </button>

                        <input
                          type="text"
                          className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                          value={opt.text || ''}
                          onChange={(e) => {
                            const next = [...questions];
                            const options = [...(q.options || [])];
                            options[optIndex] = { ...opt, text: e.target.value };
                            next[qIndex] = { ...q, options };
                            setConfig({ questions: next });
                          }}
                        />

                        <button
                          type="button"
                          onClick={() => {
                            const next = [...questions];
                            next[qIndex] = {
                              ...q,
                              options: (q.options || []).filter((_, i) => i !== optIndex),
                            };
                            setConfig({ questions: next });
                          }}
                          className="flex size-7 items-center justify-center rounded-lg text-[#71767d] hover:text-rose-600"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      const next = [...questions];
                      const options = [...(q.options || [])];
                      const nextChar = String.fromCharCode(65 + options.length);
                      options.push({ id: nextChar, text: `Option ${nextChar}` });
                      next[qIndex] = { ...q, options };
                      setConfig({ questions: next });
                    }}
                    className="mt-1 text-[11px] font-semibold text-[#0969da] hover:underline"
                  >
                    + Add option
                  </button>
                </div>
              </div>
            );
          })}

          <button
            type="button"
            onClick={() =>
              setConfig({
                questions: [
                  ...questions,
                  {
                    id: `q${Date.now()}`,
                    numbers: [1, 2],
                    statement: isListening
                      ? 'Which TWO of the following items did the speaker mention?'
                      : 'Which TWO of the following statements are true?',
                    limit: 2,
                    options: [
                      { id: 'A', text: 'Option A' },
                      { id: 'B', text: 'Option B' },
                      { id: 'C', text: 'Option C' },
                      { id: 'D', text: 'Option D' },
                      { id: 'E', text: 'Option E' },
                    ],
                    correctAnswers: ['A', 'C'],
                  },
                ],
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#d8dce0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1f2328] shadow-2xs hover:bg-[#f8f9fa] transition-colors"
          >
            <Plus className="size-3.5 text-[#565b61]" />
            <span>Add Checkbox Question</span>
          </button>
        </div>
      </div>
    );
  }

  // ── 4. MATCHING TABLE (FEATURES / PEOPLE / PARAGRAPHS or LOCATIONS) ──
  if (type === 'MatchingTable') {
    const statements = config.statements || [];
    const options = config.options || [];
    const hideOptionsBox = Boolean(config.hideOptionsBox);

    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <FieldLabel>Section Instructions</FieldLabel>
          <input
            type="text"
            className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            value={config.instruction || ''}
            onChange={(e) => setConfig({ instruction: e.target.value })}
            placeholder="Match each statement with the correct person or feature."
          />
        </div>

        {isListening ? null : (
          <>
            {/* Mode Selector */}
            <div className="inline-flex rounded-xl border border-[#d8dce0] bg-[#fafafa] p-1">
              <button
                type="button"
                onClick={() => setConfig({ hideOptionsBox: false })}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  !hideOptionsBox ? 'bg-[#1f2328] text-white shadow-2xs' : 'text-[#71767d]'
                }`}
              >
                Match People / Features Box
              </button>
              <button
                type="button"
                onClick={() => setConfig({ hideOptionsBox: true })}
                className={`rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  hideOptionsBox ? 'bg-[#1f2328] text-white shadow-2xs' : 'text-[#71767d]'
                }`}
              >
                Match Paragraphs (Letters Only)
              </button>
            </div>
          </>
        )}

        {/* Options list */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3">
          <FieldLabel>Matching Options (A, B, C...)</FieldLabel>
          <div className="space-y-2">
            {options.map((opt, optIndex) => (
              <div key={optIndex} className="flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#fafafa] border border-[#d8dce0] text-xs font-bold text-[#1f2328]">
                  {opt.id}
                </span>
                <input
                  type="text"
                  className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                  placeholder={`Option ${opt.id} name or feature`}
                  value={opt.text || ''}
                  onChange={(e) => {
                    const next = [...options];
                    next[optIndex] = { ...opt, text: e.target.value };
                    setConfig({ options: next });
                  }}
                />
                <button
                  type="button"
                  onClick={() => setConfig({ options: options.filter((_, i) => i !== optIndex) })}
                  className="flex size-7 items-center justify-center rounded-lg text-[#71767d] hover:text-rose-600"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                const nextChar = String.fromCharCode(65 + options.length);
                setConfig({ options: [...options, { id: nextChar, text: `Option ${nextChar}` }] });
              }}
              className="text-[11px] font-semibold text-[#0969da] hover:underline"
            >
              + Add option
            </button>
          </div>
        </div>

        {/* Statements */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3">
          <FieldLabel>Statements to Match</FieldLabel>
          <div className="space-y-2">
            {statements.map((stmt, sIndex) => (
              <div key={stmt.id || sIndex} className="flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#1f2328] text-[10px] font-bold text-white">
                  {stmt.number || sIndex + 1}
                </span>
                <input
                  type="text"
                  className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                  placeholder="Enter statement text…"
                  value={stmt.text || ''}
                  onChange={(e) => {
                    const next = [...statements];
                    next[sIndex] = { ...stmt, text: e.target.value };
                    setConfig({ statements: next });
                  }}
                />
                <select
                  className="h-8 rounded-lg border border-[#d8dce0] bg-[#fafafa] px-2 text-xs font-bold text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                  value={stmt.correctAnswer || ''}
                  onChange={(e) => {
                    const next = [...statements];
                    next[sIndex] = { ...stmt, correctAnswer: e.target.value };
                    setConfig({ statements: next });
                  }}
                >
                  <option value="">Match Answer</option>
                  {options.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.id} {opt.text ? `(${opt.text})` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setConfig({ statements: statements.filter((_, i) => i !== sIndex) })
                  }
                  className="flex size-7 items-center justify-center rounded-lg text-[#71767d] hover:text-rose-600"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setConfig({
                  statements: [
                    ...statements,
                    {
                      id: `q${Date.now()}`,
                      number: statements.length + 1,
                      text: '',
                      correctAnswer: options[0]?.id || 'A',
                    },
                  ],
                })
              }
              className="text-[11px] font-semibold text-[#0969da] hover:underline"
            >
              + Add statement
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── 5. HEADINGS LIST (MATCHING HEADINGS) ──
  if (type === 'HeadingsList') {
    const headings = (isListening ? config.headings : config.headings || config.options) || [];
    const paragraphs = config.paragraphs || [];
    const correctAnswers = config.correctAnswers || {};
    const roman = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
    const blanks =
      (passageHtml || '').match(/\{\{([^}]+)\}\}/g)?.map((m) => m.slice(2, -2).trim()) || [];

    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <FieldLabel>Section Instructions</FieldLabel>
          <input
            type="text"
            className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            value={config.instruction || ''}
            onChange={(e) => setConfig({ instruction: e.target.value })}
            placeholder="Choose the correct heading for each section from the list of headings below."
          />
        </div>

        {/* Headings box */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3">
          <FieldLabel>List of Headings (Roman Numerals)</FieldLabel>
          <div className="space-y-2">
            {headings.map((h, hIndex) => (
              <div key={hIndex} className="flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#FAF7F2] border border-[#d8dce0] text-xs font-bold text-[#C86D3B]">
                  {h.id}
                </span>
                <input
                  type="text"
                  className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                  placeholder={`Heading ${h.id} text`}
                  value={h.text || ''}
                  onChange={(e) => {
                    const next = [...headings];
                    next[hIndex] = { ...h, text: e.target.value };
                    setConfig(isListening ? { headings: next } : { headings: next, options: next });
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const next = headings.filter((_, i) => i !== hIndex);
                    setConfig(isListening ? { headings: next } : { headings: next, options: next });
                  }}
                  className="flex size-7 items-center justify-center rounded-lg text-[#71767d] hover:text-rose-600"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                const next = [
                  ...headings,
                  {
                    id: roman[headings.length] || String(headings.length + 1),
                    text: `Heading ${roman[headings.length] || headings.length + 1}`,
                  },
                ];
                setConfig(isListening ? { headings: next } : { headings: next, options: next });
              }}
              className="text-[11px] font-semibold text-[#0969da] hover:underline"
            >
              + Add heading
            </button>
          </div>
        </div>

        {/* Dynamic drop zones from passage HTML placeholders (Reading only: Listening has no passage) */}
        {!isListening && blanks.length > 0 && (
          <div className="rounded-xl border border-[#d2e3fc] bg-[#f8fbff] p-4 shadow-2xs space-y-3">
            <FieldLabel>Correct Answers for Drop Zones in Passage</FieldLabel>
            <p className="text-[11px] text-[#565b61]">
              Found {blanks.length} placeholder drop zones in passage HTML. Select the correct heading for each.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {blanks.map((qId) => (
                <div key={qId} className="flex items-center gap-2 rounded-lg border border-[#d8dce0] bg-white p-2">
                  <span className="w-8 text-center text-xs font-bold text-[#1967d2]">{qId}</span>
                  <select
                    className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-[#fafafa] px-2 text-xs font-semibold text-[#1f2328] focus:border-[#1967d2] focus:outline-none"
                    value={correctAnswers[qId] || ''}
                    onChange={(e) =>
                      setConfig({ correctAnswers: { ...correctAnswers, [qId]: e.target.value } })
                    }
                  >
                    <option value="">Select correct heading</option>
                    {headings.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.id}. {h.text}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Paragraphs */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3">
          <FieldLabel>Paragraphs / Sections to Match</FieldLabel>
          <div className="space-y-2">
            {paragraphs.map((p, pIndex) => (
              <div key={p.id || pIndex} className="flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#1f2328] text-[10px] font-bold text-white">
                  {p.number || pIndex + 1}
                </span>
                <input
                  type="text"
                  className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                  placeholder={`${isListening ? 'Section' : 'Paragraph'} ${String.fromCharCode(65 + pIndex)}`}
                  value={p.text || ''}
                  onChange={(e) => {
                    const next = [...paragraphs];
                    next[pIndex] = { ...p, text: e.target.value };
                    setConfig({ paragraphs: next });
                  }}
                />
                <select
                  className="h-8 rounded-lg border border-[#d8dce0] bg-[#fafafa] px-2 text-xs font-bold text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                  value={p.correctAnswer || ''}
                  onChange={(e) => {
                    const next = [...paragraphs];
                    next[pIndex] = { ...p, correctAnswer: e.target.value };
                    setConfig({ paragraphs: next });
                  }}
                >
                  <option value="">Correct Heading</option>
                  {headings.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.id}. {h.text}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    setConfig({ paragraphs: paragraphs.filter((_, i) => i !== pIndex) })
                  }
                  className="flex size-7 items-center justify-center rounded-lg text-[#71767d] hover:text-rose-600"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setConfig({
                  paragraphs: [
                    ...paragraphs,
                    {
                      id: `p${Date.now()}`,
                      number: paragraphs.length + 1,
                      text: `${isListening ? 'Section' : 'Paragraph'} ${String.fromCharCode(65 + paragraphs.length)}`,
                      correctAnswer: headings[0]?.id || 'i',
                    },
                  ],
                })
              }
              className="text-[11px] font-semibold text-[#0969da] hover:underline"
            >
              {isListening ? '+ Add section' : '+ Add paragraph'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── 6. TABLE COMPLETION ──
  if (type === 'TableCompletion') {
    const headers = config.headers || [];
    const rows = config.rows || [];
    const correctAnswers = config.correctAnswers || {};
    const blanks =
      rows
        .flatMap((r) => (Array.isArray(r) ? r : []).join(' '))
        .join(' ')
        .match(/\{\{([^}]+)\}\}/g)
        ?.map((m) => m.slice(2, -2).trim()) || [];

    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <FieldLabel>Section Instructions</FieldLabel>
          <input
            type="text"
            className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            value={config.instruction || ''}
            onChange={(e) => setConfig({ instruction: e.target.value })}
            placeholder="Complete the table below. Choose NO MORE THAN TWO WORDS."
          />
        </div>

        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <FieldLabel>Table Structure</FieldLabel>
            <span className="text-[11px] text-[#71767d]">
              Type <code className="font-bold text-[#C86D3B]">{'{{q1}}'}</code>, <code className="font-bold text-[#C86D3B]">{'{{q2}}'}</code> in any cell to create a blank.
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#e5e7eb]">
            <table className="w-full min-w-[500px] border-collapse text-xs">
              <thead>
                <tr className="bg-[#fafafa]">
                  {headers.map((h, hIndex) => (
                    <th key={hIndex} className="border border-[#e5e7eb] p-2 text-left">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          className="h-7 w-full rounded-lg border border-[#d8dce0] bg-white px-2 text-xs font-bold text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                          value={h}
                          onChange={(e) => {
                            const next = [...headers];
                            next[hIndex] = e.target.value;
                            setConfig({ headers: next });
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setConfig({
                              headers: headers.filter((_, i) => i !== hIndex),
                              rows: rows.map((r) => r.filter((_, i) => i !== hIndex)),
                            });
                          }}
                          className="text-[#71767d] hover:text-rose-600 px-1"
                        >
                          ✕
                        </button>
                      </div>
                    </th>
                  ))}
                  <th className="w-10 border border-[#e5e7eb] p-2 text-center">
                    <button
                      type="button"
                      onClick={() =>
                        setConfig({
                          headers: [...headers, `Column ${headers.length + 1}`],
                          rows: rows.map((r) => [...r, '']),
                        })
                      }
                      className="text-xs font-bold text-[#0969da] hover:underline"
                    >
                      + Col
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rIndex) => (
                  <tr key={rIndex}>
                    {row.map((cell, cIndex) => (
                      <td key={cIndex} className="border border-[#e5e7eb] p-2">
                        <textarea
                          rows={2}
                          className="w-full rounded-lg border border-[#d8dce0] bg-[#fafafa] p-2 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none resize-y"
                          value={cell}
                          onChange={(e) => {
                            const next = rows.map((r) => [...r]);
                            next[rIndex][cIndex] = e.target.value;
                            setConfig({ rows: next });
                          }}
                        />
                      </td>
                    ))}
                    <td className="border border-[#e5e7eb] p-2 text-center">
                      <button
                        type="button"
                        onClick={() => setConfig({ rows: rows.filter((_, i) => i !== rIndex) })}
                        className="text-[#71767d] hover:text-rose-600"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            onClick={() => setConfig({ rows: [...rows, headers.map(() => '')] })}
            className="text-[11px] font-semibold text-[#0969da] hover:underline"
          >
            + Add row
          </button>
        </div>

        {/* Blank Answers */}
        {blanks.length > 0 && (
          <div className="rounded-xl border border-[#e5e7eb] bg-[#FAF7F2] p-4 shadow-2xs space-y-3">
            <FieldLabel>Correct Answers for Blanks ({blanks.length} Blanks Detected)</FieldLabel>
            <div className="grid gap-2 sm:grid-cols-2">
              {blanks.map((qId) => (
                <div key={qId} className="flex items-center gap-2">
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#1f2328] text-[10px] font-bold text-white">
                    {qId}
                  </span>
                  <input
                    type="text"
                    className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-white px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                    placeholder="Correct answer text"
                    value={correctAnswers[qId] || ''}
                    onChange={(e) =>
                      setConfig({
                        correctAnswers: { ...correctAnswers, [qId]: e.target.value },
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── 7. FILL IN THE BLANKS (NOTES / SENTENCES) ──
  if (type === 'FillInTheBlanks') {
    const templates = config.templates || [''];
    const correctAnswers = config.correctAnswers || {};
    const blanks =
      templates.join('\n').match(/\{\{([^}]+)\}\}/g)?.map((m) => m.slice(2, -2).trim()) || [];
    const htmlValue = templates.join('\n');

    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <FieldLabel>Section Instructions</FieldLabel>
          <input
            type="text"
            className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            value={config.instruction || ''}
            onChange={(e) => setConfig({ instruction: e.target.value })}
            placeholder="Complete the notes below. Write NO MORE THAN TWO WORDS."
          />
        </div>

        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <FieldLabel>Notes Content</FieldLabel>
            <span className="text-[11px] text-[#71767d]">
              Insert blanks with <code className="font-bold text-[#C86D3B]">{'{{q1}}'}</code>, <code className="font-bold text-[#C86D3B]">{'{{q2}}'}</code>.
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#d8dce0] bg-white" style={{ minHeight: 180 }}>
            <ReactQuill
              theme="snow"
              value={htmlValue}
              onChange={(val) => {
                if (val !== htmlValue) setConfig({ templates: [val] });
              }}
              modules={QUILL_MODULES}
              style={{ height: 120 }}
            />
          </div>
        </div>

        {/* Blank Answers */}
        {blanks.length > 0 && (
          <div className="rounded-xl border border-[#e5e7eb] bg-[#FAF7F2] p-4 shadow-2xs space-y-3">
            <FieldLabel>Correct Answers for Blanks ({blanks.length} Blanks Detected)</FieldLabel>
            <div className="grid gap-2 sm:grid-cols-2">
              {blanks.map((qId) => (
                <div key={qId} className="flex items-center gap-2">
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#1f2328] text-[10px] font-bold text-white">
                    {qId}
                  </span>
                  <input
                    type="text"
                    className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-white px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                    placeholder="Correct answer text"
                    value={correctAnswers[qId] || ''}
                    onChange={(e) =>
                      setConfig({
                        correctAnswers: { ...correctAnswers, [qId]: e.target.value },
                      })
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── 8. DRAG AND DROP SUMMARY ──
  if (type === 'DragAndDropSummary') {
    const templates = config.templates || [''];
    const options = config.options || [];
    const correctAnswers = config.correctAnswers || {};
    const blanks =
      templates.join('\n').match(/\{\{([^}]+)\}\}/g)?.map((m) => m.slice(2, -2).trim()) || [];
    const htmlValue = templates.join('\n');

    return (
      <div className="space-y-4">
        <div className="space-y-1.5">
          <FieldLabel>Section Instructions</FieldLabel>
          <input
            type="text"
            className="h-9 w-full rounded-xl border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
            value={config.instruction || ''}
            onChange={(e) => setConfig({ instruction: e.target.value })}
            placeholder="Complete the summary using the list of words, A-G, below."
          />
        </div>

        {/* Summary text editor */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3">
          <div className="flex items-center justify-between">
            <FieldLabel>Summary Passage</FieldLabel>
            <span className="text-[11px] text-[#71767d]">
              Insert drop zones with <code className="font-bold text-[#C86D3B]">{'{{q1}}'}</code>, <code className="font-bold text-[#C86D3B]">{'{{q2}}'}</code>.
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-[#d8dce0] bg-white" style={{ minHeight: 180 }}>
            <ReactQuill
              theme="snow"
              value={htmlValue}
              onChange={(val) => {
                if (val !== htmlValue) setConfig({ templates: [val] });
              }}
              modules={QUILL_MODULES}
              style={{ height: 120 }}
            />
          </div>
        </div>

        {/* Word bank */}
        <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs space-y-3">
          <FieldLabel>Word Bank (Tokens)</FieldLabel>
          <div className="space-y-2">
            {options.map((opt, optIndex) => (
              <div key={optIndex} className="flex items-center gap-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#fafafa] border border-[#d8dce0] text-xs font-bold text-[#1f2328]">
                  {opt.id}
                </span>
                <input
                  type="text"
                  className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-[#fafafa] px-3 text-xs text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                  placeholder="Word bank token text"
                  value={opt.text || ''}
                  onChange={(e) => {
                    const next = [...options];
                    next[optIndex] = { ...opt, text: e.target.value };
                    setConfig({ options: next });
                  }}
                />
                <button
                  type="button"
                  onClick={() => setConfig({ options: options.filter((_, i) => i !== optIndex) })}
                  className="flex size-7 items-center justify-center rounded-lg text-[#71767d] hover:text-rose-600"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => {
                const nextChar = String.fromCharCode(65 + options.length);
                setConfig({ options: [...options, { id: nextChar, text: `Token ${nextChar}` }] });
              }}
              className="text-[11px] font-semibold text-[#0969da] hover:underline"
            >
              + Add token
            </button>
          </div>
        </div>

        {/* Drop zone answers */}
        {blanks.length > 0 && (
          <div className="rounded-xl border border-[#e5e7eb] bg-[#FAF7F2] p-4 shadow-2xs space-y-3">
            <FieldLabel>Drop Zone Correct Answers ({blanks.length} Blanks Detected)</FieldLabel>
            <div className="grid gap-2 sm:grid-cols-2">
              {blanks.map((qId) => (
                <div key={qId} className="flex items-center gap-2">
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-[#1f2328] text-[10px] font-bold text-white">
                    {qId}
                  </span>
                  <select
                    className="h-8 flex-1 rounded-lg border border-[#d8dce0] bg-white px-2 text-xs font-bold text-[#1f2328] focus:border-[#C86D3B] focus:outline-none"
                    value={correctAnswers[qId] || ''}
                    onChange={(e) =>
                      setConfig({
                        correctAnswers: { ...correctAnswers, [qId]: e.target.value },
                      })
                    }
                  >
                    <option value="">Select Word Token</option>
                    {options.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.id}. {opt.text}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}
