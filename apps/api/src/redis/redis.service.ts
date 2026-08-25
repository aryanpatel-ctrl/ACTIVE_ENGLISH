import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis | null;
  readonly enabled: boolean;

  constructor(private readonly config: ConfigService) {
    const url = this.config.get<string>('REDIS_URL') || 'redis://localhost:6379';
    let client: Redis | null = null;
    try {
      client = new Redis(url, {
        maxRetriesPerRequest: null,
        enableReadyCheck: true,
      });
      client.on('error', (error) => {
        this.logger.warn(`Redis error: ${error.message}`);
      });
    } catch (error) {
      this.logger.warn(
        `Redis unavailable: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    this.client = client;
    this.enabled = Boolean(client);
  }

  getClient(): Redis | null {
    return this.client;
  }

  attemptKey(attemptId: string) {
    return `attempt:${attemptId}`;
  }

  async setAttemptDeadline(attemptId: string, deadline: Date) {
    if (!this.client) return;
    const ttlMs = Math.max(1000, deadline.getTime() - Date.now() + 60_000);
    const ttlSec = Math.ceil(ttlMs / 1000);
    await this.client.set(
      this.attemptKey(attemptId),
      deadline.toISOString(),
      'EX',
      ttlSec,
    );
  }

  async clearAttemptDeadline(attemptId: string) {
    if (!this.client) return;
    await this.client.del(this.attemptKey(attemptId));
  }

  async getAttemptDeadline(attemptId: string): Promise<string | null> {
    if (!this.client) return null;
    return this.client.get(this.attemptKey(attemptId));
  }

  async onModuleDestroy() {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }
}
