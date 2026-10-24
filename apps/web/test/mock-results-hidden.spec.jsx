import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Mock results are released together, later. Before that the student's pages say they are pending
 * and show no band; after, the bands, with a note when Writing was assessed by AI.
 */
const api = vi.hoisted(() => ({ getStudentAssignment: vi.fn(), startAttempt: vi.fn() }));
vi.mock('@/lib/auth-client', () => api);
vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'a1' }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import StudentMockDetail from '@/components/student/StudentMockDetail';
import MockSubmittedNotice from '@/components/exam/MockSubmittedNotice';

const paper = (id, skill) => ({ id, title: `${skill} paper`, skill, status: 'published' });
const assignment = (over = {}) => ({
  id: 'a1',
  status: 'in_progress',
  resultsReleased: false,
  readingBandScore: null,
  listeningBandScore: null,
  writingBandScore: null,
  overallBandScore: null,
  writingMarking: 'faculty',
  sat: { reading: true, listening: true, writing: false },
  mockTest: { id: 'm1', title: 'Mock', status: 'live', scheduledLaunchAt: new Date(Date.now() - 3_600_000).toISOString(), availableUntil: new Date(Date.now() + 3_600_000).toISOString() },
  papers: { reading: paper('r', 'reading'), listening: paper('l', 'listening'), writing: paper('w', 'writing') },
  ...over,
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('StudentMockDetail', () => {
  it('says results are pending, shows no band, and marks the submitted papers as submitted', async () => {
    api.getStudentAssignment.mockResolvedValue(assignment());
    render(<StudentMockDetail />);
    expect(await screen.findByTestId('results-pending')).toBeTruthy();
    expect(screen.getAllByText('Submitted')).toHaveLength(2);
    expect(screen.queryByText(/Band \d/)).toBeNull();
    // The Writing paper can still be started.
    expect(screen.getByRole('button', { name: /Start Writing/ })).toBeTruthy();
  });

  it('shows the bands once released, and says when Writing was assessed by AI', async () => {
    api.getStudentAssignment.mockResolvedValue(
      assignment({
        status: 'completed',
        resultsReleased: true,
        readingBandScore: 7,
        listeningBandScore: 6.5,
        writingBandScore: 6,
        overallBandScore: 6.5,
        writingBandSource: 'ai',
        sat: { reading: true, listening: true, writing: true },
      }),
    );
    render(<StudentMockDetail />);
    await waitFor(() => expect(screen.getByText('Band 7.0')).toBeTruthy());
    expect(screen.queryByTestId('results-pending')).toBeNull();
    expect(screen.getByTestId('ai-assessed-note')).toBeTruthy();
  });
});

describe('MockSubmittedNotice', () => {
  it('tells the student the paper is in and shows nothing about the score', () => {
    render(<MockSubmittedNotice skill="reading" />);
    expect(screen.getByText(/Your Reading answers are submitted/)).toBeTruthy();
    expect(screen.getByText(/one email with your bands/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/band \d|score|correct/i);
  });

  it('says so when time ran out', () => {
    render(<MockSubmittedNotice skill="writing" autoSubmitted />);
    expect(screen.getByText(/Time is up\. Your Writing answers were submitted/)).toBeTruthy();
  });
});
