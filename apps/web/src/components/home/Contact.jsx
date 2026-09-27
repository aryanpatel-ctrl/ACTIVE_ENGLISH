'use client';

import { useState } from 'react';
import ContactForm from './ContactForm';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

const FAQ_ITEMS = [
  {
    question: 'How closely does the platform mirror actual test day?',
    answer:
      'The platform closely mirrors the look and feel of the real computer-delivered IELTS exam interface: split-screen passage readers, text highlighters, question navigation bars, audio volume controls, and strict server-side timers. It is an independent practice tool, not the official exam software, and is not affiliated with IDP or the British Council.',
  },
  {
    question: 'How does the 4-Criterion AI Writing Evaluation work?',
    answer:
      'Our AI model evaluates essay submissions against the publicly published IELTS band descriptors: Task Achievement/Response, Coherence & Cohesion, Lexical Resource, and Grammatical Range & Accuracy. It provides instant band scores, grammatical corrections, and targeted vocabulary suggestions. Teachers can also review and override scores anytime.',
  },
  {
    question: 'Can institutes upload their own mock papers and audio?',
    answer:
      'Yes! Through the Faculty and Admin Assembler portals, coaching centers can compose custom mock papers, combine reading passages, upload high-fidelity listening audio sets, and schedule proctored exam sessions for specific classroom batches.',
  },
  {
    question: 'Is student progress and historical band tracking available?',
    answer:
      'Yes. Both students and faculty have access to interactive analytics dashboards displaying skill band averages (Listening, Reading, Writing, Speaking), historical progression curves, and detailed question-by-question review breakdowns.',
  },
];

export default function Contact() {
  const [openFaq, setOpenFaq] = useState(0);

  return (
    <section id="faq" className="bg-[#FAF7F2] py-20 lg:py-28 border-t border-[#EAE4DC]">
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-16 items-start">
          {/* Left Column: FAQ Accordion */}
          <div>
            <div className="mb-3">
              <p className="text-sm font-semibold tracking-wider uppercase text-[#C86D3B]">
                Frequently Asked Questions
              </p>
            </div>
            <h2 className="text-2xl font-normal tracking-tight text-[#141312] sm:text-3xl">
              Everything you need to know.
            </h2>
            <p className="mt-2 text-xs text-[#6E6A63] sm:text-sm">
              Answers regarding CBT practice, institutional licensing, and AI evaluation.
            </p>

            <div className="mt-8 space-y-3">
              {FAQ_ITEMS.map((faq, index) => {
                const isOpen = openFaq === index;
                return (
                  <div
                    key={faq.question}
                    className="overflow-hidden rounded-xl border border-[#2C2B29]/15 bg-white shadow-2xs transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : index)}
                      className="flex w-full items-center justify-between p-4 text-left text-xs sm:text-sm font-medium text-[#141312] hover:bg-[#FAF7F2] transition-colors"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={cn(
                          'size-4 shrink-0 text-[#6E6A63] transition-transform duration-200',
                          isOpen && 'rotate-180 text-[#C86D3B]',
                        )}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-4 text-xs text-[#6E6A63] leading-relaxed border-t border-[#EAE4DC] pt-3">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Institutional Consultation Form */}
          <div id="contact" className="rounded-2xl border border-[#2C2B29]/15 bg-white p-6 sm:p-8 shadow-xs">
            <div className="mb-6">
              <span className="rounded-full border border-[#C86D3B]/30 bg-[#F4E8E1] px-2.5 py-0.5 text-[10px] font-bold text-[#C86D3B]">
                Direct Faculty & Institute Support
              </span>
              <h3 className="mt-2 text-xl font-normal tracking-tight text-[#141312]">
                Request Institutional Demo
              </h3>
              <p className="mt-1 text-xs text-[#6E6A63]">
                Talk to our academic team to deploy IeltsEdge for your coaching center or academy.
              </p>
            </div>

            <ContactForm />
          </div>
        </div>
      </div>
    </section>
  );
}
