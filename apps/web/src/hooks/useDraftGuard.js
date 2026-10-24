'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const PREFIX = 'ielts_builder_draft:';
const SAVE_DELAY_MS = 1000;

function serialize(value) {
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
}

function readDraft(key) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && 'value' in parsed ? parsed : null;
  } catch {
    return null;
  }
}

function removeDraft(key) {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // storage unavailable: nothing to clear
  }
}

/**
 * Protects unsaved work in a content builder (docs/IMPROVEMENT_PLAN.md 6.6).
 *
 *  - `dirty` is true while the editor differs from what was loaded or last saved;
 *  - closing or reloading the tab asks first while dirty;
 *  - the work in progress is copied to this browser a second after each change, so an accidental
 *    close does not lose it; the next time that item is opened, `draft` holds the copy and
 *    `restoreDraft()` hands it back;
 *  - `markSaved()` records the current state as saved and removes the copy.
 *
 * `enabled` is true while the editor is open. `storageKey` names the item ("reading:<id>", or
 * "reading:new"). `value` is everything the editor holds (it is compared as JSON).
 */
export function useDraftGuard({ enabled, storageKey, value }) {
  const current = serialize(value);
  const [tracked, setTracked] = useState({ key: null, baseline: '', draft: null });

  // Starting an editor session (or switching to another item) takes the baseline from the value
  // present at that moment, which is the freshly loaded or freshly created content.
  if (enabled && tracked.key !== storageKey) {
    const stored = readDraft(storageKey);
    setTracked({
      key: storageKey,
      baseline: current,
      draft: stored && serialize(stored.value) !== current ? stored : null,
    });
  } else if (!enabled && tracked.key !== null) {
    setTracked({ key: null, baseline: '', draft: null });
  }

  const dirty = enabled && tracked.key === storageKey && current !== tracked.baseline;
  const latest = useRef({ current, storageKey, value });
  useEffect(() => {
    latest.current = { current, storageKey, value };
  });

  useEffect(() => {
    if (!dirty) return undefined;
    const timer = setTimeout(() => {
      try {
        window.localStorage.setItem(
          PREFIX + latest.current.storageKey,
          JSON.stringify({ savedAt: Date.now(), value: latest.current.value }),
        );
      } catch {
        // storage full or blocked: the warning before leaving still protects the work
      }
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [current, dirty]);

  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  /** `savedValue` is what was just sent to the server, in the same shape as `value`. */
  const markSaved = useCallback((savedValue, alsoClear) => {
    const baseline = savedValue === undefined ? latest.current.current : serialize(savedValue);
    setTracked((prev) => ({ ...prev, baseline, draft: null }));
    removeDraft(latest.current.storageKey);
    if (alsoClear) removeDraft(alsoClear);
  }, []);

  const discardDraft = useCallback(() => {
    removeDraft(latest.current.storageKey);
    setTracked((prev) => ({ ...prev, draft: null }));
  }, []);

  /** Returns the saved copy (or null) and drops the banner; the caller applies it to the editor. */
  const restoreDraft = useCallback(() => {
    const stored = tracked.draft;
    setTracked((prev) => ({ ...prev, draft: null }));
    return stored ? stored.value : null;
  }, [tracked.draft]);

  /** True when it is fine to leave the editor: nothing unsaved, or the user agreed to lose it. */
  const confirmLeave = useCallback(() => {
    if (!dirty) return true;
    const leave = window.confirm('You have unsaved changes. Leave without saving?');
    if (leave) removeDraft(latest.current.storageKey);
    return leave;
  }, [dirty]);

  return {
    dirty,
    draft: tracked.draft,
    restoreDraft,
    discardDraft,
    markSaved,
    confirmLeave,
  };
}
