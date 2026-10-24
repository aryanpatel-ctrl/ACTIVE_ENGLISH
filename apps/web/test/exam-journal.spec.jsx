import { beforeEach, describe, expect, it } from 'vitest';
import { openJournal } from '@/lib/exam-journal';

/**
 * docs/IMPROVEMENT_PLAN.md 2.3. The browser's own copy of an attempt: every answer is written here
 * before it is sent, so a dropped connection (or a slow one) loses nothing.
 */
const A = (id) => ({ primitive: 'radio_select', selected_option_id: id });
const KEY = 'ielts_exam_journal:att-1';

beforeEach(() => localStorage.clear());

describe('answers', () => {
  it('keeps an answer in local storage the moment it is recorded', () => {
    const j = openJournal('att-1');
    j.recordAnswer('q1', A('B'), 1000);
    expect(JSON.parse(localStorage.getItem(KEY)).answers.q1.value).toEqual(A('B'));
    expect(j.unsentAnswers()).toMatchObject([{ questionId: 'q1', studentAnswer: A('B'), capturedAt: 1000 }]);
  });

  it('a later answer for the same question replaces the earlier one', () => {
    const j = openJournal('att-1');
    j.recordAnswer('q1', A('A'), 1000);
    j.recordAnswer('q1', A('C'), 2000);
    expect(j.unsentAnswers()).toMatchObject([{ questionId: 'q1', studentAnswer: A('C'), capturedAt: 2000 }]);
  });

  it('marking sent clears only what was sent, and never an answer changed since', () => {
    const j = openJournal('att-1');
    j.recordAnswer('q1', A('A'), 1000);
    j.recordAnswer('q2', A('B'), 1100);
    const sending = j.unsentAnswers();
    j.recordAnswer('q1', A('C'), 1200); // changed while the request was in flight
    j.markAnswersSent(sending);
    expect(j.unsentAnswers()).toMatchObject([{ questionId: 'q1', studentAnswer: A('C'), capturedAt: 1200 }]);
    expect(j.hasUnsent()).toBe(true);
    j.markAnswersSent(j.unsentAnswers());
    expect(j.hasUnsent()).toBe(false);
  });

  it('still lists everything captured, sent or not, for a late sync', () => {
    const j = openJournal('att-1');
    j.recordAnswer('q1', A('A'), 1000);
    j.markAnswersSent(j.unsentAnswers());
    j.recordAnswer('q2', A('B'), 1100);
    expect(j.allAnswers().map((a) => a.questionId).sort()).toEqual(['q1', 'q2']);
  });
});

describe('essays', () => {
  it('keeps the essay text per task and tracks what is unsent', () => {
    const j = openJournal('att-1');
    j.recordEssay('task1', 'first words', 2, 1000);
    j.recordEssay('task2', 'second essay', 2, 1100);
    expect(j.unsentEssays().map((e) => e.taskType).sort()).toEqual(['task1', 'task2']);
    j.markEssaysSent(j.unsentEssays());
    expect(j.hasUnsent()).toBe(false);
    expect(j.allEssays().task1.essayText).toBe('first words');
  });

  it('typing again while a save is in flight keeps the newer text unsent', () => {
    const j = openJournal('att-1');
    j.recordEssay('task1', 'draft', 1, 1000);
    const sending = j.unsentEssays();
    j.recordEssay('task1', 'draft with more', 3, 1100);
    j.markEssaysSent(sending);
    expect(j.unsentEssays()[0].essayText).toBe('draft with more');
  });
});

describe('submit and persistence', () => {
  it('remembers that a submit was asked for', () => {
    const j = openJournal('att-1');
    expect(j.submitRequested()).toBe(false);
    j.requestSubmit(5000);
    expect(j.submitRequested()).toBe(true);
  });

  it('a new journal for the same attempt sees what the old one stored', () => {
    const first = openJournal('att-1');
    first.recordAnswer('q1', A('B'), 1000);
    first.recordEssay('task1', 'text', 1, 1100);
    const second = openJournal('att-1');
    expect(second.unsentAnswers()).toHaveLength(1);
    expect(second.unsentEssays()).toHaveLength(1);
  });

  it('journals of different attempts do not mix, and clear removes only its own', () => {
    openJournal('att-1').recordAnswer('q1', A('B'), 1000);
    const other = openJournal('att-2');
    other.recordAnswer('q9', A('A'), 1000);
    other.clear();
    expect(localStorage.getItem('ielts_exam_journal:att-2')).toBeNull();
    expect(openJournal('att-1').unsentAnswers()).toHaveLength(1);
  });

  it('works from memory when local storage is unavailable or full', () => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('QuotaExceededError'); };
    try {
      const j = openJournal('att-3');
      expect(() => j.recordAnswer('q1', A('B'), 1000)).not.toThrow();
      expect(j.unsentAnswers()).toHaveLength(1);
    } finally {
      Storage.prototype.setItem = real;
    }
  });

  it('ignores a damaged entry instead of failing', () => {
    localStorage.setItem(KEY, '{not json');
    const j = openJournal('att-1');
    expect(j.unsentAnswers()).toEqual([]);
    j.recordAnswer('q1', A('B'), 1000);
    expect(j.unsentAnswers()).toHaveLength(1);
  });
});

describe('housekeeping', () => {
  it('removes copies nobody has touched for a day, and keeps recent ones', async () => {
    const { pruneJournals } = await import('@/lib/exam-journal');
    const old = openJournal('old-attempt');
    old.recordAnswer('q1', A('B'), 1000);
    const stored = JSON.parse(localStorage.getItem('ielts_exam_journal:old-attempt'));
    stored.touchedAt = Date.now() - 25 * 3_600_000;
    localStorage.setItem('ielts_exam_journal:old-attempt', JSON.stringify(stored));
    openJournal('fresh-attempt').recordAnswer('q1', A('B'), 2000);
    localStorage.setItem('unrelated', 'keep me');

    pruneJournals();

    expect(localStorage.getItem('ielts_exam_journal:old-attempt')).toBeNull();
    expect(localStorage.getItem('ielts_exam_journal:fresh-attempt')).not.toBeNull();
    expect(localStorage.getItem('unrelated')).toBe('keep me');
  });

  it('removes a damaged copy', async () => {
    const { pruneJournals } = await import('@/lib/exam-journal');
    localStorage.setItem('ielts_exam_journal:broken', '{nope');
    pruneJournals();
    expect(localStorage.getItem('ielts_exam_journal:broken')).toBeNull();
  });
});
