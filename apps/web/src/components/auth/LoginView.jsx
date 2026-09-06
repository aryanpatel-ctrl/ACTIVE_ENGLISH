'use client';

import LoginForm from './LoginForm';
import LoginPreview from './LoginPreview';

export default function LoginView() {
  return (
    <div className="min-h-screen bg-sand relative overflow-hidden flex items-center justify-center p-4 sm:p-6 lg:p-12">
      {/* ── Exact Copperlane Terracotta Radial Dot Grid Pattern ── */}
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

      {/* Main Grid Container */}
      <div className="relative z-10 w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
        <LoginForm />
        <LoginPreview />
      </div>
    </div>
  );
}
