import { describe, expect, it } from 'vitest';
import { processRole, runsBackgroundWork } from '../src/common/process-role';
import { AttemptSweeperService } from '../src/attempts/attempt-sweeper.service';

/** docs/IMPROVEMENT_PLAN.md 5.6: background work can be moved to its own process. */
describe('PROCESS_ROLE', () => {
  it('defaults to doing everything, and understands web and worker', () => {
    expect(processRole({})).toBe('all');
    expect(processRole({ PROCESS_ROLE: ' Web ' })).toBe('web');
    expect(processRole({ PROCESS_ROLE: 'worker' })).toBe('worker');
    expect(processRole({ PROCESS_ROLE: 'nonsense' })).toBe('all');
    expect(runsBackgroundWork({ PROCESS_ROLE: 'web' })).toBe(false);
    expect(runsBackgroundWork({ PROCESS_ROLE: 'worker' })).toBe(true);
    expect(runsBackgroundWork({})).toBe(true);
  });

  it('a web instance does not start the overdue-attempt sweep', () => {
    const sweeps: number[] = [];
    const service = new AttemptSweeperService({ sweepExpiredAttempts: async () => { sweeps.push(1); return 0; } } as never);
    const before = process.env.PROCESS_ROLE;
    process.env.PROCESS_ROLE = 'web';
    try {
      service.onApplicationBootstrap();
    } finally {
      if (before === undefined) delete process.env.PROCESS_ROLE; else process.env.PROCESS_ROLE = before;
    }
    expect(sweeps).toHaveLength(0);
    service.onModuleDestroy();
  });
});
