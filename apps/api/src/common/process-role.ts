/**
 * Which jobs this process runs besides answering requests.
 *
 *  - `all` (default): requests and background work in one process, as before.
 *  - `web`: requests only. Use it on the instances behind the load balancer.
 *  - `worker`: background work (auto-submit worker, overdue-attempt sweep, clean-ups). It still
 *    serves the health endpoints, so the platform can probe it; run one or two of these.
 *
 * Auto-submit jobs are scheduled by every instance whatever its role; only a `web` instance
 * declines to take jobs off the queue.
 */
export type ProcessRole = 'all' | 'web' | 'worker';

export function processRole(env: NodeJS.ProcessEnv = process.env): ProcessRole {
  const value = (env.PROCESS_ROLE ?? '').trim().toLowerCase();
  return value === 'web' || value === 'worker' ? value : 'all';
}

export function runsBackgroundWork(env: NodeJS.ProcessEnv = process.env): boolean {
  return processRole(env) !== 'web';
}
