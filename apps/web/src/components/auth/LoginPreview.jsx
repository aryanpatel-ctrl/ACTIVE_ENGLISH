'use client';

import { CheckCircle2, Sparkles, Trophy, Volume2, BookOpenCheck } from 'lucide-react';

export default function LoginPreview() {
  return (
    <div className="hidden lg:flex flex-col justify-between rounded-2xl border border-[#2C2B29]/15 bg-[#141312] p-8 text-white shadow-xl relative overflow-hidden">
      {/* Background Image / Glow */}
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element -- Cloudinary and remote assets are served directly, not through next/image */}
        <img
          alt=""
          className="object-cover opacity-20 w-full h-full"
          src="/copperlane/image.webp"
        />
      </div>

      {/* Radial Amber / Terracotta Glow */}
      <div
        className="absolute inset-0 opacity-25 blur-3xl"
        style={{ backgroundColor: 'rgba(200, 109, 59, 0.4)' }}
        aria-hidden="true"
      />

      {/* Top Header */}
      <div className="relative z-10">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm mb-4">
          <span className="text-[#C86D3B]">◆</span>
          <span>Official Cambridge CBT Architecture</span>
        </div>
        <h2 className="text-2xl font-normal tracking-tight sm:text-3xl text-white">
          The Intelligent CBT Platform for IELTS Assessment.
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-white/70 leading-relaxed max-w-md">
          Designed for test-takers aiming for Band 8.0+ and coaching academies scaling institutional mock exams.
        </p>
      </div>

      {/* Center Interactive Capability Cards */}
      <div className="relative z-10 my-8 space-y-3">
        <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-lg bg-[#C86D3B]/20 text-[#C86D3B]">
                <BookOpenCheck className="size-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">1:1 Cambridge CBT Simulation</p>
                <p className="text-[11px] text-white/60">Split-screen passages &amp; live timers</p>
              </div>
            </div>
            <span className="rounded-full bg-[#10B981]/20 px-2.5 py-0.5 text-[10px] font-bold text-[#10B981]">
              Live
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-lg bg-[#C86D3B]/20 text-[#C86D3B]">
                <Sparkles className="size-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Sub-Second 4-Criterion AI Grader</p>
                <p className="text-[11px] text-white/60">Instant Task 1 &amp; Task 2 public rubric analysis</p>
              </div>
            </div>
            <span className="rounded-full bg-[#C86D3B]/30 px-2.5 py-0.5 text-[10px] font-bold text-[#C86D3B]">
              Band 9.0
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-lg bg-[#C86D3B]/20 text-[#C86D3B]">
                <Volume2 className="size-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-white">Studio Multi-Accent Audio Simulator</p>
                <p className="text-[11px] text-white/60">British (RP), Australian, &amp; North American speakers</p>
              </div>
            </div>
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold text-white">
              Lossless
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Quote with 3 Accent Dots */}
      <div className="relative z-10 border-t border-white/15 pt-4 flex items-center justify-between">
        <p className="text-xs text-white/80 font-medium">
          Stop guessing. <span className="text-[#C86D3B]">●</span> Start achieving. <span className="text-[#C86D3B]">●</span> Real exam conditions.
        </p>
        <div className="flex -space-x-2" aria-hidden="true">
          <div className="size-6 rounded-full bg-[#C86D3B]/80" />
          <div className="size-6 rounded-full bg-[#C86D3B]/50" />
          <div className="size-6 rounded-full bg-[#C86D3B]/25" />
        </div>
      </div>
    </div>
  );
}
