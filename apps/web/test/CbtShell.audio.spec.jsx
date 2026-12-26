import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ListeningCbtLayout from '@/components/listening/shell/ListeningCbtLayout';

/**
 * docs/IMPROVEMENT_PLAN.md item 2.13. The listening audio starts by itself from a
 * hidden element. If the browser blocks that, or the file will not load, the
 * student used to get silence with no explanation and no way to fix it.
 */

const sections = [
  { id: 's1', orderIndex: 1, title: 'Part 1', passageText: '<p>Body.</p>', audioUrl: 'https://cdn.test/p1.mp3' },
  { id: 's2', orderIndex: 2, title: 'Part 2', passageText: '<p>Body two.</p>', audioUrl: 'https://cdn.test/p2.mp3' },
];
const q = (id, sectionId, order) => ({
  orderIndex: order,
  sectionId,
  questionId: id,
  question: {
    id,
    payload: {
      primitive: 'radio_select',
      prompt: `Question ${order}`,
      options: [{ id: 'A', label: 'A' }, { id: 'B', label: 'B' }],
      correct_answer: 'A',
    },
  },
});
const questions = [q('q1', 's1', 1), q('q2', 's2', 2)];

const playing = (container) => container.querySelector('audio[autoplay]');
const mount = async (props = {}) => {
  let view;
  await act(async () => {
    view = render(<ListeningCbtLayout sections={sections} questions={questions} durationMinutes={30} {...props} />);
  });
  return view;
};

let play;
beforeEach(() => {
  play = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(window.HTMLMediaElement.prototype, 'play', { configurable: true, writable: true, value: play });
  Object.defineProperty(window.HTMLMediaElement.prototype, 'load', { configurable: true, writable: true, value: vi.fn() });
});
afterEach(() => {
  cleanup();
});

describe('listening audio problems', () => {
  it('shows nothing when the audio starts normally', async () => {
    const { container } = await mount();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(playing(container)).not.toBeNull();
  });

  it('tells the student when the browser blocked autoplay, and offers a Play button', async () => {
    play.mockRejectedValue(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));

    await mount();

    expect(screen.getByRole('alert').textContent).toMatch(/has not started/i);
    expect(screen.getByRole('button', { name: /play audio/i })).toBeTruthy();
  });

  it('the Play button starts the audio and the notice goes away', async () => {
    play.mockRejectedValueOnce(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));
    await mount();
    play.mockResolvedValue(undefined);

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /play audio/i })); });

    expect(play).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('tells the student when the file fails to load, and Try again reloads it', async () => {
    const load = window.HTMLMediaElement.prototype.load;
    const { container } = await mount();

    await act(async () => { fireEvent.error(playing(container)); });

    expect(screen.getByRole('alert').textContent).toMatch(/could not be loaded/i);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /try again/i })); });
    expect(load).toHaveBeenCalled();
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('clears the notice once the audio is playing', async () => {
    const { container } = await mount();
    await act(async () => { fireEvent.error(playing(container)); });
    expect(screen.getByRole('alert')).toBeTruthy();

    await act(async () => { fireEvent.playing(playing(container)); });

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('is not shown on a read-only (review) screen', async () => {
    play.mockRejectedValue(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }));

    await mount({ readOnly: true });

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps going if the browser has no play() at all', async () => {
    Object.defineProperty(window.HTMLMediaElement.prototype, 'play', { configurable: true, writable: true, value: undefined });

    const { container } = await mount();

    expect(screen.queryByRole('alert')).toBeNull();
    expect(playing(container)).not.toBeNull();
  });

  it('starts loading the next part in advance', async () => {
    const { container } = await mount();
    const preloaders = [...container.querySelectorAll('audio[preload]')];
    const byUrl = Object.fromEntries(preloaders.map((a) => [a.getAttribute('src'), a.getAttribute('preload')]));

    expect(byUrl['https://cdn.test/p2.mp3']).toBe('auto');
    expect(byUrl['https://cdn.test/p1.mp3']).toBe('metadata');
  });
});
