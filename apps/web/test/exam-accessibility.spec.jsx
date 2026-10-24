import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TimerAnnouncer from '@/components/exam/shell/TimerAnnouncer';
import OptionsOverlay from '@/components/exam/shell/OptionsOverlay';
import ExamFooter from '@/components/exam/shell/ExamFooter';

/** docs/IMPROVEMENT_PLAN.md 6.7: the exam must work with a keyboard and a screen reader. */
afterEach(cleanup);

describe('timer announcements', () => {
  const said = (secondsLeft) => {
    const { container, unmount } = render(<TimerAnnouncer secondsLeft={secondsLeft} />);
    const text = container.querySelector('[role="status"]').textContent;
    unmount();
    return text;
  };

  it('says nothing on an ordinary tick and speaks at 10, 5 and 1 minute', () => {
    expect(said(3000)).toBe('');
    expect(said(601)).toBe('');
    expect(said(600)).toBe('10 minutes remaining');
    expect(said(420)).toBe('10 minutes remaining');
    expect(said(300)).toBe('5 minutes remaining');
    expect(said(60)).toBe('1 minute remaining');
    expect(said(0)).toBe('');
  });
});

describe('options dialog', () => {
  it('is a labelled dialog, takes focus, and closes on Escape', () => {
    const onClose = vi.fn();
    render(<OptionsOverlay onClose={onClose} theme="default" setTheme={() => {}} textSize="regular" setTextSize={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Options' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close options' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('options dialog while the exam clock re-renders its parent', () => {
  it('keeps focus where the user put it, calls the latest onClose, and returns focus to the opener once', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const first = vi.fn();
    const second = vi.fn();
    const props = { theme: 'default', setTheme: () => {}, textSize: 'regular', setTextSize: () => {} };
    const { rerender, unmount } = render(<OptionsOverlay onClose={first} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /contrast/i }));

    // The user tabs to a choice; the parent re-renders with a new onClose, as it does every second.
    const choice = screen.getByRole('button', { name: /white on black/i });
    choice.focus();
    rerender(<OptionsOverlay onClose={second} {...props} />);
    rerender(<OptionsOverlay onClose={() => second()} {...props} />);
    expect(document.activeElement).toBe(choice);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);

    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe('options dialog keyboard behaviour', () => {
  const props = { onClose: () => {}, theme: 'default', setTheme: () => {}, textSize: 'regular', setTextSize: () => {} };

  it('keeps Tab inside the dialog, wrapping at both ends', () => {
    render(<OptionsOverlay {...props} />);
    const buttons = screen.getAllByRole('button');
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    last.focus();
    const forward = fireEvent.keyDown(last, { key: 'Tab' });
    expect(forward).toBe(false); // prevented: focus is moved by the dialog
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('puts focus on the way back when a sub-list opens, and on the first choice when returning', () => {
    render(<OptionsOverlay {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /contrast/i }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^options$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^options$/i }));
    expect(document.activeElement?.className).toContain('options-overlay-item');
  });
});

describe('question palette', () => {
  const parts = [
    { partNumber: 1, section: { id: 'p1' } },
    { partNumber: 2, section: { id: 'p2' } },
  ];
  const slots = [
    { partNumber: 1, questionId: 'q1', id: 's1', number: 1, payload: {} },
    { partNumber: 1, questionId: 'q2', id: 's2', number: 2, payload: {} },
    { partNumber: 2, questionId: 'q3', id: 's3', number: 3, payload: {} },
  ];

  it('numbers and parts can be reached and used from the keyboard, with spoken state', () => {
    const onGoToSlot = vi.fn();
    const onPartChange = vi.fn();
    render(
      <ExamFooter
        parts={parts}
        paletteSlots={slots}
        activePartIndex={0}
        answers={{ q1: 'x' }}
        slotAnswered={(answer) => Boolean(answer)}
        onPartChange={onPartChange}
        onGoToSlot={onGoToSlot}
        onSubmit={() => {}}
      />,
    );
    const q1 = screen.getByRole('button', { name: 'Question 1, answered' });
    expect(screen.getByRole('button', { name: 'Question 2, not answered' })).toBeTruthy();
    fireEvent.keyDown(q1, { key: 'Enter' });
    expect(onGoToSlot).toHaveBeenCalledWith(slots[0]);

    const partTwo = screen.getByRole('group', { name: 'Part 2' });
    expect(screen.getByRole('group', { name: 'Part 1' }).getAttribute('aria-current')).toBe('true');
    fireEvent.keyDown(partTwo.querySelector('[role="button"]'), { key: ' ' });
    expect(onPartChange).toHaveBeenCalledWith(1);
  });
});
