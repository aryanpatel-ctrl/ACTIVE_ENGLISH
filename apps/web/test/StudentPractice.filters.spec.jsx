import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * The practice list is filtered by source first and then by the volume inside
 * that source. A volume number only means something once you know which book it
 * came from, so the volume dropdown stays hidden until a source is chosen, and
 * choosing a different source re-scopes it and clears whatever was picked.
 */

const listStudentPracticePapers = vi.fn();

vi.mock('@/lib/auth-client', () => ({
  listStudentPracticePapers: (...args) => listStudentPracticePapers(...args),
  startAttempt: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import StudentPractice from '@/components/student/StudentPractice';

const paper = (id, title, source, sourceVolume) => ({
  id,
  title,
  source,
  sourceVolume,
  skill: 'reading',
  latestAttempt: null,
  _count: { sections: 3 },
});

beforeEach(() => {
  listStudentPracticePapers.mockReset();
  listStudentPracticePapers.mockResolvedValue({
    items: [
      paper('a', 'Cambridge IELTS 19 Test 1', 'Cambridge', 19),
      paper('b', 'Cambridge IELTS 18 Test 1', 'Cambridge', 18),
      paper('c', 'Road to IELTS Test 1', 'Road to IELTS', 2),
    ],
  });
});

afterEach(cleanup);

describe('StudentPractice source and volume filters', () => {
  it('offers no volume dropdown until a source is chosen', async () => {
    const user = userEvent.setup();
    render(<StudentPractice skill="reading" />);

    await screen.findByText('Cambridge IELTS 19 Test 1');

    const sourceSelect = screen.getByLabelText('Filter by source');
    expect(sourceSelect.value).toBe('all');
    expect([...sourceSelect.options].map((o) => o.textContent)).toEqual([
      'All sources (2)',
      'Cambridge',
      'Road to IELTS',
    ]);
    // Volumes are meaningless across sources, so there is nothing to pick yet.
    expect(screen.queryByLabelText('Filter by volume')).toBeNull();

    await user.selectOptions(sourceSelect, 'Cambridge');

    const volumeSelect = await screen.findByLabelText('Filter by volume');
    expect(volumeSelect.value).toBe('all');
    expect([...volumeSelect.options].map((o) => o.textContent)).toEqual([
      'All volumes (2)',
      'Cambridge 19',
      'Cambridge 18',
    ]);
    expect(screen.queryByText('Road to IELTS Test 1')).toBeNull();
  });

  it('keeps the same shape for a source added later', async () => {
    // Nothing about the two dropdowns is Cambridge-specific: a new source such
    // as Practice Tests Plus gets its own volume list for free.
    const user = userEvent.setup();
    render(<StudentPractice skill="reading" />);
    await screen.findByText('Cambridge IELTS 19 Test 1');

    await user.selectOptions(screen.getByLabelText('Filter by source'), 'Road to IELTS');

    const volumeSelect = await screen.findByLabelText('Filter by volume');
    expect([...volumeSelect.options].map((o) => o.textContent)).toEqual([
      'All volumes (1)',
      'Road to IELTS 2',
    ]);
    expect(screen.queryByText('Cambridge IELTS 19 Test 1')).toBeNull();
  });

  it('shows only the picked volume, and resets it when the source changes', async () => {
    const user = userEvent.setup();
    render(<StudentPractice skill="reading" />);
    await screen.findByText('Cambridge IELTS 19 Test 1');

    await user.selectOptions(screen.getByLabelText('Filter by source'), 'Cambridge');
    await user.selectOptions(screen.getByLabelText('Filter by volume'), '18');

    await waitFor(() => expect(screen.queryByText('Cambridge IELTS 19 Test 1')).toBeNull());
    expect(screen.getByText('Cambridge IELTS 18 Test 1')).toBeTruthy();

    // Switching source must not leave volume 18 applied — nothing would match.
    await user.selectOptions(screen.getByLabelText('Filter by source'), 'Road to IELTS');
    await waitFor(() => expect(screen.getByText('Road to IELTS Test 1')).toBeTruthy());
    expect(screen.getByLabelText('Filter by volume').value).toBe('all');
  });
});
