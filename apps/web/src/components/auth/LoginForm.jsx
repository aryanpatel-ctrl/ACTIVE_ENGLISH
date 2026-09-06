'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { portalPathForRole } from '@ielts/shared';
import { loginRequest, storeAuth } from '@/lib/auth-client';
import { toast } from 'sonner';
import SiteLogo from '@/components/ui/SiteLogo';
import { ArrowLeft, Check, Eye, EyeOff, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';

const DEMO_ACCOUNTS = [
  {
    id: 'student',
    label: 'Student',
    email: 'student@preppath.in',
    password: 'Student123!',
  },
  {
    id: 'admin',
    label: 'Admin',
    email: 'admin@preppath.in',
    password: 'Admin123!',
  },
  {
    id: 'faculty',
    label: 'Faculty',
    email: 'faculty@preppath.in',
    password: 'Faculty123!',
  },
];

export default function LoginForm() {
  const router = useRouter();
  const [demoRole, setDemoRole] = useState('student');
  const [email, setEmail] = useState(DEMO_ACCOUNTS[0].email);
  const [password, setPassword] = useState(DEMO_ACCOUNTS[0].password);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [pending, setPending] = useState(false);

  const selectDemoRole = (account) => {
    setDemoRole(account.id);
    setEmail(account.email);
    setPassword(account.password);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setPending(true);

    try {
      const result = await loginRequest(email, password);
      storeAuth(result);
      router.replace(portalPathForRole(result.user.role));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto">
      {/* Top Back to Home link */}
      <div className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6A63] hover:text-[#141312] transition-colors"
        >
          <ArrowLeft className="size-3.5" />
          <span>Back to Home</span>
        </Link>
      </div>

      {/* Main Paper Card matching Copperlane aesthetic */}
      <div className="rounded-2xl border border-[#2C2B29]/15 bg-white p-6 sm:p-8 shadow-xl">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <Link href="/" className="inline-block">
              <SiteLogo height={34} priority />
            </Link>
            <div className="inline-flex items-center gap-1 rounded-full border border-[#C86D3B]/30 bg-[#F4E8E1] px-2.5 py-0.5 text-[10px] font-bold text-[#C86D3B]">
              <span>◆</span>
              <span>CBT Portal</span>
            </div>
          </div>

          <h1 className="text-2xl font-normal tracking-tight text-[#141312]">
            Sign in to your portal.
          </h1>
          <p className="mt-1 text-xs text-[#6E6A63]">
            Welcome back! Select a demo role or enter your credentials.
          </p>
        </div>

        {/* Demo Role Switcher Pills */}
        <div className="mb-5 space-y-1.5">
          <label className="text-[10px] font-bold uppercase tracking-wider text-[#6E6A63]">
            Quick Demo Accounts
          </label>
          <div className="grid grid-cols-3 gap-2">
            {DEMO_ACCOUNTS.map((account) => {
              const selected = demoRole === account.id;
              return (
                <button
                  key={account.id}
                  type="button"
                  onClick={() => selectDemoRole(account)}
                  className={cn(
                    'flex items-center justify-center gap-1 rounded-full py-1.5 text-xs font-medium transition-all border',
                    selected
                      ? 'bg-[#2C2B29] text-white border-[#2C2B29] shadow-xs'
                      : 'bg-[#FAF7F2] text-[#2C2B29] border-[#EAE4DC] hover:bg-[#EAE4DC]',
                  )}
                >
                  {selected && <Check className="size-3" />}
                  <span>{account.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Email */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-[#2C2B29]/70" htmlFor="email">
              Email Address
            </label>
            <div className="relative">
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
          </div>

          {/* Password */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-[#2C2B29]/70" htmlFor="password">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
                required
                autoComplete="current-password"
                className="h-10 w-full rounded-xl border border-[#EAE4DC] bg-[#FAF7F2]/50 px-3.5 pr-10 text-xs text-[#141312] placeholder:text-[#6E6A63]/60 focus:border-[#C86D3B] focus:ring-1 focus:ring-[#C86D3B] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E6A63] hover:text-[#141312]"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {/* Options Row */}
          <div className="flex items-center justify-between text-xs pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-[#6E6A63]">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(event) => setRememberMe(event.target.checked)}
                className="size-3.5 rounded border-[#EAE4DC] accent-[#C86D3B]"
              />
              <span>Remember me</span>
            </label>

            <Link
              href="/forgot-password"
              className="text-[#C86D3B] hover:underline font-medium"
            >
              Forgot password?
            </Link>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={pending}
            className="group inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2C2B29] text-xs font-semibold text-white shadow-sm hover:bg-[#C86D3B] transition-colors disabled:opacity-50 mt-2"
          >
            <span>{pending ? 'Signing In...' : 'Sign In to Dashboard'}</span>
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="size-4 text-[#C86D3B] group-hover:text-white transition-colors"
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

        {/* Bottom Security Note */}
        <div className="mt-6 border-t border-[#EAE4DC] pt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#6E6A63]">
          <ShieldCheck className="size-3.5 text-[#10B981]" />
          <span>Encrypted 256-bit SSL connection</span>
        </div>
      </div>
    </div>
  );
}
