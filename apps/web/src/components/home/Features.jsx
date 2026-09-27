'use client';

import { useState } from 'react';
import {
  FileText,
  Headphones,
  Mic,
} from 'lucide-react';
import { cn } from '@/lib/cn';

export default function Features() {
  // Feature 1 Tabs
  const [f1Tab, setF1Tab] = useState('answers'); // 'answers' | 'upload' | 'forms'

  // Feature 4 Comms Tabs
  const [commsTab, setCommsTab] = useState('answers'); // 'answers' | 'actions' | 'tickets'

  // Feature 5 Voice Accent
  const [voiceAccent, setVoiceAccent] = useState('uk'); // 'uk' | 'au' | 'us'

  return (
    <div id="features">
      {/* ── SECTION 3: WHAT WE DO FLOW DIAGRAM (Exact Copperlane Section 3) ── */}
      <section className="bg-sand py-20 lg:py-28">
        <div className="max-w-content mx-auto px-6">
          <div className="mb-3 lg:mb-5">
            <p className="text-accent text-sm font-semibold tracking-wider uppercase">
              What we do
            </p>
          </div>
          <div className="mb-10 lg:mb-14">
            <h2 className="text-ink max-w-2xl text-2xl leading-tight font-normal tracking-tight sm:text-3xl lg:text-4xl">
              An AI platform that simulates the IELTS CBT exam format and evaluates essays in seconds.
            </h2>
          </div>

          <div className="border-charcoal/15 bg-cream relative overflow-hidden rounded-3xl border p-4 shadow-sm lg:p-6">
            <div className="border-charcoal/20 bg-sand relative h-[480px] overflow-hidden rounded-2xl border sm:h-[420px] lg:h-[420px]">
              {/* Desktop Nodes */}
              <div className="hidden lg:block">
                <div className="border-charcoal/25 bg-paper absolute top-1/2 left-[10%] z-30 -translate-x-1/2 -translate-y-1/2 rounded-xl border px-6 py-4 text-center shadow-md">
                  <p className="text-ink text-base font-bold tracking-wider">Candidate</p>
                  <p className="text-[10px] text-charcoal/60">Practicing IELTS CBT</p>
                </div>

                <div className="border-charcoal/25 bg-paper absolute top-1/2 left-[90%] z-30 -translate-x-1/2 -translate-y-1/2 rounded-xl border px-6 py-4 text-center shadow-md">
                  <p className="text-ink text-base font-bold tracking-wider">Faculty / Institute</p>
                  <p className="text-[10px] text-charcoal/60">Review & Proctoring</p>
                </div>

                {/* SVG Curves */}
                <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 10 50 Q 30 15 50 15" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 50 15 Q 69 15 88 50" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 10 50 Q 30 28 50 28" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 50 28 Q 69 28 88 50" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 10 50 Q 30 41 50 41" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 50 41 Q 69 41 88 50" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 10 50 Q 30 54 50 54" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 50 54 Q 69 54 88 50" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 10 50 Q 30 67 50 67" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 50 67 Q 69 67 88 50" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 10 50 Q 30 80 50 80" />
                  <path fill="none" stroke="rgba(50, 47, 45, 0.3)" strokeWidth="0.3" d="M 50 80 Q 69 80 88 50" />
                </svg>

                {/* Floating Pills */}
                <div className="border-charcoal/20 bg-paper text-ink/90 absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border px-3.5 py-1.5 text-center text-xs font-medium whitespace-nowrap shadow-sm" style={{ top: '15%', left: '50%' }}>
                  what&apos;s my Task 2 score?
                </div>
                <div className="border-charcoal/20 bg-paper text-ink/90 absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border px-3.5 py-1.5 text-center text-xs font-medium whitespace-nowrap shadow-sm" style={{ top: '28%', left: '50%' }}>
                  split-screen passage 1
                </div>
                <div className="border-charcoal/20 bg-paper text-ink/90 absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border px-3.5 py-1.5 text-center text-xs font-medium whitespace-nowrap shadow-sm" style={{ top: '41%', left: '50%' }}>
                  lossless audio sync
                </div>
                <div className="border-charcoal/20 bg-paper text-ink/90 absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border px-3.5 py-1.5 text-center text-xs font-medium whitespace-nowrap shadow-sm" style={{ top: '54%', left: '50%' }}>
                  4-criterion AI rubric
                </div>
                <div className="border-charcoal/20 bg-paper text-ink/90 absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border px-3.5 py-1.5 text-center text-xs font-medium whitespace-nowrap shadow-sm" style={{ top: '67%', left: '50%' }}>
                  raw 36/40 → Band 8.5
                </div>
                <div className="border-charcoal/20 bg-paper text-ink/90 absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border px-3.5 py-1.5 text-center text-xs font-medium whitespace-nowrap shadow-sm" style={{ top: '80%', left: '50%' }}>
                  strict 60-min server timer
                </div>

                {/* Center IeltsEdge Node */}
                <div className="border-accent bg-paper absolute top-1/2 left-1/2 z-25 -translate-x-1/2 -translate-y-1/2 rounded-xl border-2 px-6 py-4 text-center shadow-lg">
                  <p className="text-accent text-base font-bold tracking-wider">IeltsEdge CBT</p>
                </div>
              </div>

              {/* Mobile View */}
              <div className="lg:hidden flex flex-col justify-between h-full py-4">
                <div className="border-charcoal/25 bg-paper mx-auto rounded-xl border px-4 py-2.5 text-center shadow-md">
                  <p className="text-ink text-sm font-bold tracking-wider">Candidate</p>
                </div>
                <div className="flex flex-wrap gap-2 justify-center my-4">
                  <span className="border-charcoal/20 bg-paper rounded-full border px-3 py-1 text-[11px] text-ink font-medium">split-screen reading</span>
                  <span className="border-charcoal/20 bg-paper rounded-full border px-3 py-1 text-[11px] text-ink font-medium">4-criterion AI rubric</span>
                  <span className="border-charcoal/20 bg-paper rounded-full border px-3 py-1 text-[11px] text-ink font-medium">Band 9.0 rating</span>
                </div>
                <div className="border-accent bg-paper mx-auto rounded-xl border-2 px-5 py-3 text-center shadow-lg">
                  <p className="text-accent text-sm font-bold tracking-wider">IeltsEdge CBT</p>
                </div>
                <div className="border-charcoal/25 bg-paper mx-auto mt-4 rounded-xl border px-4 py-2.5 text-center shadow-md">
                  <p className="text-ink text-sm font-bold tracking-wider">Faculty / Institute</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 4: 5 SUB-SECTIONS OF COPPERLANE FEATURES ── */}
      <section className="bg-sand">
        <div className="max-w-content mx-auto px-6">
          {/* ── SUB-SECTION 0: CANDIDATE EXPERIENCE (Exact Copperlane Feature 1) ── */}
          <section className="flex py-16 max-lg:flex-col lg:flex-row lg:py-24">
            <div className="flex w-full flex-col justify-between pb-8 lg:w-1/2 lg:pr-16 lg:pb-0">
              <div>
                <p className="text-accent mb-3 text-sm font-medium tracking-wide uppercase">
                  Candidate Experience
                </p>
                <h2 className="text-ink text-2xl font-normal tracking-tight sm:text-3xl lg:text-4xl">
                  Candidates master CBT exams. Finally.
                </h2>
                <p className="text-charcoal mt-4 max-w-lg text-base leading-normal sm:text-lg">
                  True-to-format IELTS split-screen reader. Instant highlighter. Real-time timer. Zero exam day surprises.
                </p>
              </div>

              {/* Tab list */}
              <div aria-label="CBT features" className="divide-charcoal/10 mt-12 divide-y lg:mt-0" role="tablist">
                <button
                  type="button"
                  onClick={() => setF1Tab('answers')}
                  className={cn(
                    'flex w-full items-start rounded-md py-4 text-left transition-opacity',
                    f1Tab === 'answers' ? 'opacity-100' : 'opacity-70 hover:opacity-100',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="relative flex items-center">
                      <div
                        className={cn(
                          'bg-accent absolute left-0 size-2 rounded-full transition-all',
                          f1Tab === 'answers' ? 'opacity-100 scale-100' : 'opacity-0 scale-0',
                        )}
                      />
                      <h4
                        className={cn(
                          'font-semibold transition-colors duration-200',
                          f1Tab === 'answers' ? 'text-ink translate-x-4' : 'text-charcoal',
                        )}
                      >
                        Instant AI feedback, any time
                      </h4>
                    </div>
                    {f1Tab === 'answers' && (
                      <div className="overflow-hidden mt-1 pl-4">
                        <p className="text-charcoal text-sm">
                          Detailed explanations for every question type: True/False/Not Given, Headings, Summary Completion.
                        </p>
                      </div>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setF1Tab('upload')}
                  className={cn(
                    'flex w-full items-start rounded-md py-4 text-left transition-opacity',
                    f1Tab === 'upload' ? 'opacity-100' : 'opacity-70 hover:opacity-100',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="relative flex items-center">
                      <div
                        className={cn(
                          'bg-accent absolute left-0 size-2 rounded-full transition-all',
                          f1Tab === 'upload' ? 'opacity-100 scale-100' : 'opacity-0 scale-0',
                        )}
                      />
                      <h4
                        className={cn(
                          'font-semibold transition-colors duration-200',
                          f1Tab === 'upload' ? 'text-ink translate-x-4' : 'text-charcoal',
                        )}
                      >
                        IELTS-style split-screen layout
                      </h4>
                    </div>
                    {f1Tab === 'upload' && (
                      <div className="overflow-hidden mt-1 pl-4">
                        <p className="text-charcoal text-sm">
                          Independent scrolling between passages and question palettes mirrors the real IELTS computer-delivered desktop interface.
                        </p>
                      </div>
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setF1Tab('forms')}
                  className={cn(
                    'flex w-full items-start rounded-md py-4 text-left transition-opacity',
                    f1Tab === 'forms' ? 'opacity-100' : 'opacity-70 hover:opacity-100',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="relative flex items-center">
                      <div
                        className={cn(
                          'bg-accent absolute left-0 size-2 rounded-full transition-all',
                          f1Tab === 'forms' ? 'opacity-100 scale-100' : 'opacity-0 scale-0',
                        )}
                      />
                      <h4
                        className={cn(
                          'font-semibold transition-colors duration-200',
                          f1Tab === 'forms' ? 'text-ink translate-x-4' : 'text-charcoal',
                        )}
                      >
                        Dynamic question navigation
                      </h4>
                    </div>
                    {f1Tab === 'forms' && (
                      <div className="overflow-hidden mt-1 pl-4">
                        <p className="text-charcoal text-sm">
                          Bottom question bar tracks answered, unanswered, and flagged questions across all 3 academic reading passages.
                        </p>
                      </div>
                    )}
                  </div>
                </button>
              </div>
            </div>

            {/* Right Interactive UI Box matching Copperlane */}
            <div className="bg-cream flex w-full items-center justify-center overflow-hidden rounded-2xl p-6 sm:p-8 lg:w-1/2 lg:rounded-none lg:p-12">
              <div className="w-full max-w-md">
                <div className="bg-paper flex h-[340px] flex-col rounded-xl p-6 shadow-lg justify-between">
                  <div className="flex items-center justify-between border-b border-cream pb-3">
                    <div className="flex items-center gap-2">
                      <div className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span className="text-xs font-semibold text-ink">AI Examiner · Active Feedback</span>
                    </div>
                    <span className="text-[10px] text-charcoal/60">Reading Passage 1</span>
                  </div>

                  <div className="space-y-3 py-3 text-xs">
                    <div className="bg-accent/5 border border-accent/12 rounded-xl rounded-bl-sm p-3 text-ink">
                      Great job! You identified that Question 3 is <strong className="text-accent">TRUE</strong> because Paragraph 2 confirms gravitational gradients of 1 in 5,000.
                    </div>
                    <div className="flex justify-end">
                      <div className="bg-sand text-ink rounded-xl rounded-br-sm px-3.5 py-2">
                        What about Question 4 regarding the water distribution tank?
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-cream pt-3 flex items-center justify-between text-xs text-charcoal">
                    <span>✓ Cambridge 18 Test 3</span>
                    <span className="text-accent font-semibold">13/13 Completed</span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ── SUB-SECTION 1: ESSAY & DOCUMENT VERIFICATION (Exact Copperlane Feature 2) ── */}
          <section className="flex py-12 max-lg:flex-col-reverse lg:flex-row lg:py-16">
            <div className="bg-cream flex w-full items-center justify-center overflow-hidden rounded-2xl p-6 sm:p-8 lg:w-2/3 lg:rounded-none lg:p-12">
              <div className="w-full max-w-lg">
                <div className="bg-paper flex h-full flex-col rounded-xl p-6 shadow-lg">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-ink text-sm font-medium">Essay Evaluation</span>
                    <span className="flex items-center gap-1.5 text-xs text-emerald-700">
                      <span className="size-2 rounded-full bg-emerald-500" />
                      AI Graded · Band 8.0
                    </span>
                  </div>
                  <div className="border-cream bg-sand mb-4 rounded-lg border p-3">
                    <div className="flex items-center gap-3">
                      <div className="bg-paper flex size-10 items-center justify-center rounded-lg">
                        <FileText className="text-charcoal size-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-ink truncate text-sm font-medium">Task_2_Essay_Submission.pdf</p>
                        <p className="text-charcoal/60 text-xs">Submitted 2 min ago · 342 words</p>
                      </div>
                      <span className="bg-accent/10 text-accent rounded-full px-2.5 py-1 text-xs font-medium">
                        4-Criterion Rubric
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                      <span>✓ Task Response: Fully addresses all prompts with balanced arguments</span>
                      <span className="font-semibold">Band 8.0</span>
                    </div>
                    <div className="flex items-center justify-between p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                      <span>✓ Coherence & Cohesion: Clear paragraphing & cohesive devices</span>
                      <span className="font-semibold">Band 8.5</span>
                    </div>
                    <div className="flex items-center justify-between p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
                      <span>✓ Lexical Resource: Sophisticated topic-specific vocabulary</span>
                      <span className="font-semibold">Band 8.0</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex w-full flex-col justify-between pb-8 lg:w-1/3 lg:pb-0 lg:pl-12">
              <div>
                <p className="text-accent mb-3 text-sm font-medium tracking-wide uppercase">
                  AI Essay Evaluation
                </p>
                <h2 className="text-ink text-2xl font-normal tracking-tight sm:text-3xl lg:text-4xl">
                  Catch weaknesses before the official exam does.
                </h2>
              </div>
              <p className="text-charcoal mt-6 max-w-lg text-base leading-normal sm:text-lg lg:mt-0">
                IeltsEdge inspects every essay submission against the publicly published IELTS band descriptors. Grammatical flaws and lexical upgrades are pinpointed in seconds.
              </p>
            </div>
          </section>

          {/* ── SUB-SECTION 2: FACULTY & BATCH DASHBOARD (Exact Copperlane Feature 3) ── */}
          <section className="flex py-12 max-lg:flex-col lg:flex-row lg:py-16">
            <div className="flex w-full flex-col justify-between pb-8 lg:w-1/2 lg:pr-16 lg:pb-0">
              <div>
                <p className="text-accent mb-3 text-sm font-medium tracking-wide uppercase">
                  Faculty & Batch Dashboard
                </p>
                <h2 className="text-ink text-2xl font-normal tracking-tight sm:text-3xl lg:text-4xl">
                  Your whole student batch. One screen.
                </h2>
              </div>
              <p className="text-charcoal mt-6 max-w-lg text-base leading-normal sm:text-lg lg:mt-0">
                Every candidate, every module score, every weak sub-skill. No more paper records or scattered spreadsheets.
              </p>
            </div>

            <div className="bg-cream flex w-full items-center justify-center overflow-hidden rounded-2xl p-6 sm:p-8 lg:w-1/2 lg:rounded-none lg:p-12">
              <div className="w-full max-w-md">
                <div className="bg-paper flex h-full flex-col rounded-xl p-6 shadow-lg">
                  <div className="mb-4 flex items-center justify-between">
                    <span className="text-ink text-sm font-medium">Active Mock Test Batch</span>
                    <span className="bg-accent/10 text-accent rounded-full px-2 py-0.5 text-xs font-medium">
                      24 in batch
                    </span>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="rounded-lg border p-3 border-accent/40 bg-accent/5 ring-accent/20 ring-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-ink">Aarav Mehta</span>
                        <span className="text-accent font-bold">Band 8.0</span>
                      </div>
                      <p className="text-charcoal/60 mt-0.5">Academic Mocks · R: 8.5, L: 8.5, W: 7.5</p>
                    </div>

                    <div className="rounded-lg border border-cream p-3 bg-white">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-ink">Priya Sharma</span>
                        <span className="text-amber-600 font-medium">Review pending</span>
                      </div>
                      <p className="text-charcoal/60 mt-0.5">Academic Mocks · Task 2 essay awaiting teacher note</p>
                    </div>

                    <div className="rounded-lg border border-cream p-3 bg-white">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-ink">Rohan Verma</span>
                        <span className="text-emerald-700 font-medium">Band 8.5</span>
                      </div>
                      <p className="text-charcoal/60 mt-0.5">General Training · All 4 modules certified</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ── SUB-SECTION 3: INTERNAL WORKFLOWS (Exact Copperlane Feature 4) ── */}
          <section className="flex py-12 max-lg:flex-col-reverse lg:flex-row lg:py-16">
            <div className="bg-cream flex w-full items-center justify-center overflow-hidden rounded-2xl p-6 sm:p-8 lg:w-2/3 lg:rounded-none lg:p-12">
              <div className="w-full max-w-lg">
                <div className="bg-paper flex h-full flex-col rounded-xl p-6 shadow-lg">
                  <div className="mb-4 flex items-center gap-2">
                    <div className="bg-charcoal/8 flex size-6 items-center justify-center rounded">
                      <span className="text-xs text-charcoal font-bold">#</span>
                    </div>
                    <span className="text-ink text-sm font-medium">#faculty-desk</span>
                    <span className="text-charcoal/40 ml-auto text-xs">Internal</span>
                  </div>

                  <div className="flex flex-col gap-3 text-xs">
                    <div className="rounded-lg bg-sand p-3 border border-cream">
                      <p className="text-ink font-medium">@IeltsEdge What is the average weak criterion for Batch A&apos;s Task 2 essays?</p>
                    </div>
                    <div className="rounded-lg bg-accent/5 p-3 border border-accent/15">
                      <p className="text-accent font-semibold mb-1">AI Academic Co-pilot:</p>
                      <p className="text-ink">
                        Batch A averages <strong>Band 6.5 in Lexical Resource</strong> due to repetitive linking words. We recommend assigning Cambridge 18 Test 2 Reading Passage 3 for contextual academic collocations.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex w-full flex-col justify-between pb-8 lg:w-1/3 lg:pb-0 lg:pl-12">
              <div>
                <p className="text-accent mb-3 text-sm font-medium tracking-wide uppercase">
                  Internal Workflows
                </p>
                <h2 className="text-ink text-2xl font-normal tracking-tight sm:text-3xl lg:text-4xl">
                  Get answers. Offload manual tasks.
                </h2>
              </div>
              <div className="divide-charcoal/10 mt-12 divide-y lg:mt-0">
                <div className="py-3 text-sm font-medium text-ink">
                  Instant batch analytics in faculty channels
                </div>
                <div className="py-3 text-sm font-medium text-charcoal">
                  1-click score overrides for teachers
                </div>
                <div className="py-3 text-sm font-medium text-charcoal">
                  Automated mock paper test assembly
                </div>
              </div>
            </div>
          </section>

          {/* ── SUB-SECTION 4: MULTI-ACCENT AUDIO ENGINE (Exact Copperlane Feature 5) ── */}
          <section className="flex py-12 max-lg:flex-col lg:flex-row lg:py-16">
            <div className="flex w-full flex-col justify-between pb-8 lg:w-1/2 lg:pr-16 lg:pb-0">
              <div>
                <p className="text-accent mb-3 text-sm font-medium tracking-wide uppercase">
                  Multi-Accent Audio Simulator
                </p>
                <h2 className="text-ink text-2xl font-normal tracking-tight sm:text-3xl lg:text-4xl">
                  Lossless Studio Audio in 4 Official Accents.
                </h2>
              </div>
              <p className="text-charcoal mt-6 max-w-lg text-base leading-normal sm:text-lg lg:mt-0">
                Train your ear for test day with authentic British (RP), Australian, North American, and Canadian speakers with multi-track losslessness.
              </p>
            </div>

            <div className="bg-cream flex w-full items-center justify-center overflow-hidden rounded-2xl p-6 sm:p-8 lg:w-1/2 lg:rounded-none lg:p-12">
              <div className="w-full max-w-md">
                <div className="bg-paper flex h-[340px] flex-col rounded-xl p-6 shadow-lg justify-between">
                  {/* Language Selector */}
                  <div className="mb-4 flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setVoiceAccent('uk')}
                      className={cn(
                        'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                        voiceAccent === 'uk' ? 'bg-accent/10 text-accent font-semibold' : 'text-charcoal hover:text-ink',
                      )}
                    >
                      British (RP)
                    </button>
                    <button
                      type="button"
                      onClick={() => setVoiceAccent('au')}
                      className={cn(
                        'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                        voiceAccent === 'au' ? 'bg-accent/10 text-accent font-semibold' : 'text-charcoal hover:text-ink',
                      )}
                    >
                      Australian
                    </button>
                    <button
                      type="button"
                      onClick={() => setVoiceAccent('us')}
                      className={cn(
                        'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                        voiceAccent === 'us' ? 'bg-accent/10 text-accent font-semibold' : 'text-charcoal hover:text-ink',
                      )}
                    >
                      North American
                    </button>
                  </div>

                  {/* Audio Listening Content */}
                  <div className="space-y-3 text-xs">
                    <div className="bg-accent/5 border border-accent/12 text-ink rounded-2xl rounded-bl-sm p-3.5">
                      <strong>Section 2 Audio Track:</strong> &quot;Welcome to the university accommodation tour. The en-suite studio rooms are priced at £175 per week.&quot;
                    </div>
                    <div className="flex justify-end">
                      <div className="bg-sand text-ink rounded-2xl rounded-br-sm px-3.5 py-2">
                        Answer: £175 / week
                      </div>
                    </div>
                  </div>

                  {/* Audio Waveform Bottom Bar */}
                  <div className="border-cream mt-auto flex items-center gap-2 border-t pt-3">
                    <div className="bg-accent/15 flex size-7 items-center justify-center rounded-full">
                      <Headphones className="text-accent size-3.5" />
                    </div>
                    <div className="flex-1">
                      <p className="text-ink text-xs font-medium">Cambridge Audio Playing</p>
                      <p className="text-charcoal/60 text-[10px]">
                        {voiceAccent === 'uk' ? 'British Accent' : voiceAccent === 'au' ? 'Australian Accent' : 'North American Accent'} · Part 2
                      </p>
                    </div>
                    <div className="flex h-5 items-center gap-[3px]">
                      <div className="bg-accent/60 w-[3px] h-3 rounded-full animate-pulse" />
                      <div className="bg-accent/60 w-[3px] h-5 rounded-full animate-pulse" />
                      <div className="bg-accent/60 w-[3px] h-2 rounded-full animate-pulse" />
                      <div className="bg-accent/60 w-[3px] h-4 rounded-full animate-pulse" />
                      <div className="bg-accent/60 w-[3px] h-3 rounded-full animate-pulse" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
