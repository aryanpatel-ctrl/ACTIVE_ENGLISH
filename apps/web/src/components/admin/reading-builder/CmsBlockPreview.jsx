'use client';

import { useEffect, useState } from 'react';
import { cmsBlocksToQuestions } from '@ielts/shared';
import QuestionRenderer from '@/components/reading/shell/QuestionRenderer';
import Instructions from '@/components/reading/shared/Instructions';
import DragAndDropSummary from '@/components/reading/questions/DragAndDropSummary';
import '@/components/reading/shell/styles/ielts-cbt.css';
import '@/components/reading/shell/styles/ielts-cbt-app.css';

function slotNumbers(mapped) {
  return mapped.flatMap((item) =>
    Array.isArray(item.numbers) && item.numbers.length ? item.numbers : [item.number],
  );
}

function CmsDndPreview({ block }) {
  const [answers, setAnswers] = useState({});
  const templates = block.config?.templates || [];
  const options = block.config?.options || [];
  const hasBlank = templates.join('\n').includes('{{');

  useEffect(() => {
    setAnswers({});
  }, [block.id]);

  if (!hasBlank || options.length < 1) {
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        Live preview appears once this block has drop zones like {'{{q1}}'} and at least one word-bank option.
      </p>
    );
  }

  return (
    <div className="mt-4 border-t border-dashed border-border pt-4">
      <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        Live student preview
      </p>
      <div className="archive-exam archive-exam-reading ielts-reading-test-form rounded-md border border-border bg-white p-4">
        <DragAndDropSummary
          instruction={block.config?.instruction}
          templates={templates}
          options={options}
          answers={answers}
          onAnswerChange={(number, value) =>
            setAnswers((prev) => ({ ...prev, [number]: value }))
          }
        />
      </div>
    </div>
  );
}

export default function CmsBlockPreview({ block }) {
  if (!block) return null;

  if (block.type === 'DragAndDropSummary') {
    return <CmsDndPreview block={block} />;
  }

  let mapped = [];
  try {
    mapped = cmsBlocksToQuestions([block], 1, { renumber: false });
  } catch {
    mapped = [];
  }

  if (!mapped.length) {
    return (
      <p className="mt-3 text-xs text-muted-foreground">
        Live preview appears once this block has enough questions, options, and answers.
      </p>
    );
  }

  const first = mapped[0];
  const prim = String(first.payload?.primitive || '');
  const isChoiceGroup = prim === 'radio_select' || prim === 'checkbox_multi';
  const nums = slotNumbers(mapped);
  const heading =
    nums.length > 1 ? `Questions ${nums[0]}–${nums[nums.length - 1]}` : `Question ${nums[0]}`;

  return (
    <div className="mt-4 border-t border-dashed border-border pt-4">
      <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        Live student preview
      </p>
      <div className="archive-exam archive-exam-reading ielts-reading-test-form rounded-md border border-border bg-white p-4">
        {isChoiceGroup ? (
          <div className="ielts-reading-questions">
            <h2 className="ielts-reading-question-section-heading">{heading}</h2>
            {first.payload?.instructions ? (
              <div className="ielts-reading-question-section-content">
                <Instructions text={first.payload.instructions} />
              </div>
            ) : null}
            <div className="ielts-reading-questions-list">
              {mapped.map((item) => (
                <QuestionRenderer
                  key={`${item.questionType}-${item.number}`}
                  payload={item.payload}
                  value={null}
                  onChange={() => {}}
                  disabled
                  questionNumber={item.number}
                  hideInstructions
                />
              ))}
            </div>
          </div>
        ) : (
          mapped.map((item) => (
            <QuestionRenderer
              key={`${item.questionType}-${item.number}`}
              payload={item.payload}
              value={null}
              onChange={() => {}}
              disabled
              questionNumber={item.number}
            />
          ))
        )}
      </div>
    </div>
  );
}
