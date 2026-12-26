import { act, cleanup, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useDraftGuard } from '@/hooks/useDraftGuard';

/** docs/IMPROVEMENT_PLAN.md 6.6: a builder warns before unsaved work is lost and keeps a copy. */
beforeEach(() => {
  window.localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const hold = { api: null };
const capture = (value) => { hold.api = value; };
function Probe({ storageKey = 'reading:new', initial = 'start', enabled = true }) {
  const [text, setText] = useState(initial);
  const guard = useDraftGuard({ enabled, storageKey, value: { text } });
  capture({ guard, setText });
  return <p>{guard.dirty ? 'dirty' : 'clean'}</p>;
}

describe('useDraftGuard', () => {
  it('is clean until the editor changes, and clean again once saved', () => {
    render(<Probe />);
    expect(screen.getByText('clean')).toBeTruthy();
    act(() => hold.api.setText('edited'));
    expect(screen.getByText('dirty')).toBeTruthy();
    act(() => hold.api.guard.markSaved({ text: 'edited' }));
    expect(screen.getByText('clean')).toBeTruthy();
  });

  it('asks before the tab is closed only while there are unsaved changes', () => {
    render(<Probe />);
    const clean = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(clean);
    expect(clean.defaultPrevented).toBe(false);

    act(() => hold.api.setText('edited'));
    const dirty = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(dirty);
    expect(dirty.defaultPrevented).toBe(true);
  });

  it('keeps a copy on this computer and offers it back next time', () => {
    const first = render(<Probe />);
    act(() => hold.api.setText('half-written'));
    act(() => { vi.advanceTimersByTime(1100); });
    expect(window.localStorage.getItem('ielts_builder_draft:reading:new')).toContain('half-written');
    first.unmount();

    render(<Probe />);
    expect(hold.api.guard.draft?.value).toEqual({ text: 'half-written' });
    let restored;
    act(() => { restored = hold.api.guard.restoreDraft(); });
    expect(restored).toEqual({ text: 'half-written' });
    expect(hold.api.guard.draft).toBeNull();
  });

  it('removes the copy when the work is saved, and offers nothing that equals what was loaded', () => {
    render(<Probe />);
    act(() => hold.api.setText('x'));
    act(() => { vi.advanceTimersByTime(1100); });
    act(() => hold.api.guard.markSaved({ text: 'x' }));
    expect(window.localStorage.getItem('ielts_builder_draft:reading:new')).toBeNull();
    cleanup();
    window.localStorage.setItem('ielts_builder_draft:reading:new', JSON.stringify({ savedAt: 1, value: { text: 'start' } }));
    render(<Probe />);
    expect(hold.api.guard.draft).toBeNull();
  });

  it('leaving asks for confirmation when dirty, and a refusal keeps the editor open', () => {
    render(<Probe />);
    expect(hold.api.guard.confirmLeave()).toBe(true);
    act(() => hold.api.setText('edited'));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    expect(hold.api.guard.confirmLeave()).toBe(false);
    expect(hold.api.guard.confirmLeave()).toBe(true);
    confirm.mockRestore();
  });

  it('does nothing while the editor is closed', () => {
    render(<Probe enabled={false} />);
    act(() => hold.api.setText('changed while closed'));
    expect(screen.getByText('clean')).toBeTruthy();
  });
});
