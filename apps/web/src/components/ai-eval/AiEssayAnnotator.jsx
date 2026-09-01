'use client';

import { useState } from 'react';
import { Sparkles, CheckCircle2, AlertTriangle, BookOpen, Layers } from 'lucide-react';

const ANNOTATION_COLORS = {
  grammar: 'bg-red-100 text-red-800 border-red-300 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800',
  vocabulary: 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800',
  cohesion: 'bg-yellow-100 text-yellow-800 border-yellow-300 dark:bg-yellow-900/30 dark:text-yellow-300 dark:border-yellow-800',
  spelling: 'bg-purple-100 text-purple-800 border-purple-300 dark:bg-purple-900/30 dark:text-purple-300 dark:border-purple-800',
};

export default function AiEssayAnnotator({ essayText, aiEvaluation }) {
  const [activeTab, setActiveTab] = useState('annotated'); // 'annotated' | 'rewrite' | 'breakdown'
  const [selectedAnnotation, setSelectedAnnotation] = useState(null);

  if (!aiEvaluation || aiEvaluation.status !== 'completed') {
    return (
      <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        <Sparkles className="mx-auto h-8 w-8 text-primary animate-pulse mb-2" />
        <p className="font-medium text-foreground">AI Evaluation in progress...</p>
        <p className="text-xs">Analyzing grammar, vocabulary, cohesion, and task response.</p>
      </div>
    );
  }

  const {
    taskAchievement,
    coherenceCohesion,
    lexicalResource,
    grammarAccuracy,
    overallBand,
    generalFeedback,
    strengths,
    weaknesses,
    annotations = [],
    rewrittenEssay,
  } = aiEvaluation;

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm">
      {/* Overall Band Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg bg-primary/10 border border-primary/20 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-xl font-bold text-primary-foreground shadow-sm">
            {Number(overallBand).toFixed(1)}
          </div>
          <div>
            <h3 className="font-semibold text-foreground">Estimated IELTS Band Score</h3>
            <p className="text-xs text-muted-foreground">Evaluated by AI Examiner (Official Criteria)</p>
          </div>
        </div>

        {/* 4 Criteria Badges */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-md bg-background px-3 py-1.5 text-center border border-border">
            <span className="block text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">TA / TR</span>
            <span className="text-sm font-bold text-foreground">{Number(taskAchievement).toFixed(1)}</span>
          </div>
          <div className="rounded-md bg-background px-3 py-1.5 text-center border border-border">
            <span className="block text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">C & C</span>
            <span className="text-sm font-bold text-foreground">{Number(coherenceCohesion).toFixed(1)}</span>
          </div>
          <div className="rounded-md bg-background px-3 py-1.5 text-center border border-border">
            <span className="block text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Lexical</span>
            <span className="text-sm font-bold text-foreground">{Number(lexicalResource).toFixed(1)}</span>
          </div>
          <div className="rounded-md bg-background px-3 py-1.5 text-center border border-border">
            <span className="block text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Grammar</span>
            <span className="text-sm font-bold text-foreground">{Number(grammarAccuracy).toFixed(1)}</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border text-sm font-medium">
        <button
          className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm transition-colors ${
            activeTab === 'annotated'
              ? 'border-primary text-primary font-semibold'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
          onClick={() => setActiveTab('annotated')}
        >
          <BookOpen className="h-4 w-4" />
          Annotated Essay ({annotations?.length || 0})
        </button>
        <button
          className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm transition-colors ${
            activeTab === 'breakdown'
              ? 'border-primary text-primary font-semibold'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
          onClick={() => setActiveTab('breakdown')}
        >
          <Layers className="h-4 w-4" />
          Feedback & Advice
        </button>
        {rewrittenEssay && (
          <button
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2 text-sm transition-colors ${
              activeTab === 'rewrite'
                ? 'border-primary text-primary font-semibold'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => setActiveTab('rewrite')}
          >
            <Sparkles className="h-4 w-4 text-amber-500" />
            Band 8.5+ Model Rewrite
          </button>
        )}
      </div>

      {/* Tab Content 1: Annotated Essay */}
      {activeTab === 'annotated' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
            <span className="font-semibold text-foreground">Legend:</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-red-100 text-red-800 border-red-300">🔴 Grammar</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-blue-100 text-blue-800 border-blue-300">🔵 Vocabulary Upgrade</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border bg-yellow-100 text-yellow-800 border-yellow-300">🟡 Cohesion</span>
          </div>

          <div className="rounded-lg border border-border bg-secondary/20 p-4 text-sm leading-relaxed whitespace-pre-wrap font-sans">
            {essayText}
          </div>

          {/* Detailed Annotations List */}
          {annotations && annotations.length > 0 ? (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Line-by-Line AI Corrections</h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {annotations.map((item, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg border p-3 text-xs transition-shadow hover:shadow-sm ${
                      ANNOTATION_COLORS[item.type] || ANNOTATION_COLORS.grammar
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span className="capitalize">{item.type} Error</span>
                      <span className="line-through opacity-70">{item.originalText}</span>
                    </div>
                    <p className="mt-1 font-medium text-foreground">💡 Suggestion: <span className="underline">{item.suggestion}</span></p>
                    <p className="mt-1 opacity-90">{item.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">No critical language errors detected!</p>
          )}
        </div>
      )}

      {/* Tab Content 2: Feedback & Advice */}
      {activeTab === 'breakdown' && (
        <div className="space-y-4">
          {generalFeedback && (
            <div className="rounded-lg border border-border bg-secondary/30 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Examiner Overall Summary</h4>
              <p className="text-sm text-foreground leading-relaxed">{generalFeedback}</p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {/* Strengths */}
            {strengths && strengths.length > 0 && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 dark:bg-emerald-950/20 dark:border-emerald-800">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-2">
                  <CheckCircle2 className="h-4 w-4" /> Key Strengths
                </h4>
                <ul className="space-y-1.5 text-xs text-foreground list-disc list-inside">
                  {strengths.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Weaknesses */}
            {weaknesses && weaknesses.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-4 dark:bg-amber-950/20 dark:border-amber-800">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-amber-300 mb-2">
                  <AlertTriangle className="h-4 w-4" /> Areas for Improvement
                </h4>
                <ul className="space-y-1.5 text-xs text-foreground list-disc list-inside">
                  {weaknesses.map((wk, idx) => (
                    <li key={idx}>{wk}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab Content 3: Band 9 Rewrite */}
      {activeTab === 'rewrite' && rewrittenEssay && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">High-Band Model Revision</h4>
            <span className="text-xs text-primary font-medium">Polished C1/C2 Academic Standard</span>
          </div>
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
            {rewrittenEssay}
          </div>
        </div>
      )}
    </div>
  );
}
