import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** docs/IMPROVEMENT_PLAN.md 2.3: staff can see that an attempt's answers reached the server after the deadline. */
const h = vi.hoisted(() => ({ attempt: null }));
vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'att-1' }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/lib/auth-client', async (orig) => ({ ...(await orig()), getAdminAttempt: async () => h.attempt }));

const { default: LateSyncNotice } = await import('@/components/ui/LateSyncNotice');
const { default: AdminAttemptView } = await import('@/components/admin/AdminAttemptView');

afterEach(cleanup);

describe('LateSyncNotice', () => {
  it('says what happened, and when', () => {
    render(<LateSyncNotice at="2026-10-24T10:05:00.000Z" />);
    const note = screen.getByTestId('late-sync-notice');
    expect(note.textContent).toMatch(/sent late/i);
    expect(note.textContent).toMatch(/connection/i);
    expect(note.textContent).toMatch(/before the deadline/i);
  });

  it('renders nothing for a normal attempt', () => {
    const { container } = render(<LateSyncNotice at={null} />);
    expect(container.textContent).toBe('');
  });
});

describe('the admin attempt view', () => {
  const base = {
    id: 'att-1', status: 'auto_submitted', bandScore: 5, rawScore: 20, maxScore: 40,
    student: { id: 's1', fullName: 'Asha Patel', email: 'a@b.com' },
    paper: { title: 'Reading 1', skill: 'reading', paperQuestions: [], sections: [], writingPrompts: [] },
    integrity: { leaveCount: 0, copyCount: 0, pasteCount: 0, events: [] }, answers: {},
  };

  it('shows the notice when the answers arrived after the deadline', async () => {
    h.attempt = { ...base, lateSyncedAt: '2026-10-24T10:05:00.000Z' };
    render(<AdminAttemptView />);
    await waitFor(() => expect(screen.getByTestId('late-sync-notice')).toBeTruthy());
  });

  it('shows nothing extra for a normal attempt', async () => {
    h.attempt = { ...base, lateSyncedAt: null };
    render(<AdminAttemptView />);
    await waitFor(() => expect(screen.getByText('Reading 1')).toBeTruthy());
    expect(screen.queryByTestId('late-sync-notice')).toBeNull();
  });
});
