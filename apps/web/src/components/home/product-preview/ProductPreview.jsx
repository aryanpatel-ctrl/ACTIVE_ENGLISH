'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Layers,
  Send,
  Sparkles,
} from 'lucide-react';
import SiteLogo from '@/components/ui/SiteLogo';
import { cn } from '@/lib/cn';

const AUDIENCE_TABS = [
  {
    id: 'candidates',
    label: 'Candidates',
    headline: 'Stop guessing your readiness.',
    subline: 'Start achieving Band 8.0.',
    desc: 'PrepPath delivers true 1:1 Cambridge computer-delivered test conditions with instant sub-second AI essay evaluations.',
  },
  {
    id: 'teachers',
    label: 'Teachers',
    headline: 'Stop manual paper grading.',
    subline: 'Coach with precision.',
    desc: 'Instant 4-criterion AI rubrics highlight lexical range and grammatical flaws with 1-click teacher overrides.',
  },
  {
    id: 'institutes',
    label: 'Institutes',
    headline: 'Eliminate exam room chaos.',
    subline: 'Scale batch proctoring.',
    desc: 'Assemble custom mock papers, schedule proctored exam windows, and track campus-wide score trajectories.',
  },
];

export default function ProductPreview() {
  const [activeAudience, setActiveAudience] = useState('candidates');
  const [aiChatInput, setAiChatInput] = useState('');
  const [activeRightTab, setActiveRightTab] = useState('ai'); // 'ai' | 'faculty'

  const currentAudience =
    AUDIENCE_TABS.find((t) => t.id === activeAudience) || AUDIENCE_TABS[0];

  return (
    <div className="pb-8 lg:pb-12 bg-sand">
      <section className="max-w-content mx-auto w-full px-6">
        {/* Outer Box matching Copperlane glass/card container */}
        <div className="border-charcoal/10 bg-paper overflow-hidden rounded-2xl border shadow-sm">
          {/* ── Top Graphic Screen with IELTS CBT Interactive Dashboard Mockup ── */}
          <div className="bg-ink relative overflow-hidden p-4 sm:p-6 lg:p-8">
            {/* Background Trees / Gradient Effect */}
            <div className="absolute inset-0">
              {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary and remote assets are served directly, not through next/image */}
              <img
                alt=""
                className="object-cover opacity-30 w-full h-full"
                src="/copperlane/image.webp"
              />
            </div>

            {/* 8x10 Frosted Glass Tiles */}
            <div
              className="pointer-events-none absolute inset-0 grid"
              style={{
                gridTemplateRows: 'repeat(8, 1fr)',
                gridTemplateColumns: 'repeat(10, 1fr)',
              }}
              aria-hidden="true"
            >
              {[...Array(80)].map((_, i) => (
                <div
                  key={i}
                  className="aspect-square border border-white/[0.06]"
                  style={{
                    backgroundColor: `rgba(255, 255, 255, ${0.03 + ((i * 7) % 8) * 0.01})`,
                    backdropFilter: `blur(${8 + (i % 8)}px)`,
                    WebkitBackdropFilter: `blur(${8 + (i % 8)}px)`,
                  }}
                />
              ))}
            </div>

            {/* Centered Interactive App Frame (Exact 3-Pane UI from Screenshot) */}
            <div className="relative mx-auto max-w-6xl">
              <div
                className="absolute inset-0 m-4 rounded-2xl opacity-30 blur-2xl sm:m-6 lg:m-8"
                style={{ backgroundColor: 'rgba(200, 109, 59, 0.35)' }}
                aria-hidden="true"
              />

              {/* Exact App Container matching Screenshot */}
              <div className="relative overflow-hidden rounded-2xl border border-white/25 bg-white shadow-2xl">
                <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[580px]">
                  {/* ── Left Sidebar (Cols 1-3) ── */}
                  <div className="lg:col-span-3 border-r border-[#EAE4DC] bg-[#FAF7F2]/60 p-5 flex flex-col justify-between">
                    <div>
                      {/* Logo */}
                      <div className="flex items-center gap-2 mb-6">
                        <div className="size-6 rounded-full bg-[#C86D3B] flex items-center justify-center text-white font-bold text-xs">
                          ◆
                        </div>
                        <span className="font-bold text-base text-[#141312] tracking-tight">PrepPath</span>
                      </div>

                      {/* Back Link */}
                      <button
                        type="button"
                        className="flex items-center gap-2 text-xs font-medium text-[#6E6A63] hover:text-[#141312] mb-6"
                      >
                        <ArrowLeft className="size-3.5" />
                        <span>Back to Overview</span>
                      </button>

                      {/* Section Title */}
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#6E6A63] mb-3">
                        EXAM MODULES
                      </p>

                      {/* Module Steps with Green Checkmarks */}
                      <div className="space-y-3 text-xs">
                        <div className="flex items-center gap-2.5 font-medium text-[#141312]">
                          <div className="size-4 rounded-full bg-[#10B981] flex items-center justify-center text-white text-[10px] font-bold shrink-0">
                            ✓
                          </div>
                          <span>Listening CBT (40 Qs)</span>
                        </div>

                        <div className="flex items-center gap-2.5 font-medium text-[#141312]">
                          <div className="size-4 rounded-full bg-[#10B981] flex items-center justify-center text-white text-[10px] font-bold shrink-0">
                            ✓
                          </div>
                          <span>Reading Academic</span>
                        </div>

                        <div className="flex items-center gap-2.5 font-medium text-[#141312]">
                          <div className="size-4 rounded-full bg-[#10B981] flex items-center justify-center text-white text-[10px] font-bold shrink-0">
                            ✓
                          </div>
                          <span>Writing Task 1 & 2</span>
                        </div>

                        {/* Sub-steps */}
                        <div className="pl-6 space-y-1.5 text-[11px] text-[#6E6A63]">
                          <div className="flex items-center gap-2">
                            <span className="size-1.5 rounded-full bg-[#10B981]" />
                            <span>Task 1: Academic Graph</span>
                          </div>
                          <div className="flex items-center gap-2 rounded-md bg-[#EAE4DC]/80 px-2 py-1 font-semibold text-[#141312]">
                            <span className="size-1.5 rounded-full bg-[#C86D3B]" />
                            <span>Task 2: Discursive Essay</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="size-1.5 rounded-full bg-[#10B981]" />
                            <span>4-Criterion AI Feedback</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 font-medium text-[#141312]">
                          <div className="size-4 rounded-full bg-[#10B981] flex items-center justify-center text-white text-[10px] font-bold shrink-0">
                            ✓
                          </div>
                          <span>Speaking Audio Review</span>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-[#EAE4DC] pt-3 text-[11px] text-[#6E6A63]">
                      <span>Test ID: #CAM-18-AC-03</span>
                    </div>
                  </div>

                  {/* ── Center Main Form Pane (Cols 4-8) ── */}
                  <div className="lg:col-span-5 p-6 flex flex-col justify-between border-r border-[#EAE4DC] bg-white">
                    <div className="space-y-6">
                      {/* Section 1: Exam Details */}
                      <div>
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-sm font-bold text-[#141312]">Test Details</h3>
                            <p className="text-xs text-[#6E6A63]">
                              Official Cambridge Practice Exam
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 mt-3 text-xs">
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#6E6A63]">
                              Target Band <span className="text-[#C86D3B]">*</span>
                            </label>
                            <input
                              type="text"
                              value="Band 8.0 - 8.5"
                              readOnly
                              className="mt-1 h-9 w-full rounded-md border border-[#EAE4DC] bg-[#FAF7F2] px-3 font-semibold text-[#141312]"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#6E6A63]">
                              Paper Mode <span className="text-[#C86D3B]">*</span>
                            </label>
                            <div className="mt-1 flex h-9 w-full items-center justify-between rounded-md border border-[#EAE4DC] bg-[#FAF7F2] px-3 font-semibold text-[#141312]">
                              <span>Academic CBT</span>
                              <ChevronDown className="size-3.5 text-[#6E6A63]" />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Section 2: Reading Question Details */}
                      <div className="border-t border-[#EAE4DC] pt-4">
                        <h3 className="text-sm font-bold text-[#141312]">
                          Passage 1 · Roman Aqueduct Engineering
                        </h3>
                        <p className="text-xs text-[#6E6A63]">
                          Questions 1–6: True / False / Not Given
                        </p>

                        <div className="mt-3 space-y-2 text-xs">
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#6E6A63]">
                              Passage Excerpt
                            </label>
                            <div className="mt-1 rounded-md border border-[#EAE4DC] bg-[#FAF7F2] p-3 text-[#2C2B29] leading-relaxed text-[11px]">
                              &quot;Roman aqueducts moved water purely through gravity, calculated at an exact downward gradient of 1 in 5,000 without the use of mechanical pressure pumps.&quot;
                            </div>
                          </div>

                          <div className="pt-2">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-[#6E6A63]">
                              Statement 1: &quot;Aqueducts relied on steam-powered mechanical pumps.&quot;
                            </label>
                            <div className="mt-2 space-y-1.5">
                              <label className="flex items-center gap-2 p-2 rounded-md border border-[#C86D3B]/40 bg-[#F4E8E1] text-[#141312] font-semibold cursor-pointer">
                                <input type="radio" checked readOnly className="accent-[#C86D3B]" />
                                <span>FALSE — Contradicted by Passage</span>
                              </label>
                              <label className="flex items-center gap-2 p-2 rounded-md border border-[#EAE4DC] text-[#6E6A63] cursor-pointer">
                                <input type="radio" readOnly className="accent-[#C86D3B]" />
                                <span>TRUE — Agrees with Information</span>
                              </label>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bottom Form Actions */}
                    <div className="border-t border-[#EAE4DC] pt-4 flex items-center justify-end gap-3 mt-4">
                      <button
                        type="button"
                        className="rounded-md border border-[#EAE4DC] bg-white px-4 py-2 text-xs font-semibold text-[#141312] hover:bg-[#FAF7F2]"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        className="rounded-md bg-[#2C2B29] px-5 py-2 text-xs font-semibold text-white hover:bg-[#141312]"
                      >
                        Continue
                      </button>
                    </div>
                  </div>

                  {/* ── Right AI Assistant Pane (Cols 9-12) matching Screenshot ── */}
                  <div className="lg:col-span-4 bg-white p-5 flex flex-col justify-between">
                    <div>
                      {/* Top Tabs */}
                      <div className="flex border-b border-[#EAE4DC] text-xs">
                        <button
                          type="button"
                          onClick={() => setActiveRightTab('ai')}
                          className={cn(
                            'flex-1 pb-3 text-center font-semibold transition-all border-b-2',
                            activeRightTab === 'ai'
                              ? 'border-[#C86D3B] text-[#141312]'
                              : 'border-transparent text-[#6E6A63]',
                          )}
                        >
                          AI Examiner
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveRightTab('faculty')}
                          className={cn(
                            'flex-1 pb-3 text-center font-semibold transition-all border-b-2',
                            activeRightTab === 'faculty'
                              ? 'border-[#C86D3B] text-[#141312]'
                              : 'border-transparent text-[#6E6A63]',
                          )}
                        >
                          Faculty Notes
                        </button>
                      </div>

                      {/* Chat Messages */}
                      <div className="mt-4 space-y-3 text-xs">
                        <div className="text-right text-[10px] text-[#6E6A63]">
                          Sep 3, 11:17 AM
                        </div>

                        {/* User Question */}
                        <div className="flex justify-end">
                          <div className="bg-[#FAF7F2] border border-[#EAE4DC] text-[#141312] rounded-2xl rounded-tr-sm p-3.5 max-w-[90%] leading-relaxed text-[11px]">
                            Can you explain why Question 1 is FALSE instead of NOT GIVEN? I want to make sure I understand the Cambridge rubric difference.
                          </div>
                        </div>

                        {/* AI Examiner Response */}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-[#C86D3B] text-xs">AI Examiner</span>
                            <span className="text-[10px] text-[#6E6A63]">· Sep 3, 11:17 AM</span>
                          </div>
                          <div className="bg-[#F4E8E1]/50 border border-[#C86D3B]/20 text-[#141312] rounded-2xl rounded-tl-sm p-3.5 leading-relaxed text-[11px]">
                            On the Cambridge CBT exam, <strong>FALSE</strong> means the statement directly contradicts fact in the passage:
                            <ul className="mt-2 space-y-1 list-disc pl-4 text-[#2C2B29]">
                              <li>The passage states aqueducts operated <em>solely by gravitational slope</em>.</li>
                              <li>The question states they required <em>steam pumps</em>.</li>
                              <li>Because steam pumps are explicitly ruled out by natural gravity, it is conclusively <strong>FALSE</strong>.</li>
                            </ul>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Bottom AI Input Box */}
                    <div className="mt-4 pt-3 border-t border-[#EAE4DC]">
                      <div className="flex items-center rounded-xl border border-[#EAE4DC] bg-[#FAF7F2] px-3 py-2">
                        <input
                          type="text"
                          placeholder="Ask AI Examiner anything..."
                          value={aiChatInput}
                          onChange={(e) => setAiChatInput(e.target.value)}
                          className="flex-1 bg-transparent text-xs text-[#141312] placeholder:text-[#6E6A63] focus:outline-none"
                        />
                        <button type="button" className="text-[#C86D3B] hover:text-[#141312]">
                          <Send className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ── Bottom 12-Column Bar matching Copperlane ── */}
          <div className="border-charcoal/10 grid grid-cols-12 border-t">
            {/* Left 9-col: How PrepPath helps + Tabs + Statement */}
            <div className="col-span-12 lg:col-span-9">
              <div className="flex h-full flex-col">
                <div className="border-charcoal/10 flex flex-wrap items-center gap-4 border-b px-6 py-4">
                  <span className="text-charcoal/50 text-sm font-medium">
                    How PrepPath helps
                  </span>
                  <div
                    role="tablist"
                    aria-label="Audience categories"
                    className="border-charcoal/10 bg-cream/50 flex gap-1 rounded-lg border p-1"
                  >
                    {AUDIENCE_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        role="tab"
                        type="button"
                        onClick={() => setActiveAudience(tab.id)}
                        aria-selected={activeAudience === tab.id}
                        className={
                          activeAudience === tab.id
                            ? 'rounded-md px-4 py-2 text-sm font-medium transition-colors bg-paper text-ink shadow-sm'
                            : 'rounded-md px-4 py-2 text-sm font-medium transition-colors text-charcoal/60 hover:text-ink'
                        }
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex-1 p-6 md:p-8">
                  <p className="text-charcoal font-sans text-xl leading-normal tracking-tight text-pretty md:text-2xl">
                    <span>
                      {currentAudience.headline}
                      <span
                        className="bg-accent mx-3 inline-block h-2 w-2 translate-y-[-0.15em] rounded-full"
                        aria-hidden="true"
                      />
                    </span>
                    <span>
                      {currentAudience.subline}
                      <span
                        className="bg-accent mx-3 inline-block h-2 w-2 translate-y-[-0.15em] rounded-full"
                        aria-hidden="true"
                      />
                    </span>
                    <span>{currentAudience.desc}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Right 3-col: Schedule a Demo */}
            <aside className="border-charcoal/10 col-span-12 flex flex-col justify-between border-t p-6 md:p-8 lg:col-span-3 lg:border-t-0 lg:border-l">
              <h3 className="text-accent text-base font-medium tracking-tight">
                See the difference firsthand
              </h3>
              <div className="mt-6 lg:mt-0">
                <a
                  href="#contact"
                  className="bg-charcoal text-paper hover:bg-ink focus-visible:outline-accent inline-flex items-center justify-center rounded-md px-6 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  Schedule a Demo
                </a>
              </div>
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
}
