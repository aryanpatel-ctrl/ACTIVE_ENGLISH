import { beforeEach, describe, expect, it, vi } from 'vitest';

const workerOptions: Array<Record<string, any>> = [];
vi.mock('bullmq', () => ({
  Queue: class { add = vi.fn(); getJob = vi.fn(); close = vi.fn(); },
  Worker: class { constructor(_n: string, _p: unknown, opts: Record<string, any>) { workerOptions.push(opts); } on = vi.fn(); close = vi.fn(); },
}));
const { AttemptJobsService } = await import('../src/attempts/attempt-jobs.service');

/** docs/IMPROVEMENT_PLAN.md 5.6: simultaneous deadlines were finalised one at a time. */
const make = (vals: Record<string, string> = {}) =>
  new AttemptJobsService({ getClient: () => ({}) } as never, { get: (k: string) => vals[k] } as never);

beforeEach(() => { workerOptions.length = 0; });

describe('auto-submit worker concurrency', () => {
  it('runs several at once by default', () => {
    make().onModuleInit();
    expect(workerOptions[0].concurrency).toBeGreaterThan(1);
    expect(workerOptions[0].concurrency).toBeLessThanOrEqual(16); // leave database connections for the exam traffic
  });
  it('can be set, and bad values fall back to the default', () => {
    make({ AUTO_SUBMIT_CONCURRENCY: '4' }).onModuleInit();
    expect(workerOptions[0].concurrency).toBe(4);
    make({ AUTO_SUBMIT_CONCURRENCY: 'lots' }).onModuleInit();
    expect(workerOptions[1].concurrency).toBeGreaterThan(1);
    make({ AUTO_SUBMIT_CONCURRENCY: '0' }).onModuleInit();
    expect(workerOptions[2].concurrency).toBeGreaterThan(1);
  });
});
