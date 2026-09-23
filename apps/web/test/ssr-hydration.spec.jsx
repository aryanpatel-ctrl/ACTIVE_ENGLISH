import { renderToString } from 'react-dom/server';
import { describe, expect, it, beforeEach } from 'vitest';
import CbtShell from '@/components/exam/CbtShell';

/**
 * Hydration guard.
 *
 * The server has no localStorage, so any value read from it while rendering
 * makes the server and client emit different HTML. React reports that as a
 * hydration mismatch and throws the tree away. jsdom tests cannot see it,
 * because they never server-render — which is exactly how it slipped through.
 *
 * So: render on the "server" with storage populated, and assert the markup
 * does not depend on it.
 */

const sections = [{ id: 's1', orderIndex: 1, title: 'Passage One', passageText: '<p>Body.</p>' }];
const questions = [
  {
    orderIndex: 1,
    sectionId: 's1',
    questionId: 'q1',
    question: {
      id: 'q1',
      payload: {
        primitive: 'radio_select',
        prompt: 'Q1?',
        options: [{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }],
        correct_answer: 'B',
      },
    },
  },
];

beforeEach(() => localStorage.clear());

describe('CbtShell server rendering', () => {
  it('renders without a browser and shows the placeholder name', () => {
    const html = renderToString(<CbtShell sections={sections} questions={questions} />);
    expect(html).toContain('Candidate');
  });

  it('produces the same markup whether or not someone is signed in', () => {
    const anonymous = renderToString(
      <CbtShell sections={sections} questions={questions} />,
    );

    localStorage.setItem(
      'ielts_auth_user',
      JSON.stringify({ fullName: 'Asha Patel', email: 'asha@test.local' }),
    );
    const signedIn = renderToString(
      <CbtShell sections={sections} questions={questions} />,
    );

    // If these differ, the name is being read during render and hydration
    // will mismatch on every signed-in student.
    expect(signedIn).toBe(anonymous);
    expect(signedIn).not.toContain('Asha Patel');
  });
});
