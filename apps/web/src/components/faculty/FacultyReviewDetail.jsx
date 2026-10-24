'use client';

import LateSyncNotice from '@/components/ui/LateSyncNotice';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Info,
  Layers,
  PenLine,
  Sparkles,
  Trophy,
  User,
} from 'lucide-react';
import {
  claimFacultySubmission,
  getFacultySubmission,
  scoreFacultySubmission,
} from '@/lib/auth-client';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { cn } from '@/lib/cn';
import AiEssayAnnotator from '@/components/ai-eval/AiEssayAnnotator';

const BAND_OPTIONS = Array.from({ length: 19 }, (_, i) => i * 0.5);

const CRITERIA = [
  {
    key: 'taskAchievement',
    label: 'Task Achievement / Response',
    code: 'TA / TR',
    hint: 'Task 1: covers key features & overview · Task 2: fully addresses all prompt parts',
    color: 'border-l-[#1967d2]',
  },
  {
    key: 'coherenceCohesion',
    label: 'Coherence & Cohesion',
    code: 'CC',
    hint: 'Logical sequencing, effective paragraphing, range of cohesive devices',
    color: 'border-l-[#137333]',
  },
  {
    key: 'lexicalResource',
    label: 'Lexical Resource',
    code: 'LR',
    hint: 'Range and precision of vocabulary, collocation, control of spelling',
    color: 'border-l-[#7e22ce]',
  },
  {
    key: 'grammarAccuracy',
    label: 'Grammatical Range & Accuracy',
    code: 'GRA',
    hint: 'Variety of complex structures, punctuation, frequency of error-free sentences',
    color: 'border-l-[#b06000]',
  },
];

function roundIeltsBand(average) {
  const floored = Math.floor(average);
  const fraction = average - floored;
  if (fraction < 0.25) return floored;
  if (fraction < 0.75) return floored + 0.5;
  return floored + 1;
}

