import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { runsBackgroundWork } from '../common/process-role';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 86_400_000;

/**
 * Removes audit-log rows older than AUDIT_LOG_RETENTION_DAYS. Off unless that is set: how long a
 * school must keep its records is its decision, not a default. A value under 30 days is treated as a
 * typo and ignored. Runs once a day.
 */
@Injectable()
export class AuditLogRetentionService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AuditLogRetentionService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    if (!runsBackgroundWork()) return;
    this.timer = setInterval(() => void this.purge().catch(() => undefined), DAY_MS);
    this.timer.unref();
  }

  async purge(): Promise<number> {
    const days = Number(process.env.AUDIT_LOG_RETENTION_DAYS);
    if (!Number.isInteger(days) || days < 30) return 0;
    const { count } = await this.prisma.auditLog.deleteMany({
      where: { createdAt: { lt: new Date(Date.now() - days * DAY_MS) } },
    });
    if (count > 0) this.logger.log(`Removed ${count} audit-log row(s) older than ${days} days.`);
    return count;
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
