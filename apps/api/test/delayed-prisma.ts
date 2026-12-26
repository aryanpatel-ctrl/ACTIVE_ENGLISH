import type { PrismaClient } from '@prisma/client';

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type ReadDelay = {
  model: string;
  method: string;
  ms: number;
  /** Only delay calls whose arguments match. */
  when?: (args: any) => boolean;
};

/**
 * Wraps a PrismaClient so selected reads resolve late. That widens the window
 * between "read state" and "write state" inside a service method, so a race
 * reproduces on every run instead of once in a thousand — without touching
 * production code. Everything else passes straight through.
 */
export function withDelayedReads(prisma: PrismaClient, delays: ReadDelay[]) {
  const wrapModel = (name: string, model: any) =>
    new Proxy(model, {
      get(target, prop) {
        const value = Reflect.get(target, prop);
        if (typeof value !== 'function') return value;
        const rule = delays.find((d) => d.model === name && d.method === String(prop));
        if (!rule) return value.bind(target);
        return async (args: any) => {
          const result = await value.call(target, args);
          if (!rule.when || rule.when(args)) await sleep(rule.ms);
          return result;
        };
      },
    });

  return new Proxy(prisma as any, {
    get(target, prop) {
      const value = Reflect.get(target, prop);
      if (typeof prop === 'string' && delays.some((d) => d.model === prop)) {
        return wrapModel(prop, value);
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}
