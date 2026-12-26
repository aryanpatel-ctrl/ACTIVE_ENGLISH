'use client';

import Link from 'next/link';

/**
 * Shown in place of the exam and its result once a paper of a mock has been submitted. A mock's
 * results are released together, when marking is complete, so nothing about the score is shown here
 * (the server does not send it either).
 */
export default function MockSubmittedNotice({ autoSubmitted = false, skill = '' }) {
  const paper = skill === 'listening' ? 'Listening' : skill === 'reading' ? 'Reading' : skill.startsWith('writing') ? 'Writing' : 'paper';
  return (
    <main
      data-testid="mock-submitted"
      style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'Georgia, Times New Roman, serif' }}
    >
      <div style={{ maxWidth: 520, textAlign: 'center' }}>
        <h1 style={{ fontSize: 24, marginBottom: 12 }}>
          {autoSubmitted ? `Time is up. Your ${paper} answers were submitted.` : `Your ${paper} answers are submitted.`}
        </h1>
        <p style={{ color: '#444', lineHeight: 1.6, marginBottom: 8 }}>
          Your results for this mock are not shown yet. When all your papers are marked you will get
          one email with your bands, and they will appear on your mock page.
        </p>
        <p style={{ color: '#666', lineHeight: 1.6, marginBottom: 24 }}>
          If your mock has more papers, go back to it and start the next one.
        </p>
        <Link
          href="/student/mocks"
          style={{ display: 'inline-block', padding: '10px 20px', background: '#1f2328', color: '#fff', borderRadius: 6, textDecoration: 'none' }}
        >
          Back to my mocks
        </Link>
      </div>
    </main>
  );
}
