import { renderToString } from 'react-dom/server';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
let meResult = { id: 'u1', fullName: 'Asha Patel', email: 'asha@test.local', role: 'student' };
let meShouldFail = false;

vi.mock('next/navigation', () => ({
  usePathname: () => '/student',
  useRouter: () => ({ replace, push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }) => <a href={typeof href === 'string' ? href : '#'} {...rest}>{children}</a>,
}));
vi.mock('@/lib/auth-client', async (orig) => {
  const actual = await orig();
  return {
    ...actual,
    fetchMe: async () => {
      if (meShouldFail) throw new Error('unauthenticated');
      return meResult;
    },
    logoutRequest: async () => undefined,
  };
});
vi.mock('@/hooks/useSessionGuard', () => ({ useSessionGuard: () => undefined }));
vi.mock('@/components/student/StudentNotificationBell', () => ({
  default: () => <div data-testid="bell" />,
}));

const { default: StudentShell } = await import('@/components/student/StudentShell');

const signIn = () =>
  localStorage.setItem(
    'ielts_auth_user',
    JSON.stringify({ id: 'u1', fullName: 'Asha Patel', email: 'asha@test.local', role: 'student' }),
  );

beforeEach(() => {
  localStorage.clear();
  replace.mockClear();
  meShouldFail = false;
  meResult = { id: 'u1', fullName: 'Asha Patel', email: 'asha@test.local', role: 'student' };
});
afterEach(cleanup);

describe('StudentShell hydration safety', () => {
  // The bug this guards: `ready` was seeded from localStorage, so the server
  // rendered the skeleton and the client rendered the portal, and React threw
  // the tree away with a hydration mismatch.
  it('server-renders the same markup whether or not someone is signed in', () => {
    const anonymous = renderToString(<StudentShell><p>child</p></StudentShell>);
    signIn();
    const signedIn = renderToString(<StudentShell><p>child</p></StudentShell>);
    expect(signedIn).toBe(anonymous);
  });

  it('does not read the signed-in name during server render', () => {
    signIn();
    const html = renderToString(<StudentShell><p>child</p></StudentShell>);
    expect(html).not.toContain('Asha Patel');
  });
});

describe('StudentShell behaviour', () => {
  it('shows the portal and its children once the session resolves', async () => {
    signIn();
    render(<StudentShell><p>dashboard body</p></StudentShell>);
    await waitFor(() => expect(screen.getByText('dashboard body')).toBeTruthy());
  });

  it('sends a non-student away from the portal', async () => {
    meResult = { id: 'u2', fullName: 'Admin', email: 'a@test.local', role: 'admin' };
    render(<StudentShell><p>dashboard body</p></StudentShell>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
  });

  it('sends a signed-out visitor to login when the session check fails', async () => {
    meShouldFail = true;
    render(<StudentShell><p>dashboard body</p></StudentShell>);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
  });

  it('keeps a stored student signed in even if the session check fails', async () => {
    signIn();
    meShouldFail = true;
    render(<StudentShell><p>dashboard body</p></StudentShell>);
    // A transient network failure must not eject someone mid-session.
    await waitFor(() => expect(screen.getByText('dashboard body')).toBeTruthy());
    expect(replace).not.toHaveBeenCalledWith('/login');
  });
});
