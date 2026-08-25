'use client';

import { useEffect, useRef } from 'react';
import { logAttemptIntegrityEvent } from '@/lib/auth-client';

/**
 * Soft integrity logging for CBT sessions.
 * Records tab switches / blur — visible to admins via audit logs, not auto-penalized.
 */
export function useAttemptIntegrity(attemptId, enabled = true) {
  const leaveCountRef = useRef(0);
  const lastHiddenAtRef = useRef(null);

  useEffect(() => {
    if (!enabled || !attemptId) return undefined;

    const send = (eventType, metadata = {}) => {
      void logAttemptIntegrityEvent(attemptId, eventType, metadata).then(
        (result) => {
          if (typeof result?.leaveCount === 'number') {
            leaveCountRef.current = result.leaveCount;
          }
        },
        () => {
          /* ignore offline / rate-limit noise */
        },
      );
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        lastHiddenAtRef.current = Date.now();
        send('visibility_hidden');
      } else if (document.visibilityState === 'visible') {
        const awayMs = lastHiddenAtRef.current
          ? Date.now() - lastHiddenAtRef.current
          : null;
        send('visibility_visible', awayMs != null ? { awayMs } : {});
        lastHiddenAtRef.current = null;
      }
    };

    const onBlur = () => send('window_blur');
    const onFocus = () => send('window_focus');

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
    };
  }, [attemptId, enabled]);

  return leaveCountRef;
}
