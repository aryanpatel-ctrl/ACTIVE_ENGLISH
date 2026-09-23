'use client';

import dynamic from 'next/dynamic';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import 'react-quill-new/dist/quill.snow.css';
import { toast } from 'sonner';
import { uploadCmsImage } from '@/lib/auth-client';

const ReactQuill = dynamic(() => import('react-quill-new'), { ssr: false });
const QUILL_MODULES = {
  toolbar: {
    container: [['bold', 'italic'], [{ list: 'ordered' }, { list: 'bullet' }], ['image']],
    handlers: {
      image: function () {
        const input = document.createElement('input');
        input.setAttribute('type', 'file');
        input.setAttribute('accept', 'image/jpeg,image/png,image/webp,image/gif');
        input.click();

        input.onchange = async () => {
          const file = input.files[0];
          if (/^image\//.test(file.type)) {
            toast.info('Uploading image...');
            try {
              const uploaded = await uploadCmsImage(file);
              const range = this.quill.getSelection(true);
              this.quill.insertEmbed(range.index, 'image', uploaded.url);
              toast.success('Image uploaded');
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Could not upload image');
            }
          }
        };
      },
    },
  },
};

function FieldLabel({ children }) {
  return (
    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </label>
  );
}

export default function ReadingBuilderForms({ block, onChange, passageHtml }) {
  const config = block.config || {};
  const type = block.type;

  const setConfig = (next) => onChange({ ...config, ...next });

  if (type === 'TrueFalseNotGiven' || type === 'YesNoNotGiven') {
    const isYesNo = type === 'YesNoNotGiven';
    const options = isYesNo ? ['YES', 'NO', 'NOT GIVEN'] : ['TRUE', 'FALSE', 'NOT GIVEN'];
    const questions = config.questions || [];
    return (
      <div className="mt-4 flex flex-col gap-3">
        {questions.map((q, qIndex) => (
          <div key={q.id || qIndex} className="flex flex-col gap-2 rounded-md border border-border bg-secondary/40 p-3">
            <div className="flex items-center justify-between">
              <strong className="text-sm">Question {qIndex + 1}</strong>
              <button
                type="button"
                className="text-xs text-destructive hover:underline"
                onClick={() =>
                  setConfig({ questions: questions.filter((_, i) => i !== qIndex) })
                }
              >
                Remove
              </button>
            </div>
            <Input
              value={q.statement || ''}
              placeholder="Statement text"
              onChange={(e) => {
                const next = [...questions];
                next[qIndex] = { ...q, statement: e.target.value };
                setConfig({ questions: next });
              }}
            />
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-muted-foreground">Correct answer</span>
              {options.map((opt) => (
                <label key={opt} className="flex cursor-pointer items-center gap-1 text-xs">
                  <input
                    type="radio"
                    name={`correct-${block.id}-${q.id}`}
                    checked={q.correctAnswer === opt}
                    onChange={() => {
                      const next = [...questions];
                      next[qIndex] = { ...q, correctAnswer: opt };
                      setConfig({ questions: next });
                    }}
                  />
                  {opt}
                </label>
              ))}
            </div>
          </div>
        ))}
        {questions.length < 7 ? (
          <button
            type="button"
            className="self-start text-sm font-medium text-primary hover:underline"
            onClick={() =>
              setConfig({
                questions: [
                  ...questions,
                  {
                    id: `q${Date.now()}`,
                    number: questions.length + 1,
                    statement: 'New statement',
                    correctAnswer: options[0],
                  },
                ],
              })
            }
          >
            + Add statement
          </button>
        ) : null}
      </div>
    );
  }

  if (type === 'MultipleChoice') {
    const questions = config.questions || [];
    return (
      <div className="mt-4 flex flex-col gap-3">
        {questions.map((q, qIndex) => (
          <div key={q.id || qIndex} className="flex flex-col gap-2 rounded-md border border-border bg-secondary/40 p-3">
            <div className="flex items-center justify-between">
              <strong className="text-sm">Multiple choice {qIndex + 1}</strong>
              <button
                type="button"
                className="text-xs text-destructive hover:underline"
                onClick={() => setConfig({ questions: questions.filter((_, i) => i !== qIndex) })}
              >
                Remove
              </button>
            </div>
            <Input
              value={q.text || ''}
              placeholder="Question text"
              onChange={(e) => {
                const next = [...questions];
                next[qIndex] = { ...q, text: e.target.value };
                setConfig({ questions: next });
              }}
            />
            {(q.options || []).map((opt, optIndex) => (
              <div key={opt.id || optIndex} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`mcq-${block.id}-${q.id}`}
                  checked={q.correctAnswer === opt.id}
                  onChange={() => {
                    const next = [...questions];
                    next[qIndex] = { ...q, correctAnswer: opt.id };
                    setConfig({ questions: next });
                  }}
                />
                <Input
                  className="w-14"
                  value={opt.id}
                  onChange={(e) => {
                    const next = [...questions];
                    const options = [...(q.options || [])];
                    options[optIndex] = { ...opt, id: e.target.value };
                    next[qIndex] = { ...q, options };
                    setConfig({ questions: next });
                  }}
                />
                <Input
                  value={opt.text || ''}
                  placeholder="Option text"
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
                  className="text-xs text-destructive"
                  onClick={() => {
                    const next = [...questions];
                    next[qIndex] = {
                      ...q,
                      options: (q.options || []).filter((_, i) => i !== optIndex),
                    };
                    setConfig({ questions: next });
                  }}
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              className="self-start text-xs font-medium text-primary hover:underline"
              onClick={() => {
                const next = [...questions];
                const options = [...(q.options || [])];
                const nextChar = String.fromCharCode(65 + options.length);
                options.push({ id: nextChar, text: `Option ${nextChar}` });
                next[qIndex] = { ...q, options };
                setConfig({ questions: next });
              }}
            >
              + Add option
            </button>
          </div>
        ))}
        <button
          type="button"
          className="self-start text-sm font-medium text-primary hover:underline"
          onClick={() =>
            setConfig({
              questions: [
                ...questions,
                {
                  id: `q${Date.now()}`,
                  number: questions.length + 1,
                  text: 'New question',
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
        >
          + Add multiple choice question
        </button>
      </div>
    );
  }

  if (type === 'CheckboxMultipleChoice') {
    const questions = config.questions || [];
    return (
      <div className="mt-4 flex flex-col gap-3">
        {questions.map((q, qIndex) => (
          <div key={q.id || qIndex} className="flex flex-col gap-2 rounded-md border border-border bg-secondary/40 p-3">
            <div className="flex items-center justify-between">
              <strong className="text-sm">Checkbox question {qIndex + 1}</strong>
              <button
                type="button"
                className="text-xs text-destructive hover:underline"
                onClick={() => setConfig({ questions: questions.filter((_, i) => i !== qIndex) })}
              >
                Remove
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel>Select limit</FieldLabel>
                <Input
                  type="number"
                  min={1}
                  value={q.limit ?? 2}
                  onChange={(e) => {
                    const next = [...questions];
                    next[qIndex] = { ...q, limit: Number(e.target.value) || 1 };
                    setConfig({ questions: next });
                  }}
                />
              </div>
              <div>
                <FieldLabel>Correct letters (comma separated)</FieldLabel>
                <Input
                  value={(q.correctAnswers || []).join(', ')}
                  onChange={(e) => {
                    const next = [...questions];
                    next[qIndex] = {
                      ...q,
                      correctAnswers: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    };
                    setConfig({ questions: next });
                  }}
                />
              </div>
            </div>
            <Input
              value={q.statement || ''}
              placeholder="Which TWO of the following…?"
              onChange={(e) => {
                const next = [...questions];
                next[qIndex] = { ...q, statement: e.target.value };
                setConfig({ questions: next });
              }}
            />
            {(q.options || []).map((opt, optIndex) => (
              <div key={opt.id || optIndex} className="flex items-center gap-2">
                <Input
                  className="w-14"
                  value={opt.id}
                  onChange={(e) => {
                    const next = [...questions];
                    const options = [...(q.options || [])];
                    options[optIndex] = { ...opt, id: e.target.value };
                    next[qIndex] = { ...q, options };
                    setConfig({ questions: next });
                  }}
                />
                <Input
                  value={opt.text || ''}
                  onChange={(e) => {
                    const next = [...questions];
                    const options = [...(q.options || [])];
                    options[optIndex] = { ...opt, text: e.target.value };
                    next[qIndex] = { ...q, options };
                    setConfig({ questions: next });
                  }}
                />
              </div>
            ))}
            <button
              type="button"
              className="self-start text-xs font-medium text-primary hover:underline"
              onClick={() => {
                const next = [...questions];
                const options = [...(q.options || [])];
                const nextChar = String.fromCharCode(65 + options.length);
                options.push({ id: nextChar, text: `Option ${nextChar}` });
                next[qIndex] = { ...q, options };
                setConfig({ questions: next });
              }}
            >
              + Add option
            </button>
          </div>
        ))}
        <button
          type="button"
          className="self-start text-sm font-medium text-primary hover:underline"
          onClick={() =>
            setConfig({
              questions: [
                ...questions,
                {
                  id: `q${Date.now()}`,
                  numbers: [1, 2],
                  statement: 'Which TWO of the following statements are true?',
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
        >
          + Add checkbox question
        </button>
      </div>
    );
  }

  if (type === 'MatchingTable') {
    const statements = config.statements || [];
    const options = config.options || [];
    const hideOptionsBox = Boolean(config.hideOptionsBox);
    return (
      <div className="mt-4 flex flex-col gap-4">
        <div className="flex flex-wrap gap-4 rounded-md border border-border bg-accent/40 p-3 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              checked={!hideOptionsBox}
              onChange={() => setConfig({ hideOptionsBox: false })}
            />
            Match people / features (show options box)
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="radio"
              checked={hideOptionsBox}
              onChange={() => setConfig({ hideOptionsBox: true })}
            />
            Match paragraphs (letters only)
          </label>
        </div>
        <div className="rounded-md border border-border bg-secondary/40 p-3">
          <strong className="text-sm">Matching options</strong>
          <div className="mt-2 flex flex-col gap-2">
            {options.map((opt, optIndex) => (
              <div key={optIndex} className="flex items-center gap-2">
                <Input
                  className="w-14"
                  value={opt.id}
                  onChange={(e) => {
                    const next = [...options];
                    next[optIndex] = { ...opt, id: e.target.value };
                    setConfig({ options: next });
                  }}
                />
                <Input
                  value={opt.text || ''}
                  placeholder="Option text"
                  onChange={(e) => {
                    const next = [...options];
                    next[optIndex] = { ...opt, text: e.target.value };
                    setConfig({ options: next });
                  }}
                />
                <button
                  type="button"
                  className="text-xs text-destructive"
                  onClick={() => setConfig({ options: options.filter((_, i) => i !== optIndex) })}
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              className="self-start text-xs font-medium text-primary hover:underline"
              onClick={() => {
                const nextChar = String.fromCharCode(65 + options.length);
                setConfig({ options: [...options, { id: nextChar, text: `Option ${nextChar}` }] });
              }}
            >
              + Add option
            </button>
          </div>
        </div>
        <div className="rounded-md border border-border bg-secondary/40 p-3">
          <strong className="text-sm">Statements</strong>
          <div className="mt-2 flex flex-col gap-2">
            {statements.map((stmt, sIndex) => (
              <div key={stmt.id || sIndex} className="flex items-center gap-2">
                <Input
                  value={stmt.text || ''}
                  placeholder="Statement"
                  onChange={(e) => {
                    const next = [...statements];
                    next[sIndex] = { ...stmt, text: e.target.value };
                    setConfig({ statements: next });
                  }}
                />
                <select
                  className="h-10 rounded-md border border-input bg-white px-2 text-sm"
                  value={stmt.correctAnswer || ''}
                  onChange={(e) => {
                    const next = [...statements];
                    next[sIndex] = { ...stmt, correctAnswer: e.target.value };
                    setConfig({ statements: next });
                  }}
                >
                  <option value="">Answer</option>
                  {options.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.id}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="text-xs text-destructive"
                  onClick={() => setConfig({ statements: statements.filter((_, i) => i !== sIndex) })}
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              className="self-start text-xs font-medium text-primary hover:underline"
              onClick={() =>
                setConfig({
                  statements: [
                    ...statements,
                    {
                      id: `q${Date.now()}`,
                      number: statements.length + 1,
                      text: 'New statement',
                      correctAnswer: options[0]?.id || 'A',
                    },
                  ],
                })
              }
            >
              + Add statement
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (type === 'HeadingsList') {
    const options = config.options || [];
    const correctAnswers = config.correctAnswers || {};
    const roman = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
    const blanks =
      (passageHtml || '').match(/\{\{([^}]+)\}\}/g)?.map((m) => m.slice(2, -2).trim()) || [];
    return (
      <div className="mt-4 flex flex-col gap-4">
        <div className="rounded-md border border-border bg-secondary/40 p-3">
          <strong className="text-sm">List of headings</strong>
          <div className="mt-2 flex flex-col gap-2">
            {options.map((opt, optIndex) => (
              <div key={optIndex} className="flex items-center gap-2">
                <Input
                  className="w-16"
                  value={opt.id}
                  onChange={(e) => {
                    const next = [...options];
                    next[optIndex] = { ...opt, id: e.target.value };
                    setConfig({ options: next });
                  }}
                />
                <Input
                  value={opt.text || ''}
                  placeholder="Heading text"
                  onChange={(e) => {
                    const next = [...options];
                    next[optIndex] = { ...opt, text: e.target.value };
                    setConfig({ options: next });
                  }}
                />
                <button
                  type="button"
                  className="text-xs text-destructive"
                  onClick={() => setConfig({ options: options.filter((_, i) => i !== optIndex) })}
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              className="self-start text-xs font-medium text-primary hover:underline"
              onClick={() => {
                const nextId = roman[options.length] || String(options.length + 1);
                setConfig({ options: [...options, { id: nextId, text: 'New heading' }] });
              }}
            >
              + Add heading
            </button>
          </div>
        </div>
        <div className="rounded-md border border-border bg-accent/30 p-3">
          <strong className="text-sm">Correct answers</strong>
          <p className="mt-1 mb-2 text-xs text-muted-foreground">
            Type <code>{'{{q1}}'}</code>, <code>{'{{q2}}'}</code> directly in the &quot;1. Reading passage&quot; content above to create drop zones for these headings. They will appear below automatically.
          </p>
          {blanks.length ? (
            <div className="grid gap-2">
              {blanks.map((qId) => (
                <div key={qId} className="flex items-center gap-2">
                  <span className="w-12 text-right text-sm font-semibold">{qId}</span>
                  <select
                    className="h-10 flex-1 rounded-md border border-input bg-white px-2 text-sm"
                    value={correctAnswers[qId] || ''}
                    onChange={(e) =>
                      setConfig({ correctAnswers: { ...correctAnswers, [qId]: e.target.value } })
                    }
                  >
                    <option value="">Select option</option>
                    {options.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.id}. {opt.text}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs italic text-muted-foreground">No {'{{q1}}'} placeholders found in passage.</div>
          )}
        </div>
      </div>
    );
  }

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
      <div className="mt-4 flex flex-col gap-4">
        <p className="text-xs text-muted-foreground">
          Put <code>{'{{q1}}'}</code> in a cell to create a blank.
        </p>
        <div className="overflow-x-auto rounded-md border border-border">
          <table className="w-full min-w-[480px] border-collapse text-sm">
            <thead>
              <tr>
                {headers.map((h, hIndex) => (
                  <th key={hIndex} className="border border-border bg-secondary p-1">
                    <div className="flex items-center">
                      <Input
                        value={h}
                        onChange={(e) => {
                          const next = [...headers];
                          next[hIndex] = e.target.value;
                          setConfig({ headers: next });
                        }}
                      />
                      <button
                        type="button"
                        className="px-1 text-destructive"
                        onClick={() => {
                          setConfig({
                            headers: headers.filter((_, i) => i !== hIndex),
                            rows: rows.map((r) => r.filter((_, i) => i !== hIndex)),
                          });
                        }}
                      >
                        ×
                      </button>
                    </div>
                  </th>
                ))}
                <th className="w-10 border border-border text-center">
                  <button
                    type="button"
                    className="text-lg font-bold text-primary"
                    onClick={() =>
                      setConfig({
                        headers: [...headers, `Col ${headers.length + 1}`],
                        rows: rows.map((r) => [...r, '']),
                      })
                    }
                  >
                    +
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rIndex) => (
                <tr key={rIndex}>
                  {row.map((cell, cIndex) => (
                    <td key={cIndex} className="border border-border p-1">
                      <textarea
                        value={cell}
                        rows={Math.max(cell.split('\n').length, 1)}
                        className="w-full min-h-[40px] rounded-md border border-input bg-white px-2 py-1 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:border-ring resize-y"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.stopPropagation();
                          }
                        }}
                        onChange={(e) => {
                          const next = rows.map((r) => [...r]);
                          next[rIndex][cIndex] = e.target.value;
                          setConfig({ rows: next });
                        }}
                      />
                    </td>
                  ))}
                  <td className="border border-border p-1 text-center">
                    <button
                      type="button"
                      className="text-xs text-destructive"
                      onClick={() => setConfig({ rows: rows.filter((_, i) => i !== rIndex) })}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => setConfig({ rows: [...rows, headers.map(() => '')] })}
        >
          Add row
        </Button>
        {blanks.length ? (
          <div className="rounded-md border border-border bg-accent/30 p-3">
            <strong className="text-sm">Correct answers</strong>
            <div className="mt-2 grid gap-2">
              {blanks.map((qId) => (
                <div key={qId} className="flex items-center gap-2">
                  <span className="w-12 text-right text-sm font-semibold">{qId}</span>
                  <Input
                    value={correctAnswers[qId] || ''}
                    onChange={(e) =>
                      setConfig({ correctAnswers: { ...correctAnswers, [qId]: e.target.value } })
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  if (type === 'FillInTheBlanks') {
    const templates = config.templates || [''];
    const correctAnswers = config.correctAnswers || {};
    const blanks =
      templates.join('\n').match(/\{\{([^}]+)\}\}/g)?.map((m) => m.slice(2, -2).trim()) || [];
    const htmlValue = templates.join('\n');
    return (
      <div className="mt-4 flex flex-col gap-4">
        <p className="text-xs text-muted-foreground">
          Type notes. Create a blank with <code>{'{{q1}}'}</code>, <code>{'{{q2}}'}</code>.
        </p>
        <div className="overflow-hidden rounded-md border border-input bg-white">
          <ReactQuill
            theme="snow"
            value={htmlValue}
            onChange={(val) => {
              if (val !== htmlValue) setConfig({ templates: [val] });
            }}
            modules={QUILL_MODULES}
          />
        </div>
        {blanks.length ? (
          <div className="rounded-md border border-border bg-accent/30 p-3">
            <strong className="text-sm">Correct answers</strong>
            <div className="mt-2 grid gap-2">
              {blanks.map((qId) => (
                <div key={qId} className="flex items-center gap-2">
                  <span className="w-12 text-right text-sm font-semibold">{qId}</span>
                  <Input
                    value={correctAnswers[qId] || ''}
                    onChange={(e) =>
                      setConfig({ correctAnswers: { ...correctAnswers, [qId]: e.target.value } })
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  if (type === 'DragAndDropSummary') {
    const templates = config.templates || [''];
    const options = config.options || [];
    const correctAnswers = config.correctAnswers || {};
    const blanks =
      templates.join('\n').match(/\{\{([^}]+)\}\}/g)?.map((m) => m.slice(2, -2).trim()) || [];
    const htmlValue = templates.join('\n');
    return (
      <div className="mt-4 flex flex-col gap-4">
        <div>
          <strong className="text-sm">Summary text</strong>
          <p className="mb-2 text-xs text-muted-foreground">
            Type the summary here. Insert drop zones with <code>{'{{q1}}'}</code>, <code>{'{{q2}}'}</code>.
          </p>
          <div className="overflow-hidden rounded-md border border-input bg-white">
            <ReactQuill
              theme="snow"
              value={htmlValue}
              onChange={(val) => {
                if (val !== htmlValue) setConfig({ templates: [val] });
              }}
              modules={QUILL_MODULES}
            />
          </div>
        </div>
        <div className="rounded-md border border-border bg-secondary/40 p-3">
          <strong className="text-sm">Word bank</strong>
          <div className="mt-2 flex flex-col gap-2">
            {options.map((opt, optIndex) => (
              <div key={optIndex} className="flex items-center gap-2">
                <Input
                  className="w-14"
                  value={opt.id}
                  onChange={(e) => {
                    const next = [...options];
                    next[optIndex] = { ...opt, id: e.target.value };
                    setConfig({ options: next });
                  }}
                />
                <Input
                  value={opt.text || ''}
                  onChange={(e) => {
                    const next = [...options];
                    next[optIndex] = { ...opt, text: e.target.value };
                    setConfig({ options: next });
                  }}
                />
                <button
                  type="button"
                  className="text-xs text-destructive"
                  onClick={() => setConfig({ options: options.filter((_, i) => i !== optIndex) })}
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              className="self-start text-xs font-medium text-primary hover:underline"
              onClick={() => {
                const nextChar = String.fromCharCode(65 + options.length);
                setConfig({ options: [...options, { id: nextChar, text: `Option ${nextChar}` }] });
              }}
            >
              + Add option
            </button>
          </div>
        </div>
        {blanks.length ? (
          <div className="rounded-md border border-border bg-accent/30 p-3">
            <strong className="text-sm">Correct answers</strong>
            <div className="mt-2 grid gap-2">
              {blanks.map((qId) => (
                <div key={qId} className="flex items-center gap-2">
                  <span className="w-12 text-right text-sm font-semibold">{qId}</span>
                  <select
                    className="h-10 flex-1 rounded-md border border-input bg-white px-2 text-sm"
                    value={correctAnswers[qId] || ''}
                    onChange={(e) =>
                      setConfig({ correctAnswers: { ...correctAnswers, [qId]: e.target.value } })
                    }
                  >
                    <option value="">Select option</option>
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
        ) : null}
      </div>
    );
  }

  return null;
}
