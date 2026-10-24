/**
 * The browser's own copy of an attempt (docs/IMPROVEMENT_PLAN.md 2.3).
 *
 * Every answer and essay edit is written to local storage before it is sent, and marked sent only
 * once the server has confirmed it. So a dropped connection loses nothing: the student carries on,
 * and what is still unsent goes out when the connection returns. Works from memory if local storage
 * is unavailable or full, and never throws into the exam.
 */
const PREFIX = 'ielts_exam_journal:';
// The waiting integrity events live under their own key (see auth-client.js); pruned together.
const INTEGRITY_QUEUE_PREFIX = 'ielts_exam_integrity:';

function readStored(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function openJournal(attemptId) {
  const key = `${PREFIX}${attemptId}`;
  const stored = readStored(key);
  const state = {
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
  const stamp = () => {
    counter += 1;
    return counter;
  };
  // A version per entry lets "mark sent" skip anything edited while the request was in flight.
  for (const entry of [...Object.values(state.answers), ...Object.values(state.essays)]) {
    if (typeof entry.v === 'number') counter = Math.max(counter, entry.v);
  }

  return {
    recordAnswer(questionId, value, at = Date.now()) {
      state.answers[questionId] = { value, at, v: stamp(), sent: false };
      persist();
    },
    unsentAnswers() {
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
    markAnswersSent(sent) {
      for (const item of sent) {
        const entry = state.answers[item.questionId];
        if (entry && entry.v === item.v) entry.sent = true;
      }
      persist();
    },

    recordEssay(taskType, essayText, wordCount, at = Date.now()) {
      state.essays[taskType] = { essayText, wordCount, at, v: stamp(), sent: false };
      persist();
    },
    unsentEssays() {
      return Object.entries(state.essays)
        .filter(([, e]) => !e.sent)
        .map(([taskType, e]) => ({ taskType, essayText: e.essayText, wordCount: e.wordCount, capturedAt: e.at, v: e.v }));
    },
    allEssays() {
      return Object.fromEntries(
        Object.entries(state.essays).map(([taskType, e]) => [taskType, { essayText: e.essayText, wordCount: e.wordCount, capturedAt: e.at }]),
      );
    },
    markEssaysSent(sent) {
      for (const item of sent) {
        const entry = state.essays[item.taskType];
        if (entry && entry.v === item.v) entry.sent = true;
      }
      persist();
    },

    hasUnsent() {
      return (
        Object.values(state.answers).some((e) => !e.sent) ||
        Object.values(state.essays).some((e) => !e.sent)
      );
    },

    requestSubmit(at = Date.now()) {
      state.submitRequestedAt = at;
      persist();
    },
    cancelSubmit() {
      state.submitRequestedAt = null;
      persist();
    },
    submitRequested() {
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
export function pruneJournals(maxAgeMs = 24 * 3_600_000) {
  try {
    const stale = [];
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
