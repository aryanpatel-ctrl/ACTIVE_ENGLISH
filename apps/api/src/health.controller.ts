import { Controller, Get, Headers, ServiceUnavailableException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AttemptStatus } from '@prisma/client';
import { timingSafeEqual } from 'crypto';
import { PrismaService } from './prisma/prisma.service';
import { RedisService } from './redis/redis.service';

const sameToken = (given: string | undefined, expected: string | undefined) => {
  if (!given || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** Is the process up? Does no I/O, so a slow database cannot get the container killed. */
  @Get('live')
  live() {
    return { ok: true, service: 'ielts-api', timestamp: new Date().toISOString() };
  }

  /** Can it serve traffic? 503 (not 500) when the database is down. */
  @Get('ready')
  async ready() {
    const out = await this.probe();
    if (!out.ok) throw new ServiceUnavailableException(out);
    return out;
  }

  /**
   * Kept for the deploy scripts and existing runbooks (they read `ok`). The exam counts are only
   * returned to a caller who sends the HEALTH_TOKEN in `x-health-token`.
   */
  @Get()
  async check(@Headers('x-health-token') token?: string) {
    const out = await this.probe();
    if (!out.ok) throw new ServiceUnavailableException(out);
    if (!sameToken(token, process.env.HEALTH_TOKEN)) return out;
    try {
      const [activeAttempts, pendingWritingReviews] = await Promise.all([
        this.prisma.testAttempt.count({ where: { status: AttemptStatus.in_progress } }),
        this.prisma.writingSubmission.count({ where: { status: 'pending' } }),
      ]);
      return { ...out, metrics: { activeAttempts, pendingWritingReviews } };
    } catch {
      return out;
    }
  }

  private async probe() {
    const started = Date.now();
    let database: 'up' | 'down' = 'down';
    let redis: 'up' | 'down' | 'disabled' = this.redis.enabled ? 'down' : 'disabled';

    let schema: 'up' | 'down' = 'down';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = 'up';
      // A reachable database whose migrations did not run is not ready to serve students.
      await this.prisma.$queryRaw`SELECT 1 FROM test_attempts LIMIT 1`;
      schema = 'up';
    } catch {
      /* database or schema stays 'down' */
    }

    if (this.redis.enabled) {
      try {
        const pong = await this.redis.getClient()?.ping();
        redis = pong === 'PONG' ? 'up' : 'down';
      } catch {
        redis = 'down';
      }
    }

    return {
      ok: database === 'up' && schema === 'up',
      service: 'ielts-api',
      // The build serving this request (the image tag), so a deploy can confirm the new one is live.
      version: process.env.APP_VERSION || 'dev',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - started,
      checks: { database, schema, redis },
    };
  }
}
