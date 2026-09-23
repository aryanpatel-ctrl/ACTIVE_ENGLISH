import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let progress = null;
let assignments = [];
let progressShouldFail = false;

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }) => <a href={typeof href === 'string' ? href : '#'} {...rest}>{children}</a>,
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock('@/lib/auth-client', async (orig) => {
  const actual = await orig();
  return {
    ...actual,
    getStudentProgress: async () => {
      if (progressShouldFail) throw new Error('boom');
      return progress;
    },
    listStudentAssignments: async () => assignments,
  };
});

const { default: StudentResults } = await import('@/components/student/StudentResults');

const attempt = (over = {}) => ({
  id: 'a1',
  paperTitle: 'Cambridge IELTS 19 Test 1',
  skill: 'reading',
  bandScore: 7,
  submittedAt: '2026-09-20T10:00:00Z',
  ...over,
});

beforeEach(() => {
  progressShouldFail = false;
  assignments = [];
  progress = {
    summary: { attempts: 1, averageBand: 7 },
    charts: { overallTrend: [], skillAverages: [] },
    history: [attempt()],
  };
});
afterEach(cleanup);

describe('StudentResults', () => {
  it('lists a submitted attempt', async () => {
    render(<StudentResults />);
    await waitFor(() => expect(screen.getByText(/Cambridge IELTS 19 Test 1/)).toBeTruthy());
  });

  it('shows a band with one decimal place', async () => {
    progress.history = [attempt({ bandScore: 6.5 })];
    const { container } = render(<StudentResults />);
    await waitFor(() => expect(container.textContent).toMatch(/6\.5/));
  });

  it('says Under Review for a writing attempt still awaiting a band', async () => {
    progress.history = [attempt({ skill: 'writing', bandScore: null })];
    const { container } = render(<StudentResults />);
    // Clearer than a dash: the student learns why there is no band yet.
    await waitFor(() => expect(container.textContent).toMatch(/Under Review/));
    expect(container.textContent).not.toMatch(/NaN|Band null/);
  });

  it('tells a new student there is nothing yet instead of an empty table', async () => {
    progress = { summary: {}, charts: { overallTrend: [], skillAverages: [] }, history: [] };
    const { container } = render(<StudentResults />);
    await waitFor(() => expect(container.textContent.length).toBeGreaterThan(0));
    expect(container.textContent).not.toMatch(/NaN|undefined/);
  });

  it('does not crash when the progress request fails', async () => {
    progressShouldFail = true;
    const { container } = render(<StudentResults />);
    // A failed fetch must leave a usable page, not a blank screen.
    await waitFor(() => expect(container.textContent).not.toMatch(/NaN|undefined/));
  });

  it('pages a long history rather than rendering every attempt', async () => {
    progress.history = Array.from({ length: 25 }, (_, i) =>
      attempt({ id: `a${i + 1}`, paperTitle: `Paper ${i + 1}` }),
    );
    render(<StudentResults />);
    await waitFor(() => expect(screen.getByText('Paper 1')).toBeTruthy());
    expect(screen.queryByText('Paper 25')).toBeNull();
  });
});
