'use client';

import { useState } from 'react';
import { Sparkles, CheckCircle2, AlertTriangle, BookOpen, Layers, Check } from 'lucide-react';

const ANNOTATION_STYLES = {
  grammar: {
    card: 'bg-rose-50/80 border-rose-200 text-slate-900 shadow-xs',
    badge: 'bg-rose-100 text-rose-800 border-rose-200 font-semibold',
    originalLabel: 'text-rose-900 font-semibold',
    originalText: 'text-rose-800 line-through font-mono text-xs bg-rose-100/80 px-1.5 py-0.5 rounded border border-rose-200',
    suggestionBox: 'bg-white text-emerald-950 font-semibold px-2 py-1 rounded border border-emerald-300 shadow-2xs',
    explanation: 'text-slate-700 text-xs leading-relaxed',
  },
  vocabulary: {
    card: 'bg-sky-50/80 border-sky-200 text-slate-900 shadow-xs',
    badge: 'bg-sky-100 text-sky-800 border-sky-200 font-semibold',
    originalLabel: 'text-sky-900 font-semibold',
    originalText: 'text-sky-800 line-through font-mono text-xs bg-sky-100/80 px-1.5 py-0.5 rounded border border-sky-200',
    suggestionBox: 'bg-white text-emerald-950 font-semibold px-2 py-1 rounded border border-emerald-300 shadow-2xs',
    explanation: 'text-slate-700 text-xs leading-relaxed',
  },
  cohesion: {
    card: 'bg-amber-50/80 border-amber-200 text-slate-900 shadow-xs',
    badge: 'bg-amber-100 text-amber-800 border-amber-200 font-semibold',
    originalLabel: 'text-amber-900 font-semibold',
    originalText: 'text-amber-800 line-through font-mono text-xs bg-amber-100/80 px-1.5 py-0.5 rounded border border-amber-200',
    suggestionBox: 'bg-white text-emerald-950 font-semibold px-2 py-1 rounded border border-emerald-300 shadow-2xs',
    explanation: 'text-slate-700 text-xs leading-relaxed',
  },
  spelling: {
    card: 'bg-purple-50/80 border-purple-200 text-slate-900 shadow-xs',
    badge: 'bg-purple-100 text-purple-800 border-purple-200 font-semibold',
    originalLabel: 'text-purple-900 font-semibold',
    originalText: 'text-purple-800 line-through font-mono text-xs bg-purple-100/80 px-1.5 py-0.5 rounded border border-purple-200',
    suggestionBox: 'bg-white text-emerald-950 font-semibold px-2 py-1 rounded border border-emerald-300 shadow-2xs',
    explanation: 'text-slate-700 text-xs leading-relaxed',
  },
};

