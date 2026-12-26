import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../src/common/ttl-cache';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('TtlCache', () => {
  it('loads once while the entry is fresh, and again after it expires', async () => {
    const cache = new TtlCache<number>(1000);
    const load = vi.fn(async () => 7);
    await cache.get('a', load); await cache.get('a', load);
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1001);
    await cache.get('a', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('shares one load between simultaneous callers', async () => {
    const cache = new TtlCache<number>(1000);
    let resolve!: (v: number) => void;
    const load = vi.fn(() => new Promise<number>((r) => { resolve = r; }));
    const all = Promise.all([cache.get('a', load), cache.get('a', load), cache.get('a', load)]);
    resolve(5);
    expect(await all).toEqual([5, 5, 5]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('does not keep a failed load', async () => {
    const cache = new TtlCache<number>(1000);
    await expect(cache.get('a', async () => { throw new Error('db'); })).rejects.toThrow('db');
    await expect(cache.get('a', async () => 3)).resolves.toBe(3);
  });

  it('drops the oldest entry past the limit', async () => {
    const cache = new TtlCache<number>(1000, 2);
    const load = vi.fn(async () => 1);
    await cache.get('a', load); await cache.get('b', load); await cache.get('c', load);
    await cache.get('a', load);
    expect(load).toHaveBeenCalledTimes(4); // a was evicted by c
  });

  it('with a ttl of 0 never caches', async () => {
    const cache = new TtlCache<number>(0);
    const load = vi.fn(async () => 1);
    await cache.get('a', load); await cache.get('a', load);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
