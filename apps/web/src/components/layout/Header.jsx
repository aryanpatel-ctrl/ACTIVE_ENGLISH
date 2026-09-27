'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import SiteLogo from '@/components/ui/SiteLogo';

export default function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setScrolled(true);
      } else {
        setScrolled(false);
      }
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <>
      {/* Spacer for banner and header height */}
      <div style={{ height: 'calc(64px + var(--banner-height))' }} aria-hidden="true" />

      {/* Fixed Navbar Container */}
      <div
        className="fixed right-0 left-0 z-50 flex justify-center px-4 transition-all duration-300"
        style={{ top: 'var(--banner-height)' }}
      >
        <nav
          className={`transition-all duration-300 ease-out ${
            scrolled || mobileMenuOpen
              ? 'bg-[#FAF7F2]/80 backdrop-blur-md border border-[#2C2B29]/10 shadow-[0_8px_30px_rgb(0,0,0,0.06)] rounded-2xl mt-2 py-3 px-6'
              : 'bg-transparent border border-transparent shadow-none rounded-none mt-0 py-4 px-6'
          }`}
          style={{
            width: '100%',
            maxWidth: 'var(--max-width)',
          }}
        >
          <div className="flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr]">
            <Link className="flex items-center" aria-label="IeltsEdge home" href="/">
              <SiteLogo height={36} priority />
            </Link>

            <div className="hidden items-center transition-all duration-300 lg:flex" style={{ gap: '32px' }}>
              <a
                className="text-charcoal hover:text-ink focus-visible:outline-accent text-sm font-normal transition-colors hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                href="#features"
              >
                Features
              </a>
              <a
                className="text-charcoal hover:text-ink focus-visible:outline-accent text-sm font-normal transition-colors hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                href="#features"
              >
                CBT Engine
              </a>
              <a
                className="text-charcoal hover:text-ink focus-visible:outline-accent text-sm font-normal transition-colors hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
                href="#contact"
              >
                Institutes
              </a>
            </div>

            <div className="flex items-center gap-3 lg:justify-self-end">
              <Link
                href="/login"
                className="text-sm font-normal text-charcoal hover:text-ink px-3 py-1.5 transition-colors hidden sm:inline-block"
              >
                Sign in
              </Link>

              <Link
                href="/login"
                className="group bg-charcoal text-paper hover:bg-accent focus-visible:outline-accent hidden items-center rounded-full font-normal transition-all focus-visible:outline-2 focus-visible:outline-offset-2 lg:inline-flex"
                style={{ padding: '8px 16px', fontSize: '14px', gap: '6px', marginRight: 0 }}
              >
                Launch Free Test
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="text-accent group-hover:text-charcoal transition-colors"
                  style={{ width: '16px', height: '16px' }}
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M3 10a.75.75 0 0 1 .75-.75h10.638L10.23 5.29a.75.75 0 1 1 1.04-1.08l5.5 5.25a.75.75 0 0 1 0 1.08l-5.5 5.25a.75.75 0 1 1-1.04-1.08l4.158-3.96H3.75A.75.75 0 0 1 3 10Z"
                    clipRule="evenodd"
                  />
                </svg>
              </Link>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="text-ink hover:text-accent focus-visible:outline-accent flex size-10 items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 lg:hidden"
                aria-label="Open menu"
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? (
                  <X className="size-6" />
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="size-6"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {/* Mobile dropdown */}
          {mobileMenuOpen && (
            <div className="border-charcoal/10 mt-3 flex flex-col border-t pt-4 lg:hidden">
              <a
                className="text-ink hover:text-accent focus-visible:outline-accent py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
              >
                Features
              </a>
              <a
                className="text-ink hover:text-accent focus-visible:outline-accent py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
              >
                CBT Engine
              </a>
              <a
                className="text-ink hover:text-accent focus-visible:outline-accent py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                href="#contact"
                onClick={() => setMobileMenuOpen(false)}
              >
                Institutes
              </a>
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="bg-charcoal text-paper hover:bg-accent focus-visible:outline-accent mt-3 inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-medium transition-all focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                Launch Free Test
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
          )}
        </nav>
      </div>
    </>
  );
}
