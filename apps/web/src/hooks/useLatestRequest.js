import { useCallback, useRef } from 'react';

/**
 * For a list that is reloaded as the user types or pages: `begin()` starts a request and returns a
 * handle whose `isCurrent()` is true only until the next `begin()`. Check it before applying a
 * response, so a slow answer for old input cannot overwrite the answer for the new input.
 */
export function useLatestRequest() {
  const counter = useRef(0);
  return useCallback(() => {
    counter.current += 1;
    const mine = counter.current;
    return { isCurrent: () => counter.current === mine };
  }, []);
}
