import { describe, expect, it } from 'vitest';
import { withPoolSettings } from '../src/prisma/pool';

/** docs/IMPROVEMENT_PLAN.md 5.10: the connection pool is sized on purpose, per environment. */
const base = 'postgresql://u:p@host:5432/db?schema=public&sslmode=require';

describe('withPoolSettings', () => {
  it('leaves the URL alone when nothing is configured', () => {
    expect(withPoolSettings(base, {})).toBe(base);
  });
  it('adds the pool size and timeout from the environment', () => {
    const url = new URL(withPoolSettings(base, { DB_POOL_SIZE: '20', DB_POOL_TIMEOUT_SECONDS: '15' })!);
    expect(url.searchParams.get('connection_limit')).toBe('20');
    expect(url.searchParams.get('pool_timeout')).toBe('15');
    expect(url.searchParams.get('schema')).toBe('public');
    expect(url.searchParams.get('sslmode')).toBe('require');
  });
  it('never overrides a setting the URL already carries', () => {
    const url = new URL(withPoolSettings(`${base}&connection_limit=5`, { DB_POOL_SIZE: '20' })!);
    expect(url.searchParams.get('connection_limit')).toBe('5');
  });
  it('ignores values that are not a sensible number', () => {
    expect(withPoolSettings(base, { DB_POOL_SIZE: 'many' })).toBe(base);
    expect(withPoolSettings(base, { DB_POOL_SIZE: '0' })).toBe(base);
    expect(withPoolSettings(base, { DB_POOL_SIZE: '9999' })).toBe(base);
  });
  it('passes a missing or unreadable URL through', () => {
    expect(withPoolSettings(undefined, { DB_POOL_SIZE: '20' })).toBeUndefined();
    expect(withPoolSettings('not a url', { DB_POOL_SIZE: '20' })).toBe('not a url');
  });
});
