import { useEffect, useRef } from 'react';

/**
 * Runs `fn` every `ms` while the tab is visible. A hidden tab does nothing (no requests, no state
 * updates), and when it comes back `fn` runs once straight away and the rhythm resumes. Always calls
 * the latest `fn`. Not for the exam heartbeat, which must keep going.
 */
export function useVisibleInterval(fn, ms) {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });

  useEffect(() => {
    let timer = null;
    const start = () => {
      if (timer == null) timer = setInterval(() => latest.current(), ms);
    };
    const stop = () => {
      if (timer != null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onVisibility = () => {
      if (document.hidden) {
        stop();
      } else {
        latest.current();
        start();
      }
    };

    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [ms]);
}
