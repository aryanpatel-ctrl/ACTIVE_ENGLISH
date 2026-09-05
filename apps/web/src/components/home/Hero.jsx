'use client';

import Link from 'next/link';

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-sand">
      {/* Exact Double-Layer Radial Dot Pattern matching Copperlane */}
      <div
        className="pointer-events-none absolute -inset-x-10 -inset-y-20 z-0"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(231,85,50,0.25) 1.5px, transparent 1.5px)',
          backgroundSize: '24px 24px',
          maskImage:
            'radial-gradient(ellipse 100% 100% at 70% 80%, black 10%, transparent 50%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 100% 100% at 70% 80%, black 10%, transparent 50%)',
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -inset-x-10 -inset-y-20 z-0"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(231,85,50,0.12) 1px, transparent 1px)',
          backgroundSize: '12px 12px',
          backgroundPosition: '6px 6px',
          maskImage:
            'radial-gradient(ellipse 80% 90% at 60% 70%, black 15%, transparent 55%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 80% 90% at 60% 70%, black 15%, transparent 55%)',
        }}
        aria-hidden="true"
      />

      {/* Main Grid Content */}
      <div className="max-w-content relative z-10 mx-auto px-6 py-12 lg:pt-14 lg:pb-12">
        <div className="grid grid-cols-1 gap-y-6 lg:grid-cols-3 lg:gap-x-12 lg:gap-y-10">
          {/* Top Pill Badge */}
          <div className="lg:col-span-2">
            <div className="border-charcoal/15 bg-paper/70 inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1.5 backdrop-blur-sm shadow-2xs">
              <span className="text-charcoal text-xs font-medium">Built for</span>
              <span className="text-accent text-xs font-bold">◆</span>
              <span className="text-ink text-xs font-semibold">Official Cambridge CBT Standards</span>
            </div>
          </div>

          {/* Heading */}
          <h1 className="text-ink -mt-2 text-3xl leading-[1.05] font-normal tracking-tight sm:text-4xl lg:col-span-2 lg:-mt-3 lg:text-5xl">
            <span className="lg:whitespace-nowrap">The AI-Native Platform</span>
            <br />
            <span className="lg:whitespace-nowrap">for IELTS CBT & Assessment.</span>
          </h1>

          {/* CTA Buttons */}
          <div className="flex flex-wrap items-center gap-4 lg:col-span-2">
            <a
              href="#features"
              className="border-charcoal/20 bg-paper text-ink hover:border-charcoal/40 hover:bg-cream focus-visible:outline-accent inline-flex items-center justify-center rounded-full border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Who we are
            </a>

            <Link
              href="/login"
              className="bg-charcoal text-paper hover:bg-ink focus-visible:outline-accent inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              Launch free test
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20"
                fill="currentColor"
                className="text-accent size-4"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z"
                  clipRule="evenodd"
                />
              </svg>
            </Link>
          </div>

          {/* 3 Accent Circles matching Copperlane */}
          <div className="flex -space-x-4 lg:col-span-1 lg:justify-end lg:self-end" aria-hidden="true">
            <div className="bg-accent/80 size-10 rounded-full" />
            <div className="bg-accent/50 size-10 rounded-full" />
            <div className="bg-accent/25 size-10 rounded-full" />
          </div>
        </div>
      </div>
    </section>
  );
}
