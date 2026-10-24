import { ServiceUnavailableException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from '../src/health.controller';

/**
 * /health used to run two table counts on every probe, hand the numbers to anyone, and answer 500
 * when the database was down (the count queries threw). Now: live is free, ready checks the
 * database and answers 503, and the exam counts are only returned to a caller holding the token.
 */
const make = (opts: { dbUp?: boolean; redis?: 'off' | 'up' | 'down' } = {}) => {
  const { dbUp = true, redis = 'off' } = opts;
  const count = vi.fn().mockResolvedValue(3);
  const prisma = {
    $queryRaw: vi.fn().mockImplementation(() => (dbUp ? Promise.resolve([1]) : Promise.reject(new Error('db down')))),
    testAttempt: { count },
    writingSubmission: { count },
  };
  const client = { ping: vi.fn().mockImplementation(() => (redis === 'up' ? Promise.resolve('PONG') : Promise.reject(new Error('x')))) };
  const redisService = { enabled: redis !== 'off', getClient: () => client };
  return { ctl: new HealthController(prisma as never, redisService as never), prisma, count };
};

afterEach(() => vi.unstubAllEnvs());

describe('health', () => {
  it('live answers without touching the database', async () => {
    const { ctl, prisma } = make({ dbUp: false });
    expect(ctl.live()).toMatchObject({ ok: true });
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('ready is ok when the database is up and carries no exam counts', async () => {
    const { ctl, count } = make();
    const out = await ctl.ready();
    expect(out).toMatchObject({ ok: true, checks: { database: 'up', schema: 'up' } });
    expect(out).not.toHaveProperty('metrics');
    expect(count).not.toHaveBeenCalled();
  });

  it('ready answers 503, not 500, when the database is down', async () => {
    const { ctl } = make({ dbUp: false });
    await expect(ctl.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('says which build is running, so a deploy can check the new one is serving', async () => {
    vi.stubEnv('APP_VERSION', 'abc123');
    expect(await make().ctl.ready()).toMatchObject({ version: 'abc123' });
    vi.stubEnv('APP_VERSION', '');
    expect(await make().ctl.ready()).toMatchObject({ version: 'dev' });
  });

  it('ready answers 503 when the database is reachable but the schema is not there', async () => {
    const { ctl, prisma } = make();
    prisma.$queryRaw.mockImplementation((strings: TemplateStringsArray) =>
      String(strings[0]).includes('test_attempts') ? Promise.reject(new Error('relation does not exist')) : Promise.resolve([1]));
    await expect(ctl.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('/health does not return the exam counts to an anonymous caller', async () => {
    vi.stubEnv('HEALTH_TOKEN', 'secret-token');
    const { ctl, count } = make();
    const out = await ctl.check(undefined);
    expect(out).toMatchObject({ ok: true });
    expect(out).not.toHaveProperty('metrics');
    expect(count).not.toHaveBeenCalled();
  });

  it('/health returns the counts to a caller holding the token', async () => {
    vi.stubEnv('HEALTH_TOKEN', 'secret-token');
    const { ctl } = make();
    expect(await ctl.check('secret-token')).toMatchObject({ metrics: { activeAttempts: 3, pendingWritingReviews: 3 } });
    expect(await ctl.check('wrong')).not.toHaveProperty('metrics');
  });

  it('with no token configured nobody gets the counts', async () => {
    const { ctl } = make();
    expect(await ctl.check('anything')).not.toHaveProperty('metrics');
  });

  it('/health with the database down answers 503 with ok:false', async () => {
    const { ctl } = make({ dbUp: false });
    await expect(ctl.check(undefined)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('a failing count never turns a healthy answer into an error', async () => {
    vi.stubEnv('HEALTH_TOKEN', 't');
    const { ctl, count } = make();
    count.mockRejectedValue(new Error('slow'));
    expect(await ctl.check('t')).toMatchObject({ ok: true });
  });
});
