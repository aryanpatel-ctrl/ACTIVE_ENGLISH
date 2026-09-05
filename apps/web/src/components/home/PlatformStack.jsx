'use client';

import Link from 'next/link';

export default function PlatformStack() {
  return (
    <section className="bg-charcoal relative overflow-hidden py-20 lg:py-28">
      {/* Exact Copperlane Charcoal CTA Dot Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(231, 85, 50, 0.25) 2px, transparent 2px)',
          backgroundSize: '32px 32px',
        }}
      />
      <div className="max-w-content relative mx-auto px-6 text-center">
        <h2 className="text-paper mx-auto max-w-2xl text-3xl leading-tight font-normal tracking-tight sm:text-4xl lg:text-5xl">
          Ready to stop wasting time on manual paper grading?
        </h2>
        <div className="mt-10">
          <Link
            href="/login"
            className="bg-accent text-paper hover:bg-accent/90 focus-visible:outline-paper inline-flex items-center justify-center rounded-md px-8 py-3 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Launch Free CBT Test
          </Link>
        </div>
      </div>
    </section>
  );
}
