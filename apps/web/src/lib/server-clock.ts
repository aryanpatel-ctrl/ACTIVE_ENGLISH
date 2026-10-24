/**
 * "What time is it on the server?", answered without trusting the device's calendar clock.
 *
 * Each time the server tells us its time we remember it together with the browser's monotonic timer
 * (performance.now), which keeps counting at the real rate when the connection is gone and does not
 * move if someone changes the system clock. Offline, the countdown and the time stamped on each
 * answer both come from here, so setting the device clock back buys no extra time.
 * Before the first server contact it falls back to the device clock.
 */
export interface ServerClock {
  note(serverMs: number): void;
  now(): number;
  hasAnchor(): boolean;
  reset(): void;
}

export function createServerClock(): ServerClock {
  let anchor: { serverMs: number; perfMs: number } | null = null;

  const monotonic = (): number =>
    typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();

  const clock: ServerClock = {
    note(serverMs: number) {
      if (!Number.isFinite(serverMs)) return;
      anchor = { serverMs, perfMs: monotonic() };
    },
    now(): number {
      return anchor ? anchor.serverMs + (monotonic() - anchor.perfMs) : Date.now();
    },
    hasAnchor(): boolean {
      return anchor !== null;
    },
    /** Forget the last server time (a new page load starts from the device clock again). */
    reset(): void {
      anchor = null;
    },
  };
  // Handed to the exam screens as a plain function.
  clock.now = clock.now.bind(clock);
  return clock;
}

/** The one clock the exam page and the integrity log share. */
export const serverClock = createServerClock();
