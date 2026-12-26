import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { runsBackgroundWork } from '../common/process-role';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker, type Job } from 'bullmq';
import { RedisService } from '../redis/redis.service';

export const ATTEMPT_AUTO_SUBMIT_QUEUE = 'attempt-auto-submit';

export type AutoSubmitJobData = { attemptId: string };

@Injectable()
export class AttemptJobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AttemptJobsService.name);
  private queue: Queue<AutoSubmitJobData> | null = null;
  private worker: Worker<AutoSubmitJobData> | null = null;
  private handler: ((attemptId: string) => Promise<void>) | null = null;

  constructor(
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  private workerConcurrency(): number {
    const value = Number(this.config.get<string>('AUTO_SUBMIT_CONCURRENCY'));
    return Number.isInteger(value) && value >= 1 && value <= 32 ? value : 8;
  }

  setAutoSubmitHandler(handler: (attemptId: string) => Promise<void>) {
    this.handler = handler;
  }

  onModuleInit() {
    const client = this.redis.getClient();
    if (!client) {
      this.logger.warn('BullMQ disabled — Redis client unavailable');
      return;
    }

    const connection = {
      url: this.config.get<string>('REDIS_URL') || 'redis://localhost:6379',
      maxRetriesPerRequest: null as null,
    };

    this.queue = new Queue(ATTEMPT_AUTO_SUBMIT_QUEUE, { connection });
    if (!runsBackgroundWork()) {
      this.logger.log('PROCESS_ROLE=web: scheduling auto-submit jobs, leaving them to a worker.');
      return;
    }
    this.worker = new Worker(
      ATTEMPT_AUTO_SUBMIT_QUEUE,
      async (job: Job<AutoSubmitJobData>) => {
        if (!this.handler) {
          this.logger.warn(`No auto-submit handler for attempt ${job.data.attemptId}`);
          return;
        }
        await this.handler(job.data.attemptId);
      },
      // Each job is one short database transaction, so several can run side by side. Capped well
      // under the connection pool so the exam's own requests keep their connections.
      { connection, concurrency: this.workerConcurrency() },
    );

    this.worker.on('failed', (job, error) => {
      this.logger.error(
        `Auto-submit failed for ${job?.data?.attemptId}: ${error.message}`,
      );
    });
  }

  async scheduleAutoSubmit(attemptId: string, deadline: Date) {
    if (!this.queue) return;
    const delay = Math.max(0, deadline.getTime() - Date.now());
    const jobId = `attempt-auto-submit-${attemptId}`;
    const existing = await this.queue.getJob(jobId);
    if (existing) {
      await existing.remove().catch(() => undefined);
    }
    await this.queue.add(
      'auto-submit',
      { attemptId },
      {
        jobId,
        delay,
        // Closing an attempt is idempotent, so a failed run can safely be
        // retried; the periodic sweep is the backstop if every retry fails.
        attempts: 4,
        backoff: { type: 'exponential', delay: 2_000 },
        removeOnComplete: true,
        removeOnFail: 50,
      },
    );
  }

  async cancelAutoSubmit(attemptId: string) {
    if (!this.queue) return;
    const jobId = `attempt-auto-submit-${attemptId}`;
    const existing = await this.queue.getJob(jobId);
    if (existing) {
      await existing.remove().catch(() => undefined);
    }
  }

  async onModuleDestroy() {
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
  }
}
