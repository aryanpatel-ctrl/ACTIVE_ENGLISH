'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { resetPasswordRequest } from '@/lib/auth-client';
import { toast } from 'sonner';
import SiteLogo from '@/components/ui/SiteLogo';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export default function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setPending(true);
    try {
      await resetPasswordRequest(token, password);
      toast.success('Password updated. Sign in with your new password.');
      router.replace('/login');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not reset password');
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
              New Password
            </span>
          </div>

          <h1 className="text-2xl font-normal tracking-tight text-[#141312]">
            Create a new password.
          </h1>
          <p className="mt-1 text-xs text-[#6E6A63]">
            Use at least 8 characters with a mix of letters and numbers.
          </p>
        </div>

        {!token ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 space-y-3">
            <p className="font-semibold">Invalid or expired reset link</p>
            <p>This password reset URL is missing a valid security token. Please request a new link.</p>
            <div className="pt-2 border-t border-rose-200">
              <Link href="/forgot-password" className="text-rose-900 font-bold hover:underline">
                Request New Reset Link →
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-[#2C2B29]/70" htmlFor="password">
                New Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                minLength={8}
                required
                autoComplete="new-password"
                className="h-10 w-full rounded-xl border border-[#EAE4DC] bg-[#FAF7F2]/50 px-3.5 text-xs text-[#141312] placeholder:text-[#6E6A63]/60 focus:border-[#C86D3B] focus:ring-1 focus:ring-[#C86D3B] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={pending}
              className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2C2B29] text-xs font-semibold text-white shadow-sm hover:bg-[#C86D3B] transition-colors disabled:opacity-50 mt-2"
            >
              <span>{pending ? 'Updating Password...' : 'Save & Sign In'}</span>
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-[#EAE4DC] pt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#6E6A63]">
          <ShieldCheck className="size-3.5 text-[#10B981]" />
          <span>Encrypted 256-bit SSL verification</span>
        </div>
      </div>
    </div>
  );
}
