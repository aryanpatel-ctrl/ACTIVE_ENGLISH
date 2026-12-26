import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useVisibleInterval } from '@/hooks/useVisibleInterval';

/** docs/IMPROVEMENT_PLAN.md 5.17: background tabs stop polling, and catch up when they come back. */
function Probe({ fn, ms = 1000 }) {
  useVisibleInterval(fn, ms);
  return null;
}
const setHidden = (hidden) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => { vi.useFakeTimers(); setHidden(false); });
afterEach(() => { cleanup(); vi.useRealTimers(); setHidden(false); });

describe('useVisibleInterval', () => {
  it('runs on the interval while the tab is visible', () => {
    const fn = vi.fn();
    render(<Probe fn={fn} />);
    act(() => { vi.advanceTimersByTime(3500); });
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('does not run while the tab is hidden', () => {
    const fn = vi.fn();
    render(<Probe fn={fn} />);
    act(() => setHidden(true));
    fn.mockClear();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(fn).not.toHaveBeenCalled();
  });

  it('runs once straight away when the tab becomes visible again, then keeps its rhythm', () => {
    const fn = vi.fn();
    render(<Probe fn={fn} />);
    act(() => setHidden(true));
    act(() => { vi.advanceTimersByTime(60_000); });
    fn.mockClear();
    act(() => setHidden(false));
    expect(fn).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(2100); });
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('always calls the latest function and stops on unmount', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { rerender, unmount } = render(<Probe fn={first} />);
    rerender(<Probe fn={second} />);
    act(() => { vi.advanceTimersByTime(1100); });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    unmount();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(second).toHaveBeenCalledTimes(1);
  });
});
