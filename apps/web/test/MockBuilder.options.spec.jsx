import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * docs/IMPROVEMENT_PLAN.md 5.8. The mock builder used to load only the first 100 published papers
 * and the first 50 students, silently. Now each skill is searched on the server, the page says how
 * many more exist, an already attached paper stays selectable, and students load in pages.
 */
const api = vi.hoisted(() => ({
  listPapers: vi.fn(),
  listUsers: vi.fn(),
  getPaper: vi.fn(),
  getMockTest: vi.fn(),
  getMockReadiness: vi.fn(),
  createMockTest: vi.fn(),
  updateMockTest: vi.fn(),
  launchMockTest: vi.fn(),
}));

vi.mock('@/lib/auth-client', () => api);
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import MockBuilder from '@/components/admin/MockBuilder';

const paper = (id, skill) => ({ id, title: `Paper ${id}`, skill, status: 'published', questionCount: 40 });
const students = (from, to) =>
  Array.from({ length: to - from }, (_, i) => ({ id: `s${from + i}`, fullName: `Student ${from + i}`, email: `s${from + i}@x.test` }));

beforeEach(() => {
  api.listPapers.mockImplementation(async ({ skill, search }) => ({
    items: search ? [paper(`${skill}-match`, skill)] : [paper(`${skill}-1`, skill)],
    total: search ? 1 : 250,
  }));
  api.listUsers.mockImplementation(async ({ page = 1 }) => ({
    items: page === 1 ? students(0, 50) : students(50, 80),
    total: 80,
  }));
  api.getMockReadiness.mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MockBuilder options', () => {
  it('asks the server for each skill and says when more papers exist', async () => {
    render(<MockBuilder />);
    await waitFor(() => expect(screen.getAllByText(/Showing 1 of 250 papers/)).toHaveLength(3));
    const skills = api.listPapers.mock.calls.map(([q]) => q.skill).sort();
    expect(skills).toEqual(['listening', 'reading', 'writing']);
  });

  it('searches one skill without touching the others', async () => {
    render(<MockBuilder />);
    await waitFor(() => expect(screen.getAllByText(/Showing 1 of 250/)).toHaveLength(3));
    fireEvent.change(screen.getByLabelText('Search Reading Paper'), { target: { value: 'cam' } });
    await waitFor(() => expect(screen.getByRole('option', { name: /Paper reading-match/ })).toBeTruthy());
    expect(screen.getAllByText(/Showing 1 of 250/)).toHaveLength(2);
  });

  it('keeps an attached paper selectable when it is outside the shown page', async () => {
    api.getMockTest.mockResolvedValue({ title: 'Mock one', readingPaperId: 'old-reading', status: 'draft', assignments: [] });
    api.getPaper.mockResolvedValue(paper('old-reading', 'reading'));
    render(<MockBuilder mockId="m1" />);
    await waitFor(() => expect(screen.getByRole('option', { name: /Paper old-reading/ })).toBeTruthy());
  });

  it('loads further students on request instead of stopping at 50', async () => {
    render(<MockBuilder />);
    fireEvent.click(await screen.findByText('Selected Student Cohort'));
    fireEvent.click(await screen.findByText(/Show more \(50 of 80 shown\)/));
    await waitFor(() => expect(screen.getByText('Student 79')).toBeTruthy());
    expect(screen.queryByText(/Show more/)).toBeNull();
    expect(api.listUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });
});