export default function FacultyReviewDetail({ submissionId }) {
  const router = useRouter();
  const [row, setRow] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [form, setForm] = useState({
    taskAchievement: 6,
    coherenceCohesion: 6,
    lexicalResource: 6,
    grammarAccuracy: 6,
    feedbackText: '',
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const data = await getFacultySubmission(submissionId);
        if (cancelled) return;
        setRow(data);
        if (data.score) {
          setForm({
            taskAchievement: data.score.taskAchievement,
            coherenceCohesion: data.score.coherenceCohesion,
            lexicalResource: data.score.lexicalResource,
            grammarAccuracy: data.score.grammarAccuracy,
            feedbackText: data.score.feedbackText || '',
          });
        }
        if (data.status === 'pending') {
          const claimed = await claimFacultySubmission(submissionId);
          if (!cancelled) setRow(claimed);
        }
      } catch (err) {
        if (!cancelled) {
          toast.error(err instanceof Error ? err.message : 'Failed to load submission');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [submissionId]);

  const rawAverage = useMemo(() => {
    return (
      (Number(form.taskAchievement) +
        Number(form.coherenceCohesion) +
        Number(form.lexicalResource) +
        Number(form.grammarAccuracy)) /
      4
    );
  }, [form]);

  const previewBand = useMemo(() => {
    return roundIeltsBand(rawAverage);
  }, [rawAverage]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const saved = await scoreFacultySubmission(submissionId, {
        taskAchievement: Number(form.taskAchievement),
        coherenceCohesion: Number(form.coherenceCohesion),
        lexicalResource: Number(form.lexicalResource),
        grammarAccuracy: Number(form.grammarAccuracy),
        feedbackText: form.feedbackText,
      });
      setRow(saved);
      toast.success(
        `Band ${Number(saved.savedBandScore ?? saved.score?.bandScore).toFixed(1)} published successfully!`,
      );
      setTimeout(() => router.push('/faculty/reviews?status=reviewed'), 900);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save score');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyEssay = () => {
    if (!row?.essayText) return;
    navigator.clipboard.writeText(row.essayText);
    setCopied(true);
    toast.success('Candidate response copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleApplyAiDraft = () => {
    if (!row?.aiEvaluation) {
      toast.error('AI evaluation not available for this submission yet.');
      return;
    }
    const ai = row.aiEvaluation;
    setForm({
      taskAchievement: ai.taskAchievement ?? 6,
      coherenceCohesion: ai.coherenceCohesion ?? 6,
      lexicalResource: ai.lexicalResource ?? 6,
      grammarAccuracy: ai.grammarAccuracy ?? 6,
      feedbackText: ai.generalFeedback || '',
    });
    toast.success('Applied AI draft criteria scores and examiner commentary!');
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48 rounded-xl bg-[#f0f1f2]" />
        <Skeleton className="h-24 rounded-xl bg-[#f0f1f2]" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-96 rounded-xl bg-[#f0f1f2]" />
          <Skeleton className="h-96 rounded-xl bg-[#f0f1f2]" />
        </div>
      </div>
    );
  }

  if (!row) {
    return (
      <div className="space-y-4">
        <Link
          href="/faculty/reviews"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1967d2] hover:underline"
        >
          <ArrowLeft className="size-3.5" /> Back to review queue
        </Link>
        <div className="rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-12 text-center text-xs text-[#565b61]">
          Submission not found or you do not have permission to view it.
        </div>
      </div>
    );
  }

  const readOnly = row?.status === 'reviewed';
  const isTask2 = row?.taskType === 'task2';
  const partLabel = isTask2 ? 'Task 2 (Essay)' : 'Task 1 (Report)';
  const minWords = isTask2 ? 250 : 150;

  return (
    <div className="space-y-6">
      {/* ── Top Back Button & Header ── */}
      <div className="space-y-3">
        <Link
          href="/faculty/reviews"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#565b61] hover:text-[#1f2328] transition-colors"
        >
          <ArrowLeft className="size-3.5" />
          <span>Back to Writing Queue</span>
        </Link>

        <LateSyncNotice at={row.attemptLateSyncedAt} />

        {/* ── Candidate & Paper Metadata Card ── */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-full bg-[#1f2328] text-sm font-bold text-white shadow-2xs">
              {row.student?.fullName
                ?.split(/\s+/)
                .slice(0, 1)
                .map((p) => p[0])
                .join('')
                .toUpperCase() || 'S'}
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-semibold text-[#1f2328]">
                  {row.student?.fullName}
                </h1>
                <span className="inline-flex rounded-full border border-[#e2e4e7] bg-[#f8f9fa] px-2 py-0.5 text-[10px] font-semibold text-[#383d45]">
                  {partLabel}
                </span>
                <span className={cn(
                  'inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                  readOnly
                    ? 'border-[#ceead6] bg-[#f6fcf8] text-[#137333]'
                    : 'border-[#d2e3fc] bg-[#f8fbff] text-[#1967d2]',
                )}>
                  {readOnly ? `Scored: Band ${Number(row.score?.bandScore).toFixed(1)}` : 'In Grading'}
                </span>
              </div>
              <p className="text-xs text-[#565b61] mt-0.5">
                {row.paper?.title} · <span className="text-[#8c8c8c]">{row.student?.email}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold',
              row.wordCount >= minWords
                ? 'border-[#ceead6] bg-[#e6f4ea] text-[#137333]'
                : 'border-[#feefc3] bg-[#fffdf7] text-[#b06000]',
            )}>
              <FileText className="size-3.5" />
              {row.wordCount} words (Req: {minWords}+)
            </span>
          </div>
        </div>
      </div>

      {/* ── AI Annotator Module (if available) ── */}
      {row?.aiEvaluation && (
        <AiEssayAnnotator
          essayText={row.essayText}
          aiEvaluation={row.aiEvaluation}
        />
      )}

      {/* ── 2-Column Split Workspace ── */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left Column: Prompt + Student Essay Answer */}
        <div className="space-y-4">
          {/* Prompt Section */}
          <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#f0f1f2]">
              <span className="text-xs font-semibold text-[#1f2328] uppercase tracking-wider">
                Official Exam Prompt
              </span>
              <span className="text-[11px] font-medium text-[#565b61]">
                {partLabel}
              </span>
            </div>

            <div className="mt-3 text-xs leading-relaxed text-[#1f2328] whitespace-pre-wrap">
              {row?.prompt?.promptText || 'No specific prompt stored for this task.'}
            </div>

            {row?.prompt?.chartImageUrl && (
              <div className="mt-3 overflow-hidden rounded-lg border border-[#e5e7eb] bg-[#f8f9fa] p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={row.prompt.chartImageUrl}
                  alt="Task illustration chart"
                  className="max-h-72 w-full object-contain rounded"
                />
              </div>
            )}
          </div>

          {/* Student Answer Section */}
          <div className="rounded-xl border border-[#e5e7eb] bg-white p-4 shadow-2xs">
            <div className="flex items-center justify-between pb-2.5 border-b border-[#f0f1f2]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[#1f2328] uppercase tracking-wider">
                  Candidate Submission
                </span>
                <span className="text-[11px] text-[#565b61]">
                  ({row.wordCount} words)
                </span>
              </div>

              <button
                type="button"
                onClick={handleCopyEssay}
                className="inline-flex items-center gap-1 rounded-md border border-[#dadce0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#565b61] hover:bg-[#f8f9fa] transition-colors shadow-2xs"
                title="Copy essay"
              >
                <Copy className="size-3" />
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            <div className="mt-3 max-h-[32rem] overflow-y-auto rounded-lg border border-[#e5e7eb] bg-[#fafafa] p-4 text-xs font-normal leading-relaxed text-[#1f2328] whitespace-pre-wrap select-text">
              {row?.essayText?.trim() || '(Empty candidate response)'}
            </div>
          </div>
        </div>

        {/* Right Column: Examiner Scoring Console */}
        <div className="space-y-4">
          <div className="rounded-xl border border-[#e5e7eb] bg-white p-5 shadow-2xs flex flex-col justify-between">
            <div>
              {/* Console Header */}
              <div className="flex items-center justify-between pb-3 border-b border-[#f0f1f2]">
                <div>
                  <h2 className="text-xs font-semibold text-[#1f2328] uppercase tracking-wider">
                    Examiner Scoring Rubric
                  </h2>
                  <p className="text-[11px] text-[#565b61]">
                    Grade each IELTS criterion from 0.0 to 9.0 (in 0.5 increments).
                  </p>
                </div>

                {!readOnly && row?.aiEvaluation && (
                  <button
                    type="button"
                    onClick={handleApplyAiDraft}
                    className="inline-flex items-center gap-1 rounded-full border border-[#e9d5ff] bg-[#f3e8ff] px-3 py-1 text-xs font-semibold text-[#7e22ce] hover:bg-[#ebd5ff] transition-colors shadow-2xs"
                  >
                    <Sparkles className="size-3 text-[#7e22ce]" />
                    <span>Apply AI Draft</span>
                  </button>
                )}
              </div>

              {/* Live Calculated Band Score Banner */}
              <div className="my-4 flex items-center justify-between rounded-xl border border-[#d2e3fc] bg-[#f8fbff] p-3.5">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#1967d2]">
                    Calculated Overall Band
                  </p>
                  <p className="text-[11px] text-[#565b61]">
                    Average: {rawAverage.toFixed(2)} → IELTS Rounded:
                  </p>
                </div>
                <span className="text-2xl font-black text-[#1967d2] tabular-nums">
                  Band {previewBand.toFixed(1)}
                </span>
              </div>

              {/* 4 Criteria Inputs */}
              <div className="space-y-3.5">
                {CRITERIA.map((criterion) => (
                  <div
                    key={criterion.key}
                    className={cn(
                      'rounded-lg border border-[#e5e7eb] border-l-3 bg-[#fafafa] p-3 space-y-1.5 transition-all',
                      criterion.color,
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#1f2328]">
                          {criterion.label}
                        </span>
                        <span className="text-[10px] font-bold uppercase text-[#565b61]">
                          ({criterion.code})
                        </span>
                      </div>
                      <span className="text-xs font-bold text-[#1967d2] tabular-nums">
                        Band {Number(form[criterion.key]).toFixed(1)}
                      </span>
                    </div>

                    <p className="text-[10.5px] text-[#565b61]">
                      {criterion.hint}
                    </p>

                    <select
                      className="h-8 w-full rounded-md border border-[#d8dce0] bg-white px-2.5 text-xs text-[#1f2328] focus:border-[#1967d2] focus:outline-none"
                      disabled={readOnly}
                      value={form[criterion.key]}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          [criterion.key]: Number(e.target.value),
                        }))
                      }
                    >
                      {BAND_OPTIONS.map((band) => (
                        <option key={band} value={band}>
                          Band {band.toFixed(1)}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}

                {/* Examiner Feedback Textarea */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <label htmlFor="feedback" className="text-xs font-semibold text-[#1f2328]">
                      Examiner Qualitative Feedback
                    </label>
                    <span className="text-[10.5px] text-[#8c8c8c]">
                      Shared on candidate results sheet
                    </span>
                  </div>
                  <textarea
                    id="feedback"
                    rows={4}
                    disabled={readOnly}
                    value={form.feedbackText}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, feedbackText: e.target.value }))
                    }
                    placeholder="Provide specific feedback on strengths, task response, vocabulary usage, and grammar improvements…"
                    className="w-full rounded-lg border border-[#d8dce0] bg-white p-3 text-xs text-[#1f2328] placeholder:text-[#8c8c8c] focus:border-[#1967d2] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="mt-6 border-t border-[#f0f1f2] pt-4">
              {!readOnly ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full border border-[#1967d2] bg-[#1967d2] px-4 text-xs font-semibold text-white shadow-2xs hover:bg-[#1557b0] disabled:opacity-50 transition-colors"
                >
                  <Trophy className="size-4" />
                  <span>
                    {saving ? 'Publishing Band…' : `Release Official Band ${previewBand.toFixed(1)}`}
                  </span>
                </button>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-[#ceead6] bg-[#f6fcf8] p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#137333]">
                    <CheckCircle2 className="size-4" />
                    <span>Graded & Published (Band {Number(row?.score?.bandScore ?? 0).toFixed(1)})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => router.push('/faculty/reviews')}
                    className="text-xs font-semibold text-[#1967d2] hover:underline"
                  >
                    Next Submission →
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
