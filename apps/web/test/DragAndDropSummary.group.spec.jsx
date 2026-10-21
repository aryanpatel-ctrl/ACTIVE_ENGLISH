import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const bind = vi.hoisted(() => vi.fn(() => ({ applySaved: () => undefined })));
vi.mock('@/lib/archive-dnd', () => ({ bindArchiveDnd: bind }));

import DragAndDropSummary from '@/components/exam/questions/DragAndDropSummary';

/** docs/IMPROVEMENT_PLAN.md item 2.16: each block binds only to its own group. */
beforeEach(() => {
  vi.useFakeTimers();
  bind.mockClear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const props = {
  options: [{ id: 'A', text: 'one' }, { id: 'B', text: 'two' }],
  templates: ['<p>The {{q1}} and {{q2}}.</p>'],
  answers: {},
  onAnswerChange: () => undefined,
};

describe('DragAndDropSummary', () => {
  it('binds with its own group id', async () => {
    render(<DragAndDropSummary {...props} groupId="summary-one" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });

    expect(bind).toHaveBeenCalledTimes(1);
    expect(bind.mock.calls[0][1]).toMatchObject({ group: 'summary-one' });
  });

  it('two blocks on one page bind with different groups', async () => {
    render(
      <>
        <DragAndDropSummary {...props} />
        <DragAndDropSummary {...props} />
      </>,
    );
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });

    const groups = bind.mock.calls.map((c) => c[1].group);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toBeTruthy();
    expect(groups[0]).not.toBe(groups[1]);
  });
});
