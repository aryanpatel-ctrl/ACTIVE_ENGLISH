import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Hydration guard for the portal shells.
 *
 * Each shell decides between a loading skeleton and the real sidebar from
 * `ready`. Seeding `ready` from localStorage in a lazy useState initialiser
 * makes the server emit the skeleton and the client emit the sidebar, which is
 * the mismatch React reported on /admin. StudentShell was fixed earlier;
 * AdminShell and FacultyShell carried the same bug untouched.
 *
 * The server never has localStorage, so server markup must not depend on it.
 */

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin',
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }) => (
    <a href={typeof href === 'string' ? href : '#'} {...rest}>{children}</a>
  ),
}));
vi.mock('@/lib/auth-client', async (orig) => {
  const actual = await orig();
  return { ...actual, fetchMe: async () => { throw new Error('no session on the server'); }, logoutRequest: async () => undefined };
});
vi.mock('@/hooks/useSessionGuard', () => ({ useSessionGuard: () => undefined }));
vi.mock('@/components/student/StudentNotificationBell', () => ({ default: () => <div /> }));

const { default: AdminShell } = await import('@/components/admin/AdminShell');
const { default: FacultyShell } = await import('@/components/faculty/FacultyShell');
const { default: StudentShell } = await import('@/components/student/StudentShell');

const signIn = (role) =>
  localStorage.setItem(
    'ielts_auth_user',
    JSON.stringify({ id: 'u1', fullName: 'Asha Patel', email: 'asha@test.local', role }),
  );

beforeEach(() => localStorage.clear());

describe.each([
  ['AdminShell', AdminShell, 'admin'],
  ['FacultyShell', FacultyShell, 'faculty'],
  ['StudentShell', StudentShell, 'student'],
])('%s server rendering', (name, Shell, role) => {
  it('emits identical markup whether or not a session is stored', () => {
    const anonymous = renderToString(<Shell><p>child</p></Shell>);
    signIn(role);
    const signedIn = renderToString(<Shell><p>child</p></Shell>);

    // Differing markup here means `ready` or `user` is read during render and
    // every signed-in visit will mismatch on hydration.
    expect(signedIn).toBe(anonymous);
  });

  it('server-renders the loading state, never the signed-in sidebar', () => {
    signIn(role);
    const html = renderToString(<Shell><p>child</p></Shell>);
    expect(html).not.toContain('Asha Patel');
  });
});
