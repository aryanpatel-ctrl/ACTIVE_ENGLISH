import Link from 'next/link';
import SiteLogo from '@/components/ui/SiteLogo';

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="bg-ink text-[#FDFBF7]">
      <div className="max-w-content mx-auto px-6 py-12 lg:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-5">
            <Link aria-label="IeltsEdge home" href="/">
              <SiteLogo height={36} priority />
            </Link>
            <p className="text-white/85 mt-4 max-w-sm text-sm leading-relaxed font-normal">
              The AI-native platform for IELTS Computer-Delivered test preparation, essay evaluation, and institutional mock assessment.
            </p>
          </div>

          <nav aria-label="Footer navigation" className="grid grid-cols-3 gap-8 lg:col-span-7">
            <div>
              <h3 className="text-white/60 text-xs font-semibold tracking-wider uppercase">Platform</h3>
              <ul className="mt-4 space-y-3">
                <li>
                  <Link className="text-white/90 hover:text-white text-sm font-normal transition-colors" href="/login">
                    Reading CBT
                  </Link>
                </li>
                <li>
                  <Link className="text-white/90 hover:text-white text-sm font-normal transition-colors" href="/login">
                    Listening Audio
                  </Link>
                </li>
                <li>
                  <Link className="text-white/90 hover:text-white text-sm font-normal transition-colors" href="/login">
                    AI Writing Grader
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-white/60 text-xs font-semibold tracking-wider uppercase">Portals</h3>
              <ul className="mt-4 space-y-3">
                <li>
                  <Link className="text-white/90 hover:text-white text-sm font-normal transition-colors" href="/login">
                    Student Login
                  </Link>
                </li>
                <li>
                  <Link className="text-white/90 hover:text-white text-sm font-normal transition-colors" href="/login">
                    Faculty Review Desk
                  </Link>
                </li>
                <li>
                  <Link className="text-white/90 hover:text-white text-sm font-normal transition-colors" href="/login">
                    Admin Portal
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-white/60 text-xs font-semibold tracking-wider uppercase">Legal</h3>
              <ul className="mt-4 space-y-3">
                <li>
                  <a className="text-white/90 hover:text-white text-sm font-normal transition-colors" href="#contact">
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a className="text-white/90 hover:text-white text-sm font-normal transition-colors" href="#contact">
                    Terms of Service
                  </a>
                </li>
                <li>
                  <a className="text-white/90 hover:text-white text-sm font-normal transition-colors" href="#contact">
                    Security
                  </a>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        <div className="border-white/15 text-white/70 mt-12 flex flex-col items-center justify-between gap-4 border-t pt-8 text-xs sm:flex-row">
          <p>
            © {year} IeltsEdge / Active English. All rights reserved. IELTS® is a registered trademark of Cambridge
            University Press &amp; Assessment, the British Council, and IDP Education. IeltsEdge is an independent
            exam-preparation platform and is not affiliated with, endorsed by, or officially connected to any of
            those organizations.
          </p>
          <div className="flex gap-6">
            <a className="hover:text-white transition-colors" href="#contact">
              Privacy
            </a>
            <a className="hover:text-white transition-colors" href="#contact">
              Terms
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
