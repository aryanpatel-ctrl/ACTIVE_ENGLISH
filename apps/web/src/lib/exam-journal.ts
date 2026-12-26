/**
 * The browser's own copy of an attempt (docs/IMPROVEMENT_PLAN.md 2.3).
 *
 * Every answer and essay edit is written to local storage before it is sent, and marked sent only
 * once the server has confirmed it. So a dropped connection loses nothing: the student carries on,
 * and what is still unsent goes out when the connection returns. Works from memory if local storage
 * is unavailable or full, and never throws into the exam.
 */
export type JournalValue = unknown;
export interface UnsentAnswer {
  questionId: string;
  studentAnswer: JournalValue;
  capturedAt: number;
  v: number;
}
export interface UnsentEssay {
  taskType: string;
  essayText: string;
  wordCount: number;
  capturedAt: number;
  v: number;
}
interface AnswerEntry {
  value: JournalValue;
  at: number;
  v: number;
  sent: boolean;
}
interface EssayEntry {
  essayText: string;
  wordCount: number;
  at: number;
  v: number;
  sent: boolean;
}
interface StoredJournal {
  answers?: Record<string, AnswerEntry>;
  essays?: Record<string, EssayEntry>;
  submitRequestedAt?: number | null;
  touchedAt?: number;
}

const PREFIX = 'ielts_exam_journal:';
// The waiting integrity events live under their own key (see auth-client.js); pruned together.
const INTEGRITY_QUEUE_PREFIX = 'ielts_exam_integrity:';

function readStored(key: string): StoredJournal | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as StoredJournal) : null;
  } catch {
    return null;
  }
}

export function openJournal(attemptId: string) {
  const key = `${PREFIX}${attemptId}`;
  const stored = readStored(key);
  const state: {
    answers: Record<string, AnswerEntry>;
    essays: Record<string, EssayEntry>;
    submitRequestedAt: number | null;
  } = {
    answers: stored?.answers && typeof stored.answers === 'object' ? stored.answers : {},
    essays: stored?.essays && typeof stored.essays === 'object' ? stored.essays : {},
    submitRequestedAt: stored?.submitRequestedAt ?? null,
  };

  const persist = () => {
    try {
      localStorage.setItem(key, JSON.stringify({ ...state, touchedAt: Date.now() }));
    } catch {
      /* full, blocked or private mode: the in-memory copy still works while the page is open */
    }
  };

  let counter = 0;
  const stamp = (): number => {
    counter += 1;
    return counter;
  };
  // A version per entry lets "mark sent" skip anything edited while the request was in flight.
  for (const entry of [...Object.values(state.answers), ...Object.values(state.essays)]) {
    if (typeof entry.v === 'number') counter = Math.max(counter, entry.v);
  }

  return {
    recordAnswer(questionId: string, value: JournalValue, at: number = Date.now()) {
      state.answers[questionId] = { value, at, v: stamp(), sent: false };
      persist();
    },
    unsentAnswers(): UnsentAnswer[] {
      return Object.entries(state.answers)
        .filter(([, e]) => !e.sent)
        .map(([questionId, e]) => ({ questionId, studentAnswer: e.value, capturedAt: e.at, v: e.v }));
    },
    allAnswers() {
      return Object.entries(state.answers).map(([questionId, e]) => ({
        questionId,
        studentAnswer: e.value,
        capturedAt: e.at,
      }));
    },
    markAnswersSent(sent: Array<{ questionId: string; v: number }>) {
      for (const item of sent) {
        const entry = state.answers[item.questionId];
        if (entry && entry.v === item.v) entry.sent = true;
      }
      persist();
    },

    recordEssay(taskType: string, essayText: string, wordCount: number, at: number = Date.now()) {
      state.essays[taskType] = { essayText, wordCount, at, v: stamp(), sent: false };
      persist();
    },
    unsentEssays(): UnsentEssay[] {
      return Object.entries(state.essays)
        .filter(([, e]) => !e.sent)
        .map(([taskType, e]) => ({ taskType, essayText: e.essayText, wordCount: e.wordCount, capturedAt: e.at, v: e.v }));
    },
    allEssays() {
      return Object.fromEntries(
        Object.entries(state.essays).map(([taskType, e]) => [taskType, { essayText: e.essayText, wordCount: e.wordCount, capturedAt: e.at }]),
      );
    },
    markEssaysSent(sent: Array<{ taskType: string; v: number }>) {
      for (const item of sent) {
        const entry = state.essays[item.taskType];
        if (entry && entry.v === item.v) entry.sent = true;
      }
      persist();
    },

    hasUnsent(): boolean {
      return (
        Object.values(state.answers).some((e) => !e.sent) ||
        Object.values(state.essays).some((e) => !e.sent)
      );
    },

    requestSubmit(at: number = Date.now()) {
      state.submitRequestedAt = at;
      persist();
    },
    cancelSubmit() {
      state.submitRequestedAt = null;
      persist();
    },
    submitRequested(): boolean {
      return state.submitRequestedAt != null;
    },

    clear() {
      state.answers = {};
      state.essays = {};
      state.submitRequestedAt = null;
      try {
        localStorage.removeItem(key);
      } catch {
        /* nothing to remove */
      }
    },
  };
}

/**
 * Removes copies left behind by sittings that ended some other way (a tab killed offline, a crash):
 * anything not touched for `maxAgeMs` (a day by default), and anything unreadable.
 */
export function pruneJournals(maxAgeMs: number = 24 * 3_600_000): void {
  try {
    const stale: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !(key.startsWith(PREFIX) || key.startsWith(INTEGRITY_QUEUE_PREFIX))) continue;
      const stored = readStored(key);
      if (!stored || typeof stored.touchedAt !== 'number' || Date.now() - stored.touchedAt > maxAgeMs) {
        stale.push(key);
      }
    }
    for (const key of stale) localStorage.removeItem(key);
  } catch {
    /* storage unavailable: nothing to prune */
  }
}
