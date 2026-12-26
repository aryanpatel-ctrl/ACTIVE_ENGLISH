import { act, cleanup, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useLatestRequest } from '@/hooks/useLatestRequest';

/**
 * docs/IMPROVEMENT_PLAN.md 5.20. Typing in an admin search box starts a request per pause, and a slow
 * early answer used to arrive after a fast later one and replace it with results for old text.
 */
afterEach(cleanup);

function Probe({ onReady }) {
  const [shown, setShown] = useState('nothing');
  const begin = useLatestRequest();
  onReady({
    // `answers` is a promise we control; the result is shown only if no newer request has begun.
    run: async (label, answer) => {
      const request = begin();
      const value = await answer;
      if (request.isCurrent()) setShown(`${label}:${value}`);
    },
    shown,
  });
  return <p>{shown}</p>;
}

const deferred = () => {
  let resolve;
  const promise = new Promise((r) => { resolve = r; });
  return { promise, resolve };
};

describe('useLatestRequest', () => {
  it('ignores a slow earlier answer that arrives after a newer one', async () => {
    let api;
    const { container } = render(<Probe onReady={(a) => { api = a; }} />);
    const slow = deferred();
    const fast = deferred();

    let first, second;
    act(() => { first = api.run('a', slow.promise); });
    act(() => { second = api.run('ab', fast.promise); });
    await act(async () => { fast.resolve('B'); await second; });
    expect(container.textContent).toBe('ab:B');
    await act(async () => { slow.resolve('A'); await first; });
    expect(container.textContent).toBe('ab:B'); // the old answer did not overwrite it
  });

  it('still shows the answer when nothing newer was started', async () => {
    let api;
    const { container } = render(<Probe onReady={(a) => { api = a; }} />);
    await act(async () => { await api.run('only', Promise.resolve('X')); });
    expect(container.textContent).toBe('only:X');
  });
});
