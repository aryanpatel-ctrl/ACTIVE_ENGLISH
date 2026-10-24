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