export default function AiEssayAnnotator({ essayText, aiEvaluation }) {
  const [activeTab, setActiveTab] = useState('annotated'); // 'annotated' | 'rewrite' | 'breakdown'

  if (!aiEvaluation || aiEvaluation.status !== 'completed') {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-6 text-center text-sm text-slate-600">
        <Sparkles className="mx-auto h-7 w-7 text-indigo-600 animate-pulse mb-2" />
        <p className="font-semibold text-slate-900">AI Evaluation in Progress...</p>
        <p className="text-xs text-slate-500 mt-1">Analyzing grammar, vocabulary, cohesion, and task achievement.</p>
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
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      {/* Premium Light Band Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-900 p-4 text-white shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-emerald-500 text-2xl font-black text-white shadow-md">
            {Number(overallBand).toFixed(1)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-white text-base">Estimated IELTS Band Score</h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 border border-emerald-400/30">
                <Sparkles className="h-3 w-3" /> Official Criteria
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">Evaluated by AI Examiner (Task Response, C&C, Lexical, Grammar)</p>
          </div>
        </div>

        {/* 4 Criteria Badges */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <div className="rounded-lg bg-slate-800 px-3 py-2 text-center border border-slate-700">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">TA / TR</span>
            <span className="text-base font-bold text-white">{Number(taskAchievement).toFixed(1)}</span>
          </div>
          <div className="rounded-lg bg-slate-800 px-3 py-2 text-center border border-slate-700">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">C & C</span>
            <span className="text-base font-bold text-white">{Number(coherenceCohesion).toFixed(1)}</span>
          </div>
          <div className="rounded-lg bg-slate-800 px-3 py-2 text-center border border-slate-700">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">Lexical</span>
            <span className="text-base font-bold text-white">{Number(lexicalResource).toFixed(1)}</span>
          </div>
          <div className="rounded-lg bg-slate-800 px-3 py-2 text-center border border-slate-700">
            <span className="block text-[10px] uppercase tracking-wider text-slate-400 font-bold">Grammar</span>
            <span className="text-base font-bold text-white">{Number(grammarAccuracy).toFixed(1)}</span>
          </div>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex border-b border-slate-200 text-sm font-semibold">
        <button
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 transition-colors ${
            activeTab === 'annotated'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
          onClick={() => setActiveTab('annotated')}
        >
          <BookOpen className="h-4 w-4" />
          Annotated Essay ({annotations?.length || 0})
        </button>
        <button
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 transition-colors ${
            activeTab === 'breakdown'
              ? 'border-indigo-600 text-indigo-600 font-bold'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
          onClick={() => setActiveTab('breakdown')}
        >
          <Layers className="h-4 w-4" />
          Feedback & Advice
        </button>
        {rewrittenEssay && (
          <button
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 transition-colors ${
              activeTab === 'rewrite'
                ? 'border-indigo-600 text-indigo-600 font-bold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
            onClick={() => setActiveTab('rewrite')}
          >
            <Sparkles className="h-4 w-4 text-amber-500" />
            Band 8.5+ Model Rewrite
          </button>
        )}
      </div>

      {/* Tab 1: Annotated Essay View */}
      {activeTab === 'annotated' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
            <span className="font-bold text-slate-900">Legend:</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border bg-rose-50 text-rose-800 border-rose-200 font-medium">🔴 Grammar</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border bg-sky-50 text-sky-800 border-sky-200 font-medium">🔵 Vocabulary</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border bg-amber-50 text-amber-800 border-amber-200 font-medium">🟡 Cohesion</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border bg-purple-50 text-purple-800 border-purple-200 font-medium">🟣 Spelling</span>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed whitespace-pre-wrap font-sans text-slate-800">
            {essayText}
          </div>

          {/* Clean Light Correction Cards */}
          {annotations && annotations.length > 0 ? (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Line-by-Line AI Corrections</h4>
              <div className="grid gap-3 sm:grid-cols-2">
                {annotations.map((item, idx) => {
                  const style = ANNOTATION_STYLES[item.type] || ANNOTATION_STYLES.grammar;
                  return (
                    <div
                      key={idx}
                      className={`rounded-xl border p-4 text-xs transition-shadow hover:shadow-md space-y-2 ${style.card}`}
                    >
                      <div className="flex items-center justify-between">
                        <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold capitalize border ${style.badge}`}>
                          {item.type} Error
                        </span>
                        <span className={style.originalText}>{item.originalText}</span>
                      </div>
                      
                      <div className="flex items-start gap-1.5 mt-1">
                        <span className="font-bold text-slate-700 shrink-0">💡 Fix:</span>
                        <span className={style.suggestionBox}>{item.suggestion}</span>
                      </div>

                      <p className={style.explanation}>{item.explanation}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 font-medium flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              No critical language errors detected in this essay!
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Feedback & Breakdown View */}
      {activeTab === 'breakdown' && (
        <div className="space-y-4">
          {generalFeedback && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">Examiner Overall Summary</h4>
              <p className="text-sm text-slate-800 leading-relaxed font-normal">{generalFeedback}</p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {/* Strengths */}
            {strengths && strengths.length > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800 mb-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" /> Key Strengths
                </h4>
                <ul className="space-y-2 text-xs text-slate-800">
                  {strengths.map((st, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-emerald-600 font-bold shrink-0">✓</span>
                      <span>{st}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Weaknesses */}
            {weaknesses && weaknesses.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-900 mb-2">
                  <AlertTriangle className="h-4 w-4 text-amber-600" /> Areas for Improvement
                </h4>
                <ul className="space-y-2 text-xs text-slate-800">
                  {weaknesses.map((wk, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="text-amber-600 font-bold shrink-0">!</span>
                      <span>{wk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Model Band 8.5+ Rewrite */}
      {activeTab === 'rewrite' && rewrittenEssay && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">High-Band Model Revision</h4>
            <span className="inline-flex items-center gap-1 text-xs text-indigo-700 font-semibold bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-100">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Polished C1/C2 Academic Standard
            </span>
          </div>
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-5 text-sm leading-relaxed whitespace-pre-wrap text-slate-800 font-sans shadow-2xs">
            {rewrittenEssay}
          </div>
        </div>
      )}
    </div>
  );
}
