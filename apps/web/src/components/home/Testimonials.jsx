'use client';

import { Star } from 'lucide-react';
import { testimonials } from '@/data/testimonials';

export default function Testimonials() {
  const infiniteReviews = [...testimonials, ...testimonials, ...testimonials];

  return (
    <section id="proof" className="relative overflow-hidden bg-[#FAF7F2] py-20 lg:py-28 border-t border-[#EAE4DC]">
      <div className="mx-auto max-w-7xl px-6 text-center">
        {/* Section Header */}
        <div className="mb-3">
          <span className="text-xs font-bold uppercase tracking-[0.1em] text-[#C86D3B]">
            PROOF & RESULTS
          </span>
        </div>
        <div className="mb-12 lg:mb-16">
          <h2 className="mx-auto max-w-3xl text-2xl font-normal leading-tight tracking-tight text-[#141312] sm:text-3xl lg:text-4xl">
            Join institutes upgrading their IELTS practice operations with IELTS OS
          </h2>
        </div>
      </div>

      {/* Marquee Carousel Container with Left/Right Fades */}
      <div className="relative w-full overflow-hidden py-4">
        {/* Left Fade Overlay */}
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-24 sm:w-40 bg-gradient-to-r from-[#FAF7F2] to-transparent" />

        {/* Right Fade Overlay */}
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-24 sm:w-40 bg-gradient-to-l from-[#FAF7F2] to-transparent" />

        {/* Continuous Marquee Track */}
        <div className="flex w-max gap-6 animate-[marquee_45s_linear_infinite] hover:[animation-play-state:paused]">
          {infiniteReviews.map((item, idx) => (
            <div
              key={`${item.name}-${idx}`}
              className="flex w-[340px] sm:w-[380px] shrink-0 flex-col justify-between rounded-2xl border border-[#2C2B29]/10 bg-white p-6 sm:p-8 shadow-[0_10px_30px_rgba(0,0,0,0.04)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_20px_40px_rgba(0,0,0,0.08)] hover:border-[#C86D3B]/30"
            >
              <div>
                {/* 5 Stars */}
                <div className="flex gap-1 text-[#C86D3B] mb-4">
                  {[...Array(item.stars || 5)].map((_, i) => (
                    <Star key={i} className="size-4 fill-current" />
                  ))}
                </div>

                {/* Quote Text */}
                <p className="text-xs sm:text-sm font-normal leading-relaxed text-[#2C2B29]">
                  &ldquo;{item.quote}&rdquo;
                </p>
              </div>

              {/* Author Footer */}
              <div className="mt-6 flex items-center justify-between border-t border-[#f0f1f2] pt-4">
                <div className="flex flex-col text-left">
                  <strong className="text-xs sm:text-sm font-bold text-[#141312]">
                    {item.name}
                  </strong>
                  <span className="text-[11px] text-[#71767d]">
                    {item.role}
                  </span>
                </div>
                {item.avatar && (
                  // eslint-disable-next-line @next/next/no-img-element -- Cloudinary and remote assets are served directly, not through next/image
                  <img
                    src={item.avatar}
                    alt={item.name}
                    className="size-10 sm:size-11 rounded-full border-2 border-white object-cover shadow-sm"
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
