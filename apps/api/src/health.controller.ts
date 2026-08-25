import { Controller, Get } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AttemptStatus } from '@prisma/client';
import { PrismaService } from './prisma/prisma.service';
import { RedisService } from './redis/redis.service';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @SkipThrottle()
  @Get()
  async check() {
    const started = Date.now();
    let database: 'up' | 'down' = 'down';
    let redis: 'up' | 'down' | 'disabled' = this.redis.enabled ? 'down' : 'disabled';

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = 'up';
    } catch {
      database = 'down';
    }

    if (this.redis.enabled) {
      try {
        const client = this.redis.getClient();
        const pong = await client?.ping();
        redis = pong === 'PONG' ? 'up' : 'down';
      } catch {
        redis = 'down';
      }
    }

    const [activeAttempts, pendingWriting] = await Promise.all([
      this.prisma.testAttempt.count({
        where: { status: AttemptStatus.in_progress },
      }),
      this.prisma.writingSubmission.count({
        where: { status: 'pending' },
      }),
    ]);

    const ok = database === 'up';
    return {
      ok,
      service: 'ielts-api',
      timestamp: new Date().toISOString(),
      latencyMs: Date.now() - started,
      checks: { database, redis },
      metrics: {
        activeAttempts,
        pendingWritingReviews: pendingWriting,
      },
    };
  }
}
