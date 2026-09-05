import Link from 'next/link';

export default function TopStrip() {
  return (
    <div className="fixed top-0 right-0 left-0 z-[60] w-full bg-[color:var(--color-charcoal)] text-[color:var(--color-paper)]">
      <div className="mx-auto flex h-[var(--banner-height)] max-w-[var(--max-width-content)] items-center justify-center px-6 text-center text-xs sm:text-sm">
        <span>
          Copperlane closes $4.1M Seed led by TQ Ventures.{' '}
          <Link
            className="inline-flex items-center gap-1 underline transition-transform duration-150 ease-out hover:-translate-y-0.5 motion-reduce:transform-none"
            href="#contact"
          >
            Read blog<span aria-hidden="true">↗</span>
          </Link>
        </span>
      </div>
    </div>
  );
}
