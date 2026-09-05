'use client';

import { CheckCircle2, Star } from 'lucide-react';

const TESTIMONIALS = [
  {
    name: 'Aarav Mehta',
    role: 'Academic IELTS Student',
    score: 'Band 8.0',
    improvement: '+1.5 Band Growth',
    quote:
      'The split-screen reading passage reader and server-timed mock tests made the actual computer-delivered exam feel like second nature. I achieved Band 8.0 on my first attempt.',
    tag: 'Student · First Attempt Success',
  },
  {
    name: 'Dr. Priya Sharma',
    role: 'Head of IELTS Faculty, Apex Overseas',
    score: '1,200+ Students Trained',
    improvement: '45 mins Saved per Essay',
    quote:
      'PrepPath transformed our institute’s mock exams. The instant 4-criterion AI writing feedback allows our teachers to focus on targeted coaching rather than drowning in manual essay checking.',
    tag: 'Institute Partner · Apex Overseas',
  },
  {
    name: 'Rohan Deshmukh',
    role: 'General Training Candidate',
    score: 'Band 8.5',
    improvement: 'Task 1 & Task 2 Mastery',
    quote:
      'The audio quality and accent diversity in the listening tests matched the Cambridge exam perfectly. The instant rubric breakdown showed me exactly what lexical upgrades I needed.',
    tag: 'Student · Canada Express Entry',
  },
];

export default function Testimonials() {
  return (
    <section id="testimonials" className="bg-[#FAF7F2] py-20 lg:py-28 border-t border-[#EAE4DC]">
      <div className="mx-auto max-w-7xl px-6">
        {/* Section Header */}
        <div className="mb-3 lg:mb-5">
          <p className="text-sm font-semibold tracking-wider uppercase text-[#C86D3B]">
            Proven outcomes
          </p>
        </div>
        <div className="mb-10 lg:mb-14">
          <h2 className="max-w-3xl text-2xl leading-tight font-normal tracking-tight text-[#141312] sm:text-3xl lg:text-4xl">
            Trusted by ambitious candidates and leading coaching academies.
          </h2>
        </div>

        {/* Testimonials Grid */}
        <div className="grid gap-6 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <div
              key={t.name}
              className="flex flex-col justify-between rounded-2xl border border-[#2C2B29]/15 bg-white p-6 sm:p-8 shadow-xs hover:border-[#2C2B29]/30 transition-all"
            >
              <div>
                {/* Top stars + score pill */}
                <div className="flex items-center justify-between">
                  <div className="flex gap-0.5 text-[#C86D3B]">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="size-3.5 fill-current" />
                    ))}
                  </div>
                  <span className="rounded-full border border-[#C86D3B]/30 bg-[#F4E8E1] px-2.5 py-0.5 text-[11px] font-bold text-[#C86D3B]">
                    {t.score}
                  </span>
                </div>

                {/* Quote */}
                <p className="mt-4 text-xs sm:text-sm text-[#2C2B29] leading-relaxed italic">
                  “{t.quote}”
                </p>
              </div>

              <div className="mt-6 border-t border-[#EAE4DC] pt-4">
                <p className="text-sm font-bold text-[#141312]">{t.name}</p>
                <p className="text-xs text-[#6E6A63]">{t.role}</p>
                <div className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-[#C86D3B]">
                  <CheckCircle2 className="size-3" />
                  <span>{t.tag}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
