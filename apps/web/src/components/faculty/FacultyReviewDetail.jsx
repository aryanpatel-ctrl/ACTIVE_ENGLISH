'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  claimFacultySubmission,
  getFacultySubmission,
  scoreFacultySubmission,
} from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

const BAND_OPTIONS = Array.from({ length: 19 }, (_, i) => i * 0.5);

const CRITERIA = [
  {
    key: 'taskAchievement',
    label: 'Task Achievement / Response',
    hint: 'Task 1 Achievement · Task 2 Response',
  },
  {
    key: 'coherenceCohesion',
    label: 'Coherence & Cohesion',
    hint: 'Organisation, paragraphing, linking',
  },
  {
    key: 'lexicalResource',
    label: 'Lexical Resource',
    hint: 'Vocabulary range and accuracy',
  },
  {
    key: 'grammarAccuracy',
    label: 'Grammatical Range & Accuracy',
    hint: 'Structures, control, errors',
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
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
      setError('');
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
          setError(err instanceof Error ? err.message : 'Failed to load submission');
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

  const previewBand = useMemo(() => {
    const average =
      (Number(form.taskAchievement) +
        Number(form.coherenceCohesion) +
        Number(form.lexicalResource) +
        Number(form.grammarAccuracy)) /
      4;
    return roundIeltsBand(average);
  }, [form]);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const saved = await scoreFacultySubmission(submissionId, {
        taskAchievement: Number(form.taskAchievement),
        coherenceCohesion: Number(form.coherenceCohesion),
        lexicalResource: Number(form.lexicalResource),
        grammarAccuracy: Number(form.grammarAccuracy),
        feedbackText: form.feedbackText,
      });
      setRow(saved);
      setMessage(`Saved — Band ${Number(saved.savedBandScore ?? saved.score?.bandScore).toFixed(1)}`);
      setTimeout(() => router.push('/faculty/reviews?status=reviewed'), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save score');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  if (error && !row) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link href="/faculty/reviews">← Back to queue</Link>
        </Button>
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      </div>
    );
  }

  const readOnly = row?.status === 'reviewed';
  const partLabel = row?.taskType === 'task2' ? 'Part 2' : 'Part 1';

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/faculty/reviews">← Back to queue</Link>
        </Button>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {partLabel} · {row?.student?.fullName} · {row?.wordCount} words
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">
            {row?.paper?.title}
          </h1>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {message ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {message}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-xl border border-border bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Prompt
          </h2>
          <div className="space-y-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {row?.prompt?.promptText || 'No prompt text stored for this task.'}
          </div>
          {row?.prompt?.chartImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={row.prompt.chartImageUrl}
              alt="Task chart"
              className="max-h-72 w-full rounded-lg border border-border object-contain"
            />
          ) : null}

          <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
            Student answer
          </h2>
          <div className="max-h-[28rem] overflow-auto rounded-lg border border-border bg-secondary/30 p-4 text-sm leading-relaxed whitespace-pre-wrap">
            {row?.essayText?.trim() || '(Empty response)'}
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-border bg-white p-5 shadow-sm">
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Scoring rubric
            </h2>
            <p className="text-sm font-semibold tabular-nums">
              Preview band: {previewBand.toFixed(1)}
            </p>
          </div>

          <div className="space-y-4">
            {CRITERIA.map((criterion) => (
              <label key={criterion.key} className="block space-y-1.5">
                <span className="text-sm font-medium">{criterion.label}</span>
                <span className="block text-xs text-muted-foreground">
                  {criterion.hint}
                </span>
                <select
                  className="h-10 w-full rounded-md border border-border bg-white px-3 text-sm"
                  disabled={readOnly}
                  value={form[criterion.key]}
                  onChange={(event) =>
                    setForm((prev) => ({
                      ...prev,
                      [criterion.key]: Number(event.target.value),
                    }))
                  }
                >
                  {BAND_OPTIONS.map((band) => (
                    <option key={band} value={band}>
                      {band.toFixed(1)}
                    </option>
                  ))}
                </select>
              </label>
            ))}

            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Feedback</span>
              <textarea
                className="min-h-32 w-full rounded-md border border-border bg-white px-3 py-2 text-sm"
                disabled={readOnly}
                value={form.feedbackText}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, feedbackText: event.target.value }))
                }
                placeholder="Optional comments for the student…"
              />
            </label>
          </div>

          {!readOnly ? (
            <Button className="w-full" disabled={saving} onClick={handleSave}>
              {saving ? 'Saving…' : `Release band ${previewBand.toFixed(1)}`}
            </Button>
          ) : (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              Reviewed — Band {Number(row?.score?.bandScore ?? 0).toFixed(1)}
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
