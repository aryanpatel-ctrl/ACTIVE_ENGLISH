import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { runsBackgroundWork } from '../common/process-role';
import { AttemptsService } from './attempts.service';

const DEFAULT_INTERVAL_MS = 30_000;

/**
 * Periodically closes attempts that are past their deadline, as a backstop for
 * the Redis-backed auto-submit job (see AttemptsService.sweepExpiredAttempts).
 * Set ATTEMPT_SWEEP_INTERVAL_MS to change the period, or ATTEMPT_SWEEPER=off to
 * disable it (for example on a worker you do not want it on).
 */
@Injectable()
export class AttemptSweeperService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AttemptSweeperService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly attempts: AttemptsService) {}

  onApplicationBootstrap() {
    if (process.env.ATTEMPT_SWEEPER === 'off') {
      this.logger.warn('Attempt sweeper disabled (ATTEMPT_SWEEPER=off).');
      return;
    }
    if (!runsBackgroundWork()) return;
    const interval = Number(process.env.ATTEMPT_SWEEP_INTERVAL_MS) || DEFAULT_INTERVAL_MS;
    this.timer = setInterval(() => void this.tick(), interval);
    this.timer.unref(); // never keep the process alive on its own
    void this.tick(); // pick up anything left over from before this start
  }

  /** One sweep; a sweep that is still running is never overlapped. */
  async tick() {
    if (this.running) return 0;
    this.running = true;
    try {
      const handled = await this.attempts.sweepExpiredAttempts();
      if (handled > 0) this.logger.log(`Closed ${handled} overdue attempt(s).`);
      return handled;
    } catch (err) {
      this.logger.error('Attempt sweep failed', err instanceof Error ? err.stack : undefined);
      return 0;
    } finally {
      this.running = false;
    }
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
