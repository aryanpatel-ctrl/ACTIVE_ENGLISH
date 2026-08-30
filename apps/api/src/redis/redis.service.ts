import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly client: Redis | null;
  private subscriber: Redis | null = null;
  private readonly handlers = new Map<string, Set<(payload: string) => void>>();
  readonly enabled: boolean;

  constructor(private readonly config: ConfigService) {
    const url = this.config.get<string>('REDIS_URL');
    if (!url) {
      this.client = null;
      this.enabled = false;
      this.logger.warn('Redis disabled — REDIS_URL is not configured');
      return;
    }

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

  async publish(channel: string, payload: string) {
    if (!this.client) return;
    await this.client.publish(channel, payload);
  }

  /** Subscribe to a channel (dedicated connection). Safe to call multiple times. */
  subscribe(channel: string, handler: (payload: string) => void) {
    if (!this.client) return;

    let set = this.handlers.get(channel);
    if (!set) {
      set = new Set();
      this.handlers.set(channel, set);
    }
    set.add(handler);

    if (!this.subscriber) {
      this.subscriber = this.client.duplicate();
      this.subscriber.on('error', (error) => {
        this.logger.warn(`Redis subscriber error: ${error.message}`);
      });
      this.subscriber.on('message', (ch, message) => {
        const handlers = this.handlers.get(ch);
        if (!handlers) return;
        for (const fn of handlers) {
          try {
            fn(message);
          } catch (error) {
            this.logger.warn(
              `Redis handler error: ${error instanceof Error ? error.message : String(error)}`,
            );
          }
        }
      });
    }

    void this.subscriber.subscribe(channel).catch((error) => {
      this.logger.warn(
        `Redis subscribe failed (${channel}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    });
  }

  async onModuleDestroy() {
    if (this.subscriber) {
      await this.subscriber.quit().catch(() => undefined);
      this.subscriber = null;
    }
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }
}
