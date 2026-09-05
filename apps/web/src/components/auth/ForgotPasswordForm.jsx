'use client';

import { useState } from 'react';
import Link from 'next/link';
import { forgotPasswordRequest } from '@/lib/auth-client';
import { toast } from 'sonner';
import SiteLogo from '@/components/ui/SiteLogo';
import { ArrowLeft, Mail, ShieldCheck } from 'lucide-react';

export default function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setPending(true);
    try {
      await forgotPasswordRequest(email);
      setSent(true);
      toast.success('If that account exists, a reset link is on its way.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send reset email');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      <div className="mb-6">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6A63] hover:text-[#141312] transition-colors"
        >
          <ArrowLeft className="size-3.5" />
          <span>Back to Sign In</span>
        </Link>
      </div>

      <div className="rounded-2xl border border-[#2C2B29]/15 bg-white p-6 sm:p-8 shadow-xl">
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <Link href="/" className="inline-block">
              <SiteLogo height={34} priority />
            </Link>
            <span className="rounded-full border border-[#C86D3B]/30 bg-[#F4E8E1] px-2.5 py-0.5 text-[10px] font-bold text-[#C86D3B]">
              Reset Gateway
            </span>
          </div>

          <h1 className="text-2xl font-normal tracking-tight text-[#141312]">
            Reset your password.
          </h1>
          <p className="mt-1 text-xs text-[#6E6A63]">
            Enter your registered email address and we will send you a recovery link.
          </p>
        </div>

        {sent ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 space-y-3">
            <p className="font-semibold">Check your inbox!</p>
            <p>If an account is associated with {email}, you will receive a secure reset email shortly.</p>
            <div className="pt-2 border-t border-emerald-200">
              <Link href="/login" className="text-emerald-900 font-bold hover:underline">
                Return to Sign In →
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[#2C2B29]/70" htmlFor="email">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                required
                autoComplete="email"
                className="h-10 w-full rounded-xl border border-[#EAE4DC] bg-[#FAF7F2]/50 px-3.5 text-xs text-[#141312] placeholder:text-[#6E6A63]/60 focus:border-[#C86D3B] focus:ring-1 focus:ring-[#C86D3B] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={pending}
              className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2C2B29] text-xs font-semibold text-white shadow-sm hover:bg-[#C86D3B] transition-colors disabled:opacity-50 mt-2"
            >
              <span>{pending ? 'Sending Link...' : 'Send Password Reset Link'}</span>
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-[#EAE4DC] pt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#6E6A63]">
          <ShieldCheck className="size-3.5 text-[#10B981]" />
          <span>Encrypted security verified</span>
        </div>
      </div>
    </div>
  );
}
