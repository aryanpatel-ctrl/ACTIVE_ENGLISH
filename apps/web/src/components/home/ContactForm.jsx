'use client';

import { useActionState, useState } from 'react';
import { submitContact } from '@/app/actions/contact';
import { inquiryTypes } from '@/data/contact';
import { CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/cn';

const initialState = {
  ok: false,
  message: '',
};

export default function ContactForm() {
  const [inquiryType, setInquiryType] = useState('Student');
  const [state, formAction, pending] = useActionState(submitContact, initialState);

  if (state?.ok) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-[#C86D3B]/30 bg-[#F4E8E1] p-4 text-xs font-semibold text-[#C86D3B]">
        <CheckCircle2 className="size-4 shrink-0 text-[#C86D3B]" />
        <span>{state.message || 'Thank you! Your request has been received. Our team will contact you within 24 hours.'}</span>
      </div>
    );
  }

  return (
    <form action={formAction} className="relative space-y-4 text-xs">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="name" className="text-[11px] font-semibold text-[#2C2B29]/60 uppercase tracking-wider">
            Your Name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            placeholder="John Doe"
            required
            className="h-10 w-full rounded-lg border border-[#EAE4DC] bg-[#FAF7F2]/50 px-3 text-xs text-[#141312] placeholder:text-[#6E6A63]/60 focus:border-[#C86D3B] focus:ring-1 focus:ring-[#C86D3B] focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="company" className="text-[11px] font-semibold text-[#2C2B29]/60 uppercase tracking-wider">
            Institute / Academy
          </label>
          <input
            id="company"
            name="company"
            type="text"
            placeholder="Apex Academy"
            required
            className="h-10 w-full rounded-lg border border-[#EAE4DC] bg-[#FAF7F2]/50 px-3 text-xs text-[#141312] placeholder:text-[#6E6A63]/60 focus:border-[#C86D3B] focus:ring-1 focus:ring-[#C86D3B] focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="email" className="text-[11px] font-semibold text-[#2C2B29]/60 uppercase tracking-wider">
            Email Address
          </label>
          <input
            id="email"
            name="email"
            type="email"
            placeholder="john@example.com"
            required
            className="h-10 w-full rounded-lg border border-[#EAE4DC] bg-[#FAF7F2]/50 px-3 text-xs text-[#141312] placeholder:text-[#6E6A63]/60 focus:border-[#C86D3B] focus:ring-1 focus:ring-[#C86D3B] focus:outline-none"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="phone" className="text-[11px] font-semibold text-[#2C2B29]/60 uppercase tracking-wider">
            Phone Number
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            placeholder="+91 98765 43210"
            required
            className="h-10 w-full rounded-lg border border-[#EAE4DC] bg-[#FAF7F2]/50 px-3 text-xs text-[#141312] placeholder:text-[#6E6A63]/60 focus:border-[#C86D3B] focus:ring-1 focus:ring-[#C86D3B] focus:outline-none"
          />
        </div>
      </div>

      {/* Inquiry Type Radio Group */}
      <div className="space-y-1.5 pt-1">
        <label className="text-[11px] font-semibold text-[#2C2B29]/60 uppercase tracking-wider">
          Inquiry Type
        </label>
        <div className="flex flex-wrap gap-2">
          {inquiryTypes.map((type) => (
            <label
              key={type}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-all shadow-2xs',
                inquiryType === type
                  ? 'border-[#C86D3B]/40 bg-[#F4E8E1] text-[#C86D3B] font-semibold'
                  : 'border-[#EAE4DC] bg-white text-[#2C2B29] hover:bg-[#FAF7F2]',
              )}
            >
              <input
                type="radio"
                name="inquiryType"
                value={type}
                checked={inquiryType === type}
                onChange={() => setInquiryType(type)}
                className="sr-only"
              />
              <span>{type}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Message Box */}
      <div className="space-y-1">
        <label htmlFor="message" className="text-[11px] font-semibold text-[#2C2B29]/60 uppercase tracking-wider">
          Message & Requirements
        </label>
        <textarea
          id="message"
          name="message"
          rows={3}
          placeholder="Tell us about your student batch size, branch count, or mock test requirements..."
          required
          className="w-full rounded-lg border border-[#EAE4DC] bg-[#FAF7F2]/50 p-3 text-xs text-[#141312] placeholder:text-[#6E6A63]/60 focus:border-[#C86D3B] focus:ring-1 focus:ring-[#C86D3B] focus:outline-none"
        />
      </div>

      {/* Trap for bots: invisible to people, tempting to scripts that fill every field. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="website">Leave this empty</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>

      {state?.message && !state.ok ? (
        <p className="text-xs text-rose-600 font-medium" role="alert">
          {state.message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="group inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[#2C2B29] px-6 text-xs font-medium text-[#FAF7F2] shadow-sm hover:bg-[#C86D3B] transition-colors disabled:opacity-50"
      >
        <span>{pending ? 'Submitting Request...' : 'Schedule a Consultation'}</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="size-4 text-[#C86D3B] group-hover:text-[#2C2B29] transition-colors"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z"
            clipRule="evenodd"
          />
        </svg>
      </button>
    </form>
  );
}
